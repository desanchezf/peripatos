import io
import json
import tarfile
import tempfile
from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.test import TestCase

from theory.models import Material, ReadingProgress

from .test_utils import TemporaryPrivateStorage


def make_backup(root: Path, user: str = "david") -> Path:
    (root / "dumpdata").mkdir(parents=True)
    (root / "media").mkdir()
    dump = [
        {"model": "peripatos.material", "pk": 7, "fields": {"title": "Libro", "kind": "reading", "content": "",
                                                            "file": "materials/libro.pdf", "source_url": ""}},
        {"model": "peripatos.readingprogress", "pk": 1, "fields": {"user": [user], "material": 7, "location": "12",
                                                                   "percent": 2.7, "finished_at": None}},
    ]
    (root / "dumpdata" / "peripatos.json").write_text(json.dumps(dump))
    with tarfile.open(root / "media" / "volume_private_data.tgz", "w:gz") as tar:
        data = b"%PDF-1.4"
        info = tarfile.TarInfo("./materials/libro.pdf")
        info.size = len(data)
        tar.addfile(info, io.BytesIO(data))
    return root


class ImportFromAppsHubTests(TemporaryPrivateStorage, TestCase):
    def setUp(self):
        super().setUp()
        self.david = get_user_model().objects.create_user("david")
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.backup = make_backup(Path(tmp.name) / "copia")

    def run_import(self):
        call_command("import_data", str(self.backup), stdout=io.StringIO())

    def test_imports_material_file_and_progress_idempotently(self):
        self.run_import()
        self.run_import()
        material = Material.objects.get()
        self.assertEqual(material.format, "pdf")
        self.assertEqual(material.file.read(), b"%PDF-1.4")
        progress = ReadingProgress.objects.get()
        self.assertEqual((progress.user, progress.location), (self.david, "12"))

    def test_unknown_user_is_skipped(self):
        self.david.delete()
        out = io.StringIO()
        call_command("import_data", str(self.backup), stdout=out)
        self.assertEqual(ReadingProgress.objects.count(), 0)
        self.assertIn("(omitidos): david", out.getvalue())
