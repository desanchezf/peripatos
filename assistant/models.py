from django.conf import settings
from django.db import models


class LLMModelQuerySet(models.QuerySet):
    def available(self):
        """Lo que se puede usar ahora. Sin API key, los modelos de Claude solo darían error."""
        models = self.filter(is_active=True)
        if not settings.ANTHROPIC_API_KEY:
            models = models.exclude(provider=LLMModel.Provider.ANTHROPIC)
        return models


class LLMModel(models.Model):
    """Catálogo de modelos, gestionado desde el admin. El primero disponible es el predeterminado."""

    class Provider(models.TextChoices):
        ANTHROPIC = "anthropic", "Anthropic (Claude)"
        OLLAMA = "ollama", "Ollama (local)"

    provider = models.CharField("proveedor", max_length=20, choices=Provider)
    name = models.CharField("identificador", max_length=200, help_text="ID en el proveedor, p. ej. claude-opus-5-5 o qwen3:4b.")
    display_name = models.CharField("nombre visible", max_length=200, blank=True)
    position = models.PositiveSmallIntegerField("orden", default=0)
    is_active = models.BooleanField("activo", default=True)

    objects = LLMModelQuerySet.as_manager()

    class Meta:
        ordering = ["position", "name"]
        verbose_name = "modelo"
        verbose_name_plural = "modelos"
        constraints = [models.UniqueConstraint(fields=["provider", "name"], name="unique_llm_model")]

    def __str__(self):
        return self.display_name or self.name


class Conversation(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="conversations", verbose_name="usuario")
    model = models.ForeignKey(LLMModel, on_delete=models.SET_NULL, null=True, blank=True, related_name="conversations", verbose_name="modelo")
    title = models.CharField("título", max_length=200, blank=True)
    created_at = models.DateTimeField("creada", auto_now_add=True)
    updated_at = models.DateTimeField("actualizada", auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        verbose_name = "conversación"
        verbose_name_plural = "conversaciones"

    def __str__(self):
        return self.title or f"Conversación {self.pk}"


class Message(models.Model):
    """Se guarda solo el texto, sin formato de proveedor: así se puede cambiar de modelo a mitad de conversación."""

    class Role(models.TextChoices):
        USER = "user", "Usuario"
        ASSISTANT = "assistant", "Asistente"

    conversation = models.ForeignKey(Conversation, on_delete=models.CASCADE, related_name="messages", verbose_name="conversación")
    role = models.CharField("rol", max_length=20, choices=Role)
    content = models.TextField("contenido")
    model = models.ForeignKey(LLMModel, on_delete=models.SET_NULL, null=True, blank=True, related_name="+", verbose_name="modelo")
    usage = models.JSONField("tokens", default=dict, blank=True)
    steps = models.JSONField("herramientas", default=list, blank=True, help_text="Herramientas que usó el asistente para responder.")
    created_at = models.DateTimeField("creado", auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        verbose_name = "mensaje"
        verbose_name_plural = "mensajes"

    def __str__(self):
        return f"{self.get_role_display()}: {self.content[:50]}"


class Prompt(models.Model):
    """Texto que se manda al modelo. Se crean solos con el texto del código (`prompt_texts.sync_default_prompts`); al
    editarlo queda personalizado y deja de seguir al código hasta que se restaura."""

    key = models.SlugField("clave", max_length=50, unique=True)
    description = models.CharField("descripción", max_length=300, blank=True)
    text = models.TextField("texto")
    default_text = models.TextField("texto por defecto", blank=True, editable=False)
    customized = models.BooleanField("personalizado", default=False, editable=False)
    updated_at = models.DateTimeField("actualizado", auto_now=True)

    class Meta:
        ordering = ["key"]
        verbose_name = "prompt"
        verbose_name_plural = "prompts"

    def __str__(self):
        return self.key


class LLMRequest(models.Model):
    """Un mensaje del asistente: métricas en claro y la conversación cifrada (`crypto`). El registro que llevaba
    aduana, dentro de la app."""

    class Status(models.TextChoices):
        COMPLETED = "completed", "Completada"
        FAILED = "failed", "Fallida"

    created_at = models.DateTimeField("fecha", auto_now_add=True, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+", verbose_name="usuario"
    )
    source = models.CharField("origen", max_length=50, blank=True)
    provider = models.CharField("proveedor", max_length=20)
    model = models.CharField("modelo", max_length=200)
    status = models.CharField("estado", max_length=10, choices=Status)
    error = models.CharField("error", max_length=300, blank=True)
    request_enc = models.BinaryField("petición (cifrada)", null=True, blank=True)
    response_enc = models.BinaryField("respuesta (cifrada)", null=True, blank=True)
    request_bytes = models.PositiveIntegerField("bytes de la petición", default=0)
    response_bytes = models.PositiveIntegerField("bytes de la respuesta", null=True, blank=True)
    latency_ms = models.PositiveIntegerField("latencia (ms)", null=True, blank=True)
    prompt_tokens = models.PositiveIntegerField("tokens de entrada", null=True, blank=True)
    completion_tokens = models.PositiveIntegerField("tokens de salida", null=True, blank=True)
    tokens_per_second = models.FloatField("tokens/s", null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "petición al modelo"
        verbose_name_plural = "peticiones al modelo"

    def __str__(self):
        return f"{self.model} · {self.created_at:%Y-%m-%d %H:%M}"
