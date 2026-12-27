import csv
import json
import re
import time
import logging
import smtplib
import binascii
import secrets
from datetime import timedelta
from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core import signing
from django.core.mail import send_mail
from django.core.mail.message import BadHeaderError
from django.db.models import Prefetch, Q
from django.utils.encoding import force_bytes, force_str
from django.utils import timezone
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from django.contrib.auth import get_user_model
from django.db import transaction
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics, mixins, permissions, serializers, status, viewsets
from rest_framework.pagination import PageNumberPagination
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from .models import (
    Conversation, PasswordResetCode, Query,
    Response as QueryResponse, KnowledgeDocument,
)
from .serializers import (
    RegisterSerializer, UserSerializer, AdminManagedUserSerializer,
    AdminCreateSerializer, QuerySerializer,
    KnowledgeDocumentSerializer, ConversationSerializer, ConversationListSerializer,
    AdminConversationSerializer, ProfileSerializer,
)
from .rag import (
    NO_CONTEXT_ANSWER,
    classify_query,
    check_context_support,
    generate_answer,
    generate_answer_stream,
    generate_general_answer,
    resource_references,
    embed_query_with_diagnostics,
    retrieve_embedded_with_diagnostics,
    retrieve_with_diagnostics,
)

logger = logging.getLogger(__name__)
OUT_OF_SCOPE_WARNING = (
    "I'm EduReg, and I answer questions about Pakistan's higher-education regulations, "
    "admissions, accreditation, degree recognition, and related professional councils."
)


class GmailAppPasswordConfigurationError(Exception):
    pass


def _send_password_reset_email(subject, message, recipient):
    if (
        settings.EMAIL_HOST.lower() == "smtp.gmail.com"
        and len(settings.EMAIL_HOST_PASSWORD) != 16
    ):
        raise GmailAppPasswordConfigurationError(
            "Gmail App Password must contain exactly 16 characters."
        )

    sent_count = send_mail(
        subject,
        message,
        None,
        [recipient],
        fail_silently=False,
    )
    if sent_count != 1:
        raise smtplib.SMTPException("Email backend did not send the reset message")


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetVerifySerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.RegexField(r"^\d{6}$")


class PasswordResetCompleteSerializer(serializers.Serializer):
    reset_token = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs


class HealthView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def get(self, request):
        return Response({"status": "ok"})

class LoginSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        identifier = attrs.get("username", "").strip()
        User = get_user_model()
        username_matches = User.objects.filter(username__iexact=identifier)
        if username_matches.count() == 1:
            attrs["username"] = username_matches.get().username
        else:
            matches = User.objects.filter(email__iexact=identifier, is_active=True)
            if matches.count() == 1:
                attrs["username"] = matches.get().username
        return super().validate(attrs)

    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        return token

class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer

class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = (permissions.AllowAny,)

class MeView(APIView):
    def get(self, request):
        return Response(UserSerializer(request.user).data)

class ProfileView(APIView):
    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        serializer = ProfileSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class PasswordResetRequestView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip()
        users = get_user_model().objects.filter(email__iexact=email, is_active=True)
        user = users.first() if users.count() == 1 else None
        if user and user.has_usable_password():
            now = timezone.now()
            recent_code_exists = PasswordResetCode.objects.filter(
                user=user,
                created_at__gte=now - timedelta(seconds=60),
            ).exists()
            if recent_code_exists:
                return Response({
                    "detail": "If an account exists for that email, a verification code has been sent."
                }, status=status.HTTP_202_ACCEPTED)

            code = f"{secrets.randbelow(1_000_000):06d}"
            with transaction.atomic():
                PasswordResetCode.objects.select_for_update().filter(
                    user=user,
                    used_at__isnull=True,
                ).update(used_at=now)
                reset_code = PasswordResetCode.objects.create(
                    user=user,
                    code_hash=make_password(code),
                    expires_at=now + timedelta(minutes=10),
                )
            try:
                _send_password_reset_email(
                    "Your EduReg password reset code",
                    f"Your password reset code is {code}.\n\n"
                    "It expires in 10 minutes. If you did not request this code, "
                    "you can ignore this email.",
                    user.email,
                )
            except (
                BadHeaderError,
                OSError,
                smtplib.SMTPException,
                GmailAppPasswordConfigurationError,
            ) as error:
                reason = (
                    str(error)
                    if isinstance(error, GmailAppPasswordConfigurationError)
                    else type(error).__name__
                )
                logger.error(
                    "Password-reset email delivery failed via SMTP (%s).",
                    reason,
                )
                reset_code.delete()
        return Response({
            "detail": "If an account exists for that email, a verification code has been sent."
        }, status=status.HTTP_202_ACCEPTED)


