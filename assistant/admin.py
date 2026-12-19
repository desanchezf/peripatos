import json

from django.contrib import admin, messages
from django.db.models import Avg, Count, Sum
from django.utils.html import format_html

from . import crypto
from .models import LLMModel, LLMRequest, Prompt


@admin.register(LLMModel)
class LLMModelAdmin(admin.ModelAdmin):
    list_display = ["__str__", "provider", "name", "position", "is_active"]
    list_editable = ["position", "is_active"]
    list_filter = ["provider", "is_active"]
    search_fields = ["name", "display_name"]


@admin.register(Prompt)
class PromptAdmin(admin.ModelAdmin):
    list_display = ("key", "description", "customized", "updated_at")
    readonly_fields = ("key", "description", "customized", "default_text_block", "updated_at")
    fields = ("key", "description", "text", "customized", "default_text_block", "updated_at")
    actions = ["restore_default"]

    def has_add_permission(self, request):
        return False  # salen del código

    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="texto por defecto")
    def default_text_block(self, obj):
        return format_html('<pre style="white-space:pre-wrap;margin:0">{}</pre>', obj.default_text)

    def save_model(self, request, obj, form, change):
        obj.customized = obj.text.strip() != obj.default_text.strip()
        super().save_model(request, obj, form, change)

    @admin.action(description="Restaurar el texto por defecto")
    def restore_default(self, request, queryset):
        for p in queryset:
            p.text, p.customized = p.default_text, False
            p.save(update_fields=["text", "customized", "updated_at"])
        self.message_user(request, f"Restaurados: {queryset.count()}.")


def _pretty(blob):
    if blob is None:
        return "—"
    try:
        data = crypto.decrypt(blob)
    except ValueError as exc:
        return f"No se puede mostrar: {exc}."
    return json.dumps(data, ensure_ascii=False, indent=2)


@admin.register(LLMRequest)
class LLMRequestAdmin(admin.ModelAdmin):
    list_display = (
        "created_at", "user", "source", "provider", "model", "status", "latency_ms", "prompt_tokens",
        "completion_tokens", "tokens_per_second",
    )
    list_filter = ("status", "provider", "model", "source", "created_at")
    search_fields = ("user__username", "model", "error")
    date_hierarchy = "created_at"
    exclude = ("request_enc", "response_enc")
    readonly_fields = ("request_block", "response_block")

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def get_readonly_fields(self, request, obj=None):
        return [f.name for f in self.model._meta.fields if f.name not in self.exclude] + list(self.readonly_fields)

    @admin.display(description="petición")
    def request_block(self, obj):
        return format_html('<pre style="white-space:pre-wrap;max-height:40em;overflow:auto">{}</pre>', _pretty(obj.request_enc))

    @admin.display(description="respuesta")
    def response_block(self, obj):
        return format_html('<pre style="white-space:pre-wrap;max-height:40em;overflow:auto">{}</pre>', _pretty(obj.response_enc))

    def changelist_view(self, request, extra_context=None):
        extra_context = extra_context or {}
        if not crypto.enabled():
            self.message_user(
                request, "ASSISTANT_LOG_SECRET_KEY no está configurada: se guardan las métricas, pero no la conversación.",
                messages.WARNING,
            )
        response = super().changelist_view(request, extra_context)
        try:
            qs = response.context_data["cl"].queryset
        except (AttributeError, KeyError):
            return response
        t = qs.aggregate(n=Count("id"), p=Sum("prompt_tokens"), c=Sum("completion_tokens"), lat=Avg("latency_ms"))
        response.context_data["subtitle"] = (
            f"{t['n']} peticiones · {t['p'] or 0} tokens de entrada · {t['c'] or 0} de salida · "
            f"latencia media {round(t['lat'] or 0)} ms"
        )
        return response
