"""Texto de los materiales para el asistente: páginas de un PDF, capítulos de un EPUB y dónde empieza cada capítulo.

Extraer un PDF entero cuesta un par de segundos, así que las páginas se guardan en la caché (la clave lleva el fichero
y la fecha de modificación: si cambia el material, cambia la clave).
"""

import re
import zipfile
from dataclasses import dataclass
from html import unescape

from django.core.cache import cache

CACHE_SECONDS = 7 * 24 * 3600
# Página que empieza un capítulo: «4 PROGRAMACIÓN ESTRUCTURADA …» (número y título en mayúsculas).
CHAPTER_START = re.compile(
    r"^(\d{1,3})\s+([¿¡]?\s?[A-ZÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ0-9¿?¡!:,;.\-–—'\" ]{3,80}?)"
    r"(?=\s+[^\wáéíóúüñ\s]{0,2}\s?[A-ZÁÉÍÓÚÜÑ]?[a-záéíóúüñ]|\s*$)"
)


@dataclass
class Chapter:
    number: int | None
    title: str
    first_page: int  # 1-based
    last_page: int


def _clean(text: str) -> str:
    return re.sub(r"[ \t\xa0]+", " ", text.replace("\xa0", " ")).strip()


def _cache_key(material) -> str:
    stamp = int(material.updated_at.timestamp()) if material.updated_at else 0
    return f"theory:text:{material.pk}:{stamp}:{material.file.name}"


def _extract(material) -> dict:
    """{"pages": [...], "chapters": [(número, título, primera página), ...]} de un PDF o EPUB."""
    if material.format == "pdf":
        from pypdf import PdfReader

        with material.file.open("rb") as fh:
            reader = PdfReader(fh)
            pages = [_clean(page.extract_text() or "") for page in reader.pages]
            outline = []

            def walk(items, depth=0):
                for item in items:
                    if isinstance(item, list):
                        walk(item, depth + 1)
                    elif depth == 0:
                        try:
                            outline.append((None, str(item.title), reader.get_destination_page_number(item) + 1))
                        except Exception:  # noqa: BLE001 — un marcador roto no impide leer el resto
                            pass

            try:
                walk(reader.outline)
            except Exception:  # noqa: BLE001
                outline = []
        return {"pages": pages, "chapters": outline or _detect_chapters(pages)}
    if material.format == "epub":
        with material.file.open("rb") as fh, zipfile.ZipFile(fh) as book:
            names = sorted(n for n in book.namelist() if n.lower().endswith((".xhtml", ".html", ".htm")))
            pages, chapters = [], []
            for name in names:
                html = book.read(name).decode("utf-8", "ignore")
                heading = re.search(r"<h[12][^>]*>(.*?)</h[12]>", html, re.S | re.I)
                text = unescape(re.sub(r"<[^>]+>", " ", re.sub(r"<(script|style)[^>]*>.*?</\1>", "", html, flags=re.S)))
                text = re.sub(r"\s+", " ", text).strip()
                if not text:
                    continue
                pages.append(text)
                if heading:
                    title = re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", " ", heading.group(1)))).strip()
                    chapters.append((None, title[:120], len(pages)))
        return {"pages": pages, "chapters": chapters}
    return {"pages": [material.content] if material.content else [], "chapters": []}


def _detect_chapters(pages: list[str]) -> list[tuple]:
    """Páginas que empiezan por «N TÍTULO»; se quedan las que siguen un orden creciente (descarta notas al pie)."""
    found, last = [], 0
    for index, text in enumerate(pages):
        match = CHAPTER_START.match(re.sub(r"\s+", " ", text))
        if not match:
            continue
        number = int(match.group(1))
        if last < number <= last + 12:
            found.append((number, match.group(2).strip(" .:,").capitalize(), index + 1))
            last = number
    return found


def document(material) -> dict:
    key = _cache_key(material)
    data = cache.get(key)
    if data is None:
        data = _extract(material)
        cache.set(key, data, CACHE_SECONDS)
    return data


def pages(material) -> list[str]:
    return document(material)["pages"]


def chapters(material) -> list[Chapter]:
    data = document(material)
    total = len(data["pages"])
    raw = data["chapters"]
    result = []
    for i, (number, title, first) in enumerate(raw):
        last = raw[i + 1][2] - 1 if i + 1 < len(raw) else total
        result.append(Chapter(number, title, first, max(first, last)))
    return result


def find_chapter(material, number: int) -> Chapter | None:
    """El capítulo `number`: por su número si se detectó; si no, el n-ésimo del índice."""
    items = chapters(material)
    for chapter in items:
        if chapter.number == number:
            return chapter
    if items and all(c.number is None for c in items) and 1 <= number <= len(items):
        return items[number - 1]
    return None


def search(material, text: str, limit: int = 10) -> list[dict]:
    """Páginas donde aparece `text` (sin distinguir mayúsculas), con un fragmento alrededor."""
    needle = text.strip().lower()
    if not needle:
        return []
    hits = []
    for index, page in enumerate(pages(material)):
        position = page.lower().find(needle)
        if position >= 0:
            start = max(0, position - 120)
            hits.append({"pagina": index + 1, "fragmento": page[start : position + len(needle) + 120]})
            if len(hits) >= limit:
                break
    return hits
