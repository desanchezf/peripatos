import tempfile

from .storage import private_storage


class TemporaryPrivateStorage:
    """Evita que los tests escriban en el volumen privado real."""

    def setUp(self):
        super().setUp()
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        # location y base_location son cached_property: basta con sustituir la caché. Se cambian la instancia
        # actual y la que guardó cada FileField al cargarse (si un test reinicia `storages`, ya no son la misma).
        from labs.models import Submission
        from theory.models import Material

        instances = {id(s): s for s in (private_storage(), Material.file.field.storage, Submission.file.field.storage)}
        for storage in instances.values():
            previous = {"base_location": storage.base_location, "location": storage.location}
            self.addCleanup(storage.__dict__.update, previous)
            storage.__dict__.update(base_location=directory.name, location=directory.name)


def hub_user(name: str, *, staff: bool = False):
    """Usuario del hub para force_authenticate (en la app el usuario es el `sub` del token, no un User de Django)."""
    from django.conf import settings

    from common.auth import HubUser

    groups = [settings.OIDC_ADMIN_GROUP] if staff else []
    return HubUser(sub=f"sub-{name}", claims={"preferred_username": name, "groups": groups})
