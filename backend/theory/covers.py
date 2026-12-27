"""Miniaturas de las lecturas: la primera página de un PDF o la portada que declara un EPUB.

Se generan la primera vez que se piden y se guardan junto a los materiales (almacenamiento privado, entra en la copia
de seguridad). El nombre lleva la fecha de modificación del material: si cambia el fichero, se genera otra.
"""

import io
import logging
import posixpath
import re
import zipfile
from xml.etree import ElementTree

from PIL import Image

logger = logging.getLogger(__name__)

WIDTH = 360  # px: las tarjetas la muestran a ~180 px, el doble para pantallas retina
FOLDER = "covers"


def cover_name(material) -> str:
    stamp = int(material.updated_at.timestamp()) if material.updated_at else 0
    return f"{FOLDER}/{material.pk}-{stamp}.jpg"


def cover_path(material) -> str | None:
    """Ruta de la miniatura en el almacenamiento privado; la genera si falta. None si no se puede sacar."""
    if not material.file:
        return None
    storage = material.file.storage
    name = cover_name(material)
    if storage.exists(name):
        return name
    try:
        image = _render(material)
    except Exception:  # un fichero raro no debe tumbar el listado: la tarjeta enseña el icono
        logger.warning("No se pudo generar la miniatura del material %s", material.pk, exc_info=True)
        return None
    if image is None:
        return None
    delete_covers(material)  # las de versiones anteriores del fichero
    out = io.BytesIO()
    image.convert("RGB").save(out, "JPEG", quality=82, optimize=True)
    out.seek(0)
    return storage.save(name, out)


def delete_covers(material) -> None:
    storage = material._meta.get_field("file").storage
    try:
        _, files = storage.listdir(FOLDER)
    except FileNotFoundError:
        return
    for file in files:
        if file.startswith(f"{material.pk}-"):
            storage.delete(f"{FOLDER}/{file}")


def _render(material) -> Image.Image | None:
    if material.format == "pdf":
        return _pdf_cover(material)
    if material.format == "epub":
        return _epub_cover(material)
    return None


def _fit(image: Image.Image) -> Image.Image:
    if image.width > WIDTH:
        image = image.resize((WIDTH, round(image.height * WIDTH / image.width)), Image.Resampling.LANCZOS)
    return image


def _pdf_cover(material) -> Image.Image | None:
    import pypdfium2 as pdfium

    try:
        source = material.file.path  # en disco: pdfium lee solo lo que necesita
    except NotImplementedError:  # almacenamiento remoto
        with material.file.open("rb") as handle:
            source = handle.read()
    pdf = pdfium.PdfDocument(source)
    try:
        if len(pdf) == 0:
            return None
        page = pdf[0]
        scale = WIDTH / page.get_width()
        return page.render(scale=scale).to_pil()
    finally:
        pdf.close()


def _epub_cover(material) -> Image.Image | None:
    with material.file.open("rb") as handle, zipfile.ZipFile(handle) as book:
        href = _epub_cover_href(book)
        if href is None:
            return None
        return _fit(Image.open(io.BytesIO(book.read(href))))


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _epub_cover_href(book: zipfile.ZipFile) -> str | None:
    """La imagen de portada según el OPF: properties="cover-image" (EPUB 3), <meta name="cover"> (EPUB 2) o una
    imagen que se llame «cover». Si no hay ninguna, la primera imagen del libro."""
    container = ElementTree.fromstring(book.read("META-INF/container.xml"))
    rootfile = next((el.get("full-path") for el in container.iter() if _local(el.tag) == "rootfile"), None)
    if not rootfile:
        return None
    opf = ElementTree.fromstring(book.read(rootfile))
    base = posixpath.dirname(rootfile)
    items = [el for el in opf.iter() if _local(el.tag) == "item"]
    images = [el for el in items if (el.get("media-type") or "").startswith("image/")]

    def path(item) -> str:
        return posixpath.normpath(posixpath.join(base, item.get("href", "")))

    for item in images:
        if "cover-image" in (item.get("properties") or "").split():
            return path(item)
    cover_id = next(
        (el.get("content") for el in opf.iter() if _local(el.tag) == "meta" and el.get("name") == "cover"), None
    )
    for item in images:
        if cover_id and item.get("id") == cover_id:
            return path(item)
    for item in images:
        if re.search(r"cover", f"{item.get('id', '')} {item.get('href', '')}", re.IGNORECASE):
            return path(item)
    return path(images[0]) if images else None
