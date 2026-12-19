from django.apps import AppConfig
from django.db.models.signals import post_migrate


class AssistantConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "assistant"
    verbose_name = "Asistente"

    def ready(self):
        from .prompt_texts import sync_default_prompts

        post_migrate.connect(sync_default_prompts, sender=self)
