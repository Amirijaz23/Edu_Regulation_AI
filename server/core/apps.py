from django.apps import AppConfig
from django.conf import settings
import logging
import os
import sys

logger = logging.getLogger(__name__)

class CoreConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "core"

    def ready(self):
        should_warm = os.getenv("RAG_WARMUP", "true").lower() == "true"
        is_runserver_worker = os.getenv("RUN_MAIN") == "true"
        is_management_command = sys.argv[0].lower().endswith("manage.py") and len(sys.argv) > 1
        is_application_worker = is_runserver_worker if settings.DEBUG else not is_management_command
        if should_warm and is_application_worker:
            from .rag import warm_up
            try:
                elapsed = warm_up()
                logger.info("CPU embedding model and RAG services warmed up in %.2f seconds.", elapsed)
            except Exception:
                logger.exception("RAG warm-up failed; query endpoints will report service errors.")