class PasswordResetVerifyView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        serializer = PasswordResetVerifySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip()
        code = serializer.validated_data["code"]
        users = get_user_model().objects.filter(email__iexact=email, is_active=True)
        user = users.first() if users.count() == 1 else None
        if not user:
            raise ValidationError({"detail": "The verification code is invalid or expired."})

        invalid_code = False
        now = timezone.now()
        reset_token = None
        with transaction.atomic():
            reset_code = (
                PasswordResetCode.objects.select_for_update()
                .filter(user=user, used_at__isnull=True)
                .order_by("-created_at")
                .first()
            )
            if (
                reset_code is None
                or reset_code.expires_at <= now
                or reset_code.attempts >= 5
            ):
                invalid_code = True
            elif not check_password(code, reset_code.code_hash):
                reset_code.attempts += 1
                reset_code.save(update_fields=["attempts"])
                invalid_code = True
            else:
                reset_token = signing.dumps(
                    {"user_id": user.pk, "code_id": reset_code.pk},
                    salt="core.password_reset",
                )

        if invalid_code:
            raise ValidationError({"detail": "The verification code is invalid or expired."})
        return Response({"reset_token": reset_token})


class PasswordResetCompleteView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request):
        serializer = PasswordResetCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            token_data = signing.loads(
                serializer.validated_data["reset_token"],
                salt="core.password_reset",
                max_age=600,
            )
            user_id = token_data["user_id"]
            code_id = token_data["code_id"]
            user = get_user_model().objects.get(pk=user_id, is_active=True)
        except (
            signing.BadSignature,
            KeyError,
            TypeError,
            ValueError,
            get_user_model().DoesNotExist,
        ):
            raise ValidationError({"detail": "The verification code is invalid or expired."})

        invalid_code = False
        now = timezone.now()
        with transaction.atomic():
            reset_code = (
                PasswordResetCode.objects.select_for_update()
                .filter(pk=code_id, user=user, used_at__isnull=True)
                .first()
            )
            if (
                reset_code is None
                or reset_code.expires_at <= now
                or reset_code.attempts >= 5
            ):
                invalid_code = True
            else:
                try:
                    validate_password(serializer.validated_data["new_password"], user=user)
                except DjangoValidationError as error:
                    raise ValidationError({"new_password": error.messages})
                user.set_password(serializer.validated_data["new_password"])
                user.save(update_fields=["password"])
                reset_code.used_at = now
                reset_code.save(update_fields=["used_at"])

        if invalid_code:
            raise ValidationError({"detail": "The verification code is invalid or expired."})
        return Response({"detail": "Your password has been reset."})


class PasswordResetConfirmView(APIView):
    permission_classes = (permissions.AllowAny,)
    authentication_classes = ()

    def post(self, request, uidb64, token):
        password = request.data.get("password", "")
        try:
            validate_password(password)
        except DjangoValidationError as error:
            raise ValidationError({"password": error.messages})
        try:
            user_id = force_str(urlsafe_base64_decode(uidb64))
            user = get_user_model().objects.get(pk=user_id, is_active=True)
        except (
            TypeError,
            ValueError,
            OverflowError,
            binascii.Error,
            get_user_model().DoesNotExist,
        ):
            user = None
        if not user or not default_token_generator.check_token(user, token):
            raise ValidationError({"detail": "This password reset link is invalid or has expired."})
        user.set_password(password)
        user.save(update_fields=["password"])
        return Response({"detail": "Your password has been reset."})


def _chat_parameters(request):
    text = (request.data.get("text") or "").strip()
    if not text:
        raise ValidationError({"text": "A question is required."})
    council = request.data.get("council") or None
    conversation_id = request.data.get("conversation_id")
    conversation = None
    if conversation_id is not None:
        try:
            conversation_id = int(conversation_id)
        except (TypeError, ValueError):
            raise ValidationError({"conversation_id": "Must be an integer."})
        conversation = get_object_or_404(
            Conversation, id=conversation_id, user=request.user
        )
    return text, council, conversation


