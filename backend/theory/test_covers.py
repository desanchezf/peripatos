import io
import zipfile

import pypdfium2 as pdfium
from django.core.files.base import ContentFile
from PIL import Image
from rest_framework.test import APITestCase

from peripatos.storage import private_storage
from peripatos.testing import TemporaryPrivateStorage, hub_user

from .covers import FOLDER, WIDTH
from .models import Material


def pdf_bytes() -> bytes:
    pdf = pdfium.PdfDocument.new()
    pdf.new_page(595, 842)
    out = io.BytesIO()
    pdf.save(out)
    pdf.close()
    return out.getvalue()


def png_bytes(color: str, size=(600, 900)) -> bytes:
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "PNG")
    return out.getvalue()


def epub_bytes(*, with_cover: bool = True) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as book:
        book.writestr("mimetype", "application/epub+zip")
        book.writestr(
            "META-INF/container.xml",
            '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
            '<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>'
            "</rootfiles></container>",
        )
        manifest = '<item id="c1" href="cap1.xhtml" media-type="application/xhtml+xml"/>'
        if with_cover:
            manifest += '<item id="img" href="img/tapa.png" media-type="image/png" properties="cover-image"/>'
            book.writestr("OEBPS/img/tapa.png", png_bytes("red"))
        book.writestr(
            "OEBPS/content.opf",
            f'<package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>{manifest}</manifest></package>',
        )
        book.writestr("OEBPS/cap1.xhtml", "<html><body><p>Hola</p></body></html>")
    return out.getvalue()


class CoverTests(TemporaryPrivateStorage, APITestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(hub_user("ana"))

    def material(self, name: str, data: bytes) -> Material:
        material = Material.objects.create(title=name, kind="reading")
        material.file.save(name, ContentFile(data))
        return material

    def cover(self, material):
        url = self.client.get(f"/api/theory/materials/{material.id}/").data["cover_url"]
        return url, self.client.get(url)

    def test_pdf_cover_is_the_first_page_and_is_generated_once(self):
        material = self.material("libro.pdf", pdf_bytes())
        url, response = self.cover(material)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Content-Type"], "image/jpeg")
        image = Image.open(io.BytesIO(b"".join(response.streaming_content)))
        self.assertEqual(image.width, WIDTH)
        self.assertGreater(image.height, image.width)  # A4 en vertical

        self.assertEqual(self.client.get(url).status_code, 200)
        self.assertEqual(len(private_storage().listdir(FOLDER)[1]), 1)

    def test_epub_cover_is_the_declared_cover_image(self):
        _, response = self.cover(self.material("libro.epub", epub_bytes()))
        self.assertEqual(response.status_code, 200)
        image = Image.open(io.BytesIO(b"".join(response.streaming_content))).convert("RGB")
        self.assertEqual(image.width, WIDTH)
        red, green, blue = image.getpixel((10, 10))
        self.assertGreater(red, 200)
        self.assertLess(green + blue, 60)

    def test_without_file_or_cover_there_is_no_thumbnail(self):
        text = Material.objects.create(title="Apuntes", kind="theory", content="# Hola")
        self.assertIsNone(self.client.get(f"/api/theory/materials/{text.id}/").data["cover_url"])
        self.assertEqual(self.client.get(f"/api/theory/materials/{text.id}/cover/").status_code, 404)

        _, response = self.cover(self.material("sin-tapa.epub", epub_bytes(with_cover=False)))
        self.assertEqual(response.status_code, 404)

    def test_a_broken_file_answers_404_instead_of_failing(self):
        _, response = self.cover(self.material("roto.pdf", b"esto no es un pdf"))
        self.assertEqual(response.status_code, 404)

    def test_deleting_the_material_removes_its_thumbnails(self):
        material = self.material("libro.pdf", pdf_bytes())
        self.cover(material)
        self.client.force_authenticate(hub_user("staff", staff=True))
        self.assertEqual(self.client.delete(f"/api/theory/manage/materials/{material.id}/").status_code, 204)
        self.assertEqual(private_storage().listdir(FOLDER)[1], [])
