from unittest import mock

from django.core.cache import cache
from django.test import TestCase

from peripatos import mcp_tools
from peripatos.testing import hub_user

from . import text
from .models import Material

BOOK = [
    "Portada",
    "CONTENIDO Capítulo 1 Introducción Capítulo 2 Programación estructurada",
    "1 INTRODUCCIÓN Este libro trata de arquitectura.",
    "Más introducción con una nota 7 al pie.",
    "2 PROGRAMACIÓN ESTRUCTURADA Dijkstra demostró que goto es dañino.",
    "Secuencia, selección e iteración.",
    "12 Nota suelta que no es capítulo",
]


class ChapterDetectionTests(TestCase):
    def setUp(self):
        cache.clear()
        self.material = Material.objects.create(title="Arquitectura Limpia", kind="reading")
        patcher = mock.patch.object(
            text, "_extract", return_value={"pages": BOOK, "chapters": text._detect_chapters(BOOK)}
        )
        patcher.start()
        self.addCleanup(patcher.stop)
        self.user = hub_user("ana")

    def test_detects_numbered_uppercase_headings_in_order(self):
        chapters = text.chapters(self.material)
        self.assertEqual([(c.number, c.first_page, c.last_page) for c in chapters], [(1, 3, 4), (2, 5, 7)])
        self.assertEqual(chapters[1].title, "Programación estructurada")

    def test_reads_a_chapter_by_number(self):
        result = mcp_tools.leer_material(self.user, self.material.pk, capitulo=2)
        self.assertIn("capítulo 2", result)
        self.assertIn("Dijkstra", result)
        self.assertNotIn("Este libro trata", result)

    def test_reads_a_page_range(self):
        result = mcp_tools.leer_material(self.user, self.material.pk, pagina_inicio=3, pagina_fin=3)
        self.assertIn("[Página 3]", result)
        self.assertNotIn("[Página 4]", result)

    def test_unknown_chapter_points_to_search(self):
        with self.assertRaisesMessage(ValueError, "buscar_en_material"):
            mcp_tools.leer_material(self.user, self.material.pk, capitulo=9)

    def test_index_and_search(self):
        index = mcp_tools.indice_material(self.user, self.material.pk)
        self.assertEqual(index["paginas"], len(BOOK))
        self.assertEqual(index["capitulos"][0]["paginas"], "3-4")
        hits = mcp_tools.buscar_en_material(self.user, self.material.pk, "goto")
        self.assertEqual(hits[0]["pagina"], 5)

    def test_search_by_title_tolerates_extra_words(self):
        found = mcp_tools.buscar_materiales(self.user, "Arquitectura Limpia capítulo 4")
        self.assertEqual([m["id"] for m in found], [self.material.pk])


class TextMaterialTests(TestCase):
    def test_markdown_material_is_read_whole(self):
        material = Material.objects.create(title="Apuntes", content="Hola mundo")
        result = mcp_tools.leer_material(hub_user("ana"), material.pk)
        self.assertIn("Hola mundo", result)
