from django.db import models
from django.db.models import Q

from labs.models import Lab
from quizzes.models import Quiz
from theory.models import Material


class Training(models.Model):
    title = models.CharField("título", max_length=200)
    description = models.TextField("descripción", blank=True)
    target_date = models.DateField("fecha objetivo", null=True, blank=True)
    order = models.PositiveIntegerField("orden", default=0)
    created_at = models.DateTimeField("creado", auto_now_add=True)
    updated_at = models.DateTimeField("actualizado", auto_now=True)

    class Meta:
        ordering = ["order", "title"]
        verbose_name = "formación"
        verbose_name_plural = "formaciones"

    def __str__(self):
        return self.title


class TrainingStep(models.Model):
    """Un paso del roadmap: una lectura, un cuestionario o un laboratorio."""

    training = models.ForeignKey(Training, on_delete=models.CASCADE, related_name="steps", verbose_name="formación")
    order = models.PositiveIntegerField("orden", default=0)
    material = models.ForeignKey(
        Material, on_delete=models.CASCADE, null=True, blank=True, related_name="+", verbose_name="lectura"
    )
    quiz = models.ForeignKey(
        Quiz, on_delete=models.CASCADE, null=True, blank=True, related_name="+", verbose_name="cuestionario"
    )
    lab = models.ForeignKey(
        Lab, on_delete=models.CASCADE, null=True, blank=True, related_name="+", verbose_name="laboratorio"
    )

    class Meta:
        ordering = ["training", "order", "id"]
        verbose_name = "paso"
        verbose_name_plural = "pasos"
        constraints = [
            models.CheckConstraint(
                name="step_links_exactly_one_item",
                condition=(
                    Q(material__isnull=False, quiz__isnull=True, lab__isnull=True)
                    | Q(material__isnull=True, quiz__isnull=False, lab__isnull=True)
                    | Q(material__isnull=True, quiz__isnull=True, lab__isnull=False)
                ),
                violation_error_message="Cada paso enlaza exactamente una lectura, un cuestionario o un laboratorio.",
            )
        ]

    def __str__(self):
        return str(self.material or self.quiz or self.lab)
