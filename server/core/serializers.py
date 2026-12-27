from pathlib import Path
import re

from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from .models import User, Conversation, Query, Response, KnowledgeDocument

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ("id", "username", "email", "password", "first_name", "last_name")
        extra_kwargs = {"email": {"required": True}}

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account already uses this email address.")
        return value

    def validate_password(self, value):
        validate_password(value)
        return value
    def create(self, validated_data):
        return User.objects.create_user(role="user", **validated_data)

class UserSerializer(serializers.ModelSerializer):
    is_root_admin = serializers.BooleanField(source="is_superuser", read_only=True)

    class Meta:
        model = User
        fields = (
            "id", "username", "email", "first_name", "last_name", "role", "is_root_admin", "phone",
            "study_level", "response_tone", "date_joined", "is_active",
        )


class AdminManagedUserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            "id", "username", "email", "first_name", "last_name",
            "date_joined", "is_active",
        )
        read_only_fields = (
            "id", "username", "email", "first_name", "last_name", "date_joined",
        )


class AdminCreateSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)

    class Meta:
        model = User
        fields = ("id", "username", "email", "password", "first_name", "last_name")
        read_only_fields = ("id",)
        extra_kwargs = {"email": {"required": True}}

    def validate_email(self, value):
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account already uses this email address.")
        return value

    def validate_password(self, value):
        validate_password(value)
        return value

    def create(self, validated_data):
        return User.objects.create_user(role="admin", **validated_data)


class ResponseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Response
        fields = ("id", "text", "sources", "diagnostics", "latency_ms", "created_at")

class QuerySerializer(serializers.ModelSerializer):
    response = ResponseSerializer(read_only=True, allow_null=True)
    class Meta:
        model = Query
        fields = ("id", "text", "council", "created_at", "response")

class ConversationSerializer(serializers.ModelSerializer):
    queries = QuerySerializer(many=True, read_only=True)
    class Meta:
        model = Conversation
        fields = ("id", "title", "created_at", "updated_at", "queries")

class ConversationListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ("id", "title", "created_at", "updated_at")

class AdminConversationMessageSerializer(serializers.ModelSerializer):
    answer = serializers.SerializerMethodField()

    class Meta:
        model = Query
        fields = ("id", "text", "answer", "created_at")

    def get_answer(self, obj):
        response = getattr(obj, "response", None)
        return response.text if response else ""

class AdminConversationSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source="user.username", read_only=True)
    queries = AdminConversationMessageSerializer(many=True, read_only=True)

    class Meta:
        model = Conversation
        fields = ("id", "title", "username", "created_at", "updated_at", "queries")

class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = (
            "id", "username", "email", "first_name", "last_name", "phone",
            "study_level", "response_tone",
        )
        read_only_fields = ("id", "username")

    def validate_email(self, value):
        if value and User.objects.exclude(pk=self.instance.pk).filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account already uses this email address.")
        return value

class KnowledgeDocumentSerializer(serializers.ModelSerializer):
    title = serializers.CharField(required=False, allow_blank=True, max_length=255)
    content = serializers.CharField(required=False, allow_blank=True, trim_whitespace=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance is not None:
            self.fields["content"].read_only = True

    class Meta:
        model = KnowledgeDocument
        fields = (
            "id", "title", "category", "source", "file", "content", "indexing_status",
            "indexed_chunks", "indexing_error", "created_at",
        )
        read_only_fields = ("indexing_status", "indexed_chunks", "indexing_error")

    def validate(self, attrs):
        if self.instance is None and not attrs.get("file") and not attrs.get("content", "").strip():
            raise serializers.ValidationError(
                {"content": "Provide a document file or paste text to index."}
            )
        if not attrs.get("title", "").strip():
            uploaded_file = attrs.get("file")
            pasted_text = attrs.get("content", "")
            heading = re.search(r"(?m)^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$", pasted_text)
            attrs["title"] = (
                Path(uploaded_file.name).stem
                if uploaded_file
                else heading.group(1).strip()[:255] if heading
                else "Pasted text"
            )
        return attrs

    def validate_file(self, value):
        allowed_extensions = {".md", ".markdown", ".txt", ".pdf"}
        extension = value.name.rsplit(".", 1)[-1].lower() if "." in value.name else ""
        if f".{extension}" not in allowed_extensions:
            raise serializers.ValidationError(
                "Upload a Markdown, text, or PDF file."
            )
        return value
