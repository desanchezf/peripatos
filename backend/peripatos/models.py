from common.models import AbstractProfile


class Profile(AbstractProfile):
    """Perfil local del usuario en Peripatos. Añade aquí las preferencias propias de la app."""

    class Meta:
        verbose_name = "perfil"
        verbose_name_plural = "perfiles"