def _compact_history_line(label, text, limit=350):
    text = " ".join((text or "").split())
    if len(text) > limit:
        compact = text[:limit - 3]
        if " " in compact:
            compact = compact.rsplit(" ", 1)[0]
        text = f"{compact}..."
    return f"{label}: {text}"


def _conversation_title(text, suggested_title=""):
    title = " ".join(str(suggested_title or "").split()).strip(" .:-")
    if not title:
        title = " ".join(text.split())
        title = re.sub(
            r"^(?:how\s+(?:can|do|does|to)|what\s+(?:is|are|does)|where\s+(?:can|do)|"
            r"can\s+you|please)\s+",
            "",
            title,
            flags=re.IGNORECASE,
        )
        title = title.rstrip(" ?!.")
        title = title[:1].upper() + title[1:]
    return title[:120] or "Education guidance"


def _chat_pipeline(user, text, council, conversation, stream_answer=False):
    started = time.perf_counter()
    yield "stage", {"stage": "thinking", "label": "Thinking through your question..."}
    conversation_context = ""
    if conversation:
        previous = (
            conversation.queries.select_related("response")
            .filter(response__isnull=False)
            .order_by("-created_at", "-pk")
            .first()
        )
        if previous:
            conversation_context = "\n".join((
                _compact_history_line("Student", previous.text),
                _compact_history_line("EduReg", previous.response.text),
            ))

    yield "stage", {"stage": "embedding", "label": "Embedding..."}
    if stream_answer:
        embedding, embedding_diagnostics = embed_query_with_diagnostics(text)
        yield "stage", {"stage": "retrieval", "label": "Retrieving chunks..."}
        hits, retrieval_details = retrieve_embedded_with_diagnostics(
            text,
            embedding,
            top_k=3,
        )
        retrieval_diagnostics = {
            "embedding": embedding_diagnostics,
            "retrieval": retrieval_details,
        }
    else:
        hits, retrieval_diagnostics = retrieve_with_diagnostics(text, None, top_k=3)
        yield "stage", {"stage": "retrieval", "label": "Retrieving chunks..."}
    yield "stage", {"stage": "scope_check", "label": "Routing your question..."}
    in_domain, routing_diagnostics = classify_query(
        text, conversation_context
    )

    if not in_domain:
        answer = "I can help with Pakistan's higher-education regulations, admissions, accreditation, and degree recognition."
        sources = []
        context_diagnostics = {
            "model": None,
            "supported": False,
            "skipped": True,
            "reason": "Context verification was skipped because the question is outside EduReg's scope.",
            "prompt": None,
            "raw_response": None,
            "latency_ms": 0,
        }
        generation_diagnostics = {
            "model": None,
            "prompt": None,
            "generated_text": answer,
            "latency_ms": 0,
        }
        warning = OUT_OF_SCOPE_WARNING
        if stream_answer:
            for word in re.findall(r"\S+\s*", answer):
                yield "token", {"text": word}
    else:
        yield "stage", {
            "stage": "context_check",
            "label": (
                "Verifying whether retrieved chunks support an answer..."
                if hits
                else "Verifying whether enough relevant context was found..."
            ),
        }
        supported, context_diagnostics = check_context_support(
            text, hits, conversation_context
        )

        if supported:
            yield "stage", {
                "stage": "generation",
                "label": "LLM generation...",
            }
            if stream_answer:
                chunks, sources, generation_diagnostics = generate_answer_stream(
                    text, hits, conversation_context, user.study_level, user.response_tone
                )
                generated_parts = []
                pending = ""
                for chunk in chunks:
                    generated_parts.append(chunk)
                    pending += chunk
                    while True:
                        boundary = re.search(r"\s", pending)
                        if not boundary:
                            break
                        word = pending[:boundary.end()]
                        pending = pending[boundary.end():]
                        yield "token", {"text": word}
                if pending:
                    yield "token", {"text": pending}
                answer = generation_diagnostics["generated_text"]
                if not answer:
                    answer = "".join(generated_parts).strip()
                    generation_diagnostics["generated_text"] = answer
            else:
                answer, sources, generation_diagnostics = generate_answer(
                    text,
                    hits,
                    conversation_context,
                    user.study_level,
                    user.response_tone,
                )
            sources = resource_references(text, hits)
            warning = None
        else:
            yield "stage", {
                "stage": "general_answer",
                "label": "LLM generation...",
            }
            general_answer, general_diagnostics = generate_general_answer(
                text, conversation_context, user.study_level, user.response_tone
            )
            if general_diagnostics["answered"]:
                answer = general_answer
                sources = resource_references(text, hits)
                warning = None
            else:
                answer = NO_CONTEXT_ANSWER
                sources = resource_references(text, hits)
                warning = None
            generation_diagnostics = general_diagnostics
            if stream_answer:
                pending = ""
                for character in answer:
                    pending += character
                    if character.isspace():
                        yield "token", {"text": pending}
                        pending = ""
                if pending:
                    yield "token", {"text": pending}

    retrieval_diagnostics["query_routing"] = routing_diagnostics

    yield "stage", {"stage": "saving", "label": "Saving your response..."}
    latency = int((time.perf_counter() - started) * 1000)
    diagnostics = {
        **retrieval_diagnostics,
        "context_check": context_diagnostics,
        "generation": generation_diagnostics,
        "general_knowledge_fallback": (
            generation_diagnostics
            if generation_diagnostics.get("mode") == "general_knowledge"
            else None
        ),
        "total_latency_ms": latency,
    }
    with transaction.atomic():
        suggested_title = _conversation_title(
            text, routing_diagnostics.get("title", "")
        )
        if conversation is None:
            conversation = Conversation.objects.create(user=user, title=suggested_title)
        elif conversation.title == "New chat":
            conversation.title = suggested_title
        conversation.save()
        query = Query.objects.create(
            user=user,
            conversation=conversation,
            text=text,
            council=council or "",
        )
        QueryResponse.objects.create(
            query=query,
            text=answer,
            sources=sources,
            diagnostics=diagnostics,
            latency_ms=latency,
        )
    yield "complete", {
        "query": QuerySerializer(query).data,
        "conversation": ConversationListSerializer(conversation).data,
        "warning": warning,
    }


