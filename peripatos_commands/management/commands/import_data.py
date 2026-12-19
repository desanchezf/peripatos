"""python manage.py import_data <copia>

Importa los datos de peripatos desde una copia de seguridad de apps-hub (la carpeta con `dumpdata/` y `media/`, p. ej.
apps-hub-backups/20261208-2013): lecturas con su fichero, progreso, marcadores y notas.

- Las lecturas se identifican por título: repetir la importación actualiza en lugar de duplicar.
- Los usuarios se emparejan por nombre de usuario (apps-hub y peripatos usan cuentas de Django); lo de un usuario que
  no existe aquí se omite y se avisa.
- Los ficheros salen de `media/volume_private_data.tgz` (el volumen privado de apps-hub) y van al storage privado.
"""

import json
import tarfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils.dateparse import parse_datetime

from theory.models import Bookmark, Material, Note, ReadingProgress

DUMP = "peripatos.json"
PRIVATE_ARCHIVE = "volume_private_data.tgz"
KNOWN = {"peripatos.material", "peripatos.readingprogress", "peripatos.bookmark", "peripatos.note"}


class Command(BaseCommand):
    help = "Importa lecturas, progreso, marcadores y notas desde una copia de apps-hub."

    def add_arguments(self, parser):
        parser.add_argument("backup", help="carpeta de la copia de apps-hub (con dumpdata/ y media/)")

    def handle(self, *args, **opts):
        backup = Path(opts["backup"])
        dump = backup / "dumpdata" / DUMP
        if not dump.is_file():
            raise CommandError(f"No es una copia de apps-hub válida: falta {dump}")
        objects = json.loads(dump.read_text())
        by_model: dict[str, list[dict]] = {}
        for obj in objects:
            by_model.setdefault(obj["model"], []).append(obj)
        for model in sorted(set(by_model) - KNOWN):
            self.stdout.write(self.style.WARNING(f"{model}: {len(by_model[model])} filas sin importar (modelo desconocido)"))

        archive = backup / "media" / PRIVATE_ARCHIVE
        with transaction.atomic():
            materials = self.import_materials(by_model.get("peripatos.material", []), archive)
            users = {u.username: u for u in get_user_model().objects.all()}
            self.import_per_user(by_model, materials, users)
        self.stdout.write(self.style.SUCCESS("Importación desde apps-hub terminada"))

    def import_materials(self, rows: list[dict], archive: Path) -> dict[int, Material]:
        """{pk en apps-hub: Material aquí}"""
        tar = tarfile.open(archive) if archive.is_file() else None
        imported = {}
        try:
            for row in rows:
                fields = row["fields"]
                material, created = Material.objects.update_or_create(
                    title=fields["title"],
                    defaults={key: fields.get(key, "") for key in ("kind", "content", "source_url")},
                )
                name = fields.get("file") or ""
                if name and Path(material.file.name).name != Path(name).name:
                    data = self.read_file(tar, name)
                    if data is None:
                        self.stdout.write(self.style.WARNING(f"«{material.title}»: falta {name} en {archive.name}"))
                    else:
                        if material.file:
                            material.file.delete(save=False)
                        material.file.save(Path(name).name, ContentFile(data), save=True)
                imported[row["pk"]] = material
                self.stdout.write(f"Lectura «{material.title}»: {'creada' if created else 'actualizada'}")
        finally:
            if tar:
                tar.close()
        return imported

    @staticmethod
    def read_file(tar: tarfile.TarFile | None, name: str) -> bytes | None:
        if tar is None:
            return None
        for candidate in (f"./{name}", name):
            try:
                member = tar.extractfile(candidate)
            except KeyError:
                continue
            if member:
                return member.read()
        return None

    def import_per_user(self, by_model, materials, users):
        skipped = set()

        def owner(row):
            user = row["fields"]["user"]
            username = user[0] if isinstance(user, list) else user
            if username not in users:
                skipped.add(str(username))
            return users.get(username)

        counts = {"progreso": 0, "marcadores": 0, "notas": 0}
        for row in by_model.get("peripatos.readingprogress", []):
            fields, user = row["fields"], owner(row)
            material = materials.get(fields["material"])
            if user and material:
                finished = fields.get("finished_at")
                ReadingProgress.objects.update_or_create(
                    user=user, material=material,
                    defaults={
                        "location": fields.get("location", ""),
                        "percent": fields.get("percent", 0),
                        "finished_at": parse_datetime(finished) if finished else None,
                    },
                )
                counts["progreso"] += 1
        for row in by_model.get("peripatos.bookmark", []):
            fields, user = row["fields"], owner(row)
            material = materials.get(fields["material"])
            if user and material:
                Bookmark.objects.update_or_create(
                    user=user, material=material, location=fields["location"], defaults={"label": fields.get("label", "")}
                )
                counts["marcadores"] += 1
        for row in by_model.get("peripatos.note", []):
            fields, user = row["fields"], owner(row)
            material = materials.get(fields["material"])
            if user and material:
                Note.objects.update_or_create(
                    user=user, material=material, location=fields.get("location", ""), text=fields["text"],
                    defaults={"label": fields.get("label", ""), "quote": fields.get("quote", "")},
                )
                counts["notas"] += 1
        self.stdout.write(", ".join(f"{name}: {n}" for name, n in counts.items()))
        if skipped:
            self.stdout.write(self.style.WARNING(f"Usuarios que no existen aquí (omitidos): {', '.join(sorted(skipped))}"))
