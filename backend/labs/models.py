from django.db import models


class Lab(models.Model):
    """Laboratorio: el usuario descarga el enunciado y lo hace en su ordenador; no entrega la solución."""

    title = models.CharField("título", max_length=200)
    statement = models.TextField("enunciado", blank=True, help_text="Markdown.")
    theory = models.TextField("teoría", blank=True, help_text="Markdown.")
    created_at = models.DateTimeField("creado", auto_now_add=True)
    updated_at = models.DateTimeField("actualizado", auto_now=True)

    class Meta:
        ordering = ["title"]
        verbose_name = "laboratorio"
        verbose_name_plural = "laboratorios"

    def __str__(self):
        return self.title

    def as_markdown(self) -> str:
        """El enunciado descargable: título, teoría y ejercicios."""
        parts = [f"# {self.title}"]
        if self.theory.strip():
            parts.append(f"## Teoría\n\n{self.theory.strip()}")
        if self.statement.strip():
            parts.append(f"## Enunciado\n\n{self.statement.strip()}")
        return "\n\n".join(parts) + "\n"


class LabCompletion(models.Model):
    """El usuario marca el laboratorio como hecho (cuenta para el avance del roadmap)."""

    owner_sub = models.CharField("propietario (sub)", max_length=255, db_index=True)
    lab = models.ForeignKey(Lab, on_delete=models.CASCADE, related_name="completions", verbose_name="laboratorio")
    completed_at = models.DateTimeField("hecho", auto_now_add=True)

    class Meta:
        ordering = ["-completed_at"]
        constraints = [models.UniqueConstraint(fields=["owner_sub", "lab"], name="lab_completion_unique")]
        verbose_name = "laboratorio hecho"
        verbose_name_plural = "laboratorios hechos"

    def __str__(self):
        return f"{self.lab} · {self.owner_sub}"