class AskView(APIView):
    def post(self, request):
        text, council, conversation = _chat_parameters(request)
        try:
            result = None
            for event, payload in _chat_pipeline(request.user, text, council, conversation):
                if event == "complete":
                    result = payload
            if result is None:
                raise RuntimeError("The chat pipeline ended without a response.")
            return Response(result)
        except Exception:
            logger.exception("RAG request failed")
            return Response(
                {"detail": "The knowledge or answer service is temporarily unavailable."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )


class AskStreamView(APIView):
    def post(self, request):
        text, council, conversation = _chat_parameters(request)

        def stream_events():
            try:
                for event, payload in _chat_pipeline(
                    request.user, text, council, conversation, stream_answer=True
                ):
                    yield f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"
            except Exception:
                logger.exception("Streaming RAG request failed")
                payload = {
                    "detail": "The knowledge or answer service is temporarily unavailable."
                }
                yield f"event: error\ndata: {json.dumps(payload)}\n\n"

        response = StreamingHttpResponse(
            stream_events(),
            content_type="text/event-stream; charset=utf-8",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


class ConversationViewSet(
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.ReadOnlyModelViewSet,
):
    def get_queryset(self):
        conversations = Conversation.objects.filter(user=self.request.user)
        if self.action == "retrieve":
            conversations = conversations.prefetch_related("queries__response")
        return conversations.order_by("-updated_at")

    def get_serializer_class(self):
        if self.action in ("list", "update", "partial_update"):
            return ConversationListSerializer
        return ConversationSerializer

class HistoryView(generics.ListAPIView):
    serializer_class = QuerySerializer
    def get_queryset(self):
        return Query.objects.filter(user=self.request.user).select_related("response").order_by("-created_at")

class AdminOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and (
            request.user.role == "admin" or request.user.is_superuser
        )


class RootAdminOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated and request.user.is_superuser

class AdminStatsView(APIView):
    permission_classes = (AdminOnly,)
    def get(self, request):
        User = get_user_model()
        return Response({
            "totalUsers": User.objects.filter(role="user").count(),
            "totalQueries": Query.objects.count(),
            "knowledgeDocuments": KnowledgeDocument.objects.count(),
            "recentQueries": QuerySerializer(Query.objects.order_by("-created_at")[:8], many=True).data,
        })

class AdminConversationPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class AdminConversationListView(APIView):
    permission_classes = (AdminOnly,)

    def get(self, request):
        conversations = Conversation.objects.select_related("user").prefetch_related(
            Prefetch(
                "queries",
                queryset=Query.objects.select_related("response").order_by("created_at", "pk"),
            )
        )
        search = request.query_params.get("search", "").strip()
        if search:
            conversations = conversations.filter(
                Q(user__username__icontains=search)
                | Q(title__icontains=search)
                | Q(queries__text__icontains=search)
                | Q(queries__response__text__icontains=search)
            ).distinct()
        conversations = conversations.order_by("-updated_at", "-pk")
        paginator = AdminConversationPagination()
        page = paginator.paginate_queryset(conversations, request, view=self)
        return paginator.get_paginated_response(
            AdminConversationSerializer(page, many=True).data
        )


def _spreadsheet_safe(value):
    text = "" if value is None else str(value)
    if text.startswith(("=", "+", "-", "@", "\t", "\r")):
        return f"'{text}"
    return text


class AdminConversationExportView(APIView):
    permission_classes = (AdminOnly,)

    def get(self, request):
        class CsvEcho:
            def write(self, value):
                return value

        writer = csv.writer(CsvEcho())
        queries = Query.objects.select_related(
            "conversation", "conversation__user", "response"
        ).order_by("conversation_id", "created_at", "pk")

        def rows():
            yield writer.writerow(
                ("Conversation ID", "Username", "Conversation", "Question", "Answer", "Asked at")
            )
            for query in queries.iterator(chunk_size=500):
                response = getattr(query, "response", None)
                yield writer.writerow(
                    (
                        query.conversation_id,
                        _spreadsheet_safe(query.conversation.user.username),
                        _spreadsheet_safe(query.conversation.title),
                        _spreadsheet_safe(query.text),
                        _spreadsheet_safe(response.text if response else ""),
                        query.created_at.isoformat(),
                    )
                )

        response = StreamingHttpResponse(
            rows(),
            content_type="text/csv; charset=utf-8",
        )
        response["Content-Disposition"] = 'attachment; filename="edureg-conversations.csv"'
        return response


class AdminUserViewSet(
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.ReadOnlyModelViewSet,
):
    permission_classes = (AdminOnly,)
    serializer_class = AdminManagedUserSerializer
    queryset = get_user_model().objects.filter(
        role="user", is_superuser=False
    ).order_by("-date_joined")

    def update(self, request, *args, **kwargs):
        if set(request.data.keys()) != {"is_active"}:
            raise ValidationError({"detail": "Only account status can be changed here."})
        return super().update(request, *args, **kwargs)


class AdminManagementView(APIView):
    permission_classes = (RootAdminOnly,)

    def get(self, request):
        admins = get_user_model().objects.filter(
            role="admin", is_superuser=False
        ).order_by("-date_joined")
        return Response(UserSerializer(admins, many=True).data)

    def post(self, request):
        serializer = AdminCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(UserSerializer(user).data, status=status.HTTP_201_CREATED)

    def delete(self, request, user_id):
        admin = get_object_or_404(
            get_user_model(), pk=user_id, role="admin", is_superuser=False
        )
        if admin.pk == request.user.pk:
            raise ValidationError({"detail": "You cannot remove your own administrator access."})
        admin.role = "user"
        admin.save(update_fields=["role"])
        return Response(status=status.HTTP_204_NO_CONTENT)

class KnowledgeViewSet(viewsets.ModelViewSet):
    permission_classes = (AdminOnly,)
    serializer_class = KnowledgeDocumentSerializer
    queryset = KnowledgeDocument.objects.all().order_by("-created_at")

    def perform_create(self, serializer):
        document = serializer.save(
            uploaded_by=self.request.user,
            indexing_status=KnowledgeDocument.IndexingStatus.QUEUED,
            indexing_error="",
        )
        from .indexing import enqueue_document
        enqueue_document(document.pk)

    def perform_destroy(self, instance):
        from .indexing import remove_document_vectors
        remove_document_vectors(instance.pk)
        if instance.file:
            instance.file.delete(save=False)
        instance.delete()
