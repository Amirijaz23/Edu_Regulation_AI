from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    role = models.CharField(max_length=20, choices=(("user", "User"), ("admin", "Administrator")), default="user")
    phone = models.CharField(max_length=30, blank=True)
    study_level = models.CharField(max_length=100, blank=True)
    response_tone = models.CharField(max_length=50, blank=True)


class PasswordResetCode(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="password_reset_codes")
    code_hash = models.CharField(max_length=128)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    attempts = models.PositiveSmallIntegerField(default=0)
    used_at = models.DateTimeField(blank=True, null=True)


class Conversation(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="conversations")
    title = models.CharField(max_length=120)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

class Query(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="queries")
    conversation = models.ForeignKey(
        Conversation, on_delete=models.CASCADE, related_name="queries"
    )
    text = models.TextField()
    council = models.CharField(max_length=30, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

class Response(models.Model):
    query = models.OneToOneField(Query, on_delete=models.CASCADE, related_name="response")
    text = models.TextField()
    sources = models.JSONField(default=list)
    diagnostics = models.JSONField(default=dict)
    latency_ms = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

class KnowledgeDocument(models.Model):
    class IndexingStatus(models.TextChoices):
        NOT_INDEXED = "not_indexed", "Not indexed"
        QUEUED = "queued", "Queued"
        PROCESSING = "processing", "Processing"
        INDEXED = "indexed", "Indexed"
        FAILED = "failed", "Failed"

    title = models.CharField(max_length=255)
    category = models.CharField(max_length=100)
    source = models.CharField(max_length=255)
    uploaded_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True)
    file = models.FileField(upload_to="knowledge/", blank=True)
    content = models.TextField(blank=True)
    indexing_status = models.CharField(
        max_length=20,
        choices=IndexingStatus.choices,
        default=IndexingStatus.NOT_INDEXED,
    )
    indexed_chunks = models.PositiveIntegerField(default=0)
    indexing_error = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
