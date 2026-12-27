from django.db import models


class GenerationJob(models.Model):
    """Petición de generar un cuestionario, un laboratorio o una formación con el LLM. Se ejecuta en el worker."""

    class Kind(models.TextChoices):
        QUIZ = "quiz", "Cuestionario"
        LAB = "lab", "Laboratorio"
        TRAINING = "training", "Formación"

    class Status(models.TextChoices):
        PENDING = "pending", "En cola"
        RUNNING = "running", "Generando"
        DONE = "done", "Generado"
        FAILED = "failed", "Error"

    kind = models.CharField("tipo", max_length=20, choices=Kind.choices)
    params = models.JSONField("parámetros", default=dict)
    status = models.CharField("estado", max_length=20, choices=Status.choices, default=Status.PENDING)
    error = models.TextField("error", blank=True)
    result_id = models.PositiveIntegerField("id generado", null=True, blank=True)
    created_by_sub = models.CharField("pedido por (sub)", max_length=255, db_index=True)
    created_at = models.DateTimeField("creado", auto_now_add=True)
    finished_at = models.DateTimeField("terminado", null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "generación"
        verbose_name_plural = "generaciones"

    def __str__(self):
        return f"{self.get_kind_display()} · {self.get_status_display()}"
