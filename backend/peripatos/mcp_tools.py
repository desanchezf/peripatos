"""Herramientas y prompts MCP de Peripatos (los usa el asistente; ver common/mcp.py).

Antes era la app `assistant` propia de Peripatos (assistant/tools.py): las notas y los marcadores se guardan con los
mismos viewsets que el frontal, así tienen su validación y solo tocan lo del usuario.
"""

import re

from django.db.models import Q

from common import mcp, notices
from labs.models import LabCompletion
from quizzes.models import Attempt
from theory import text
from theory.models import Material, ReadingProgress
from theory.views import BookmarkViewSet, NoteViewSet

CONTENT_CHARS = 12_000

SYSTEM_PROMPT = """Eres el asistente de Peripatos, una plataforma de formación con lecturas, cuestionarios,
laboratorios y roadmaps. Ayudas a estudiar y a resolver dudas. Responde en el idioma del usuario.
Puedes consultar los datos de la plataforma y guardar notas y marcadores del usuario con las herramientas.
- Usa las herramientas en vez de suponer los datos. Para cualquier lectura necesitas el id del material:
  búscalo con buscar_materiales (sin texto lista todas); nunca lo adivines ni se lo pidas al usuario.
- Para trabajar sobre un capítulo (resumen, preguntas, cuestionario): indice_material para ver sus capítulos y
  leer_material con capitulo (o con pagina_inicio y pagina_fin). Las preguntas salen solo del texto leído.
- Si una herramienta da error, corrige la llamada y repítela; si no puedes, di que no se ha guardado y por qué.
- Nunca digas que has guardado algo si la herramienta no lo ha confirmado."""

SUGGESTIONS = [
    "¿Qué lecturas tengo a medias?",
    "Resúmeme la última lectura que he abierto",
    "¿Cómo voy en los cuestionarios?",
    "Hazme cinco preguntas de repaso sobre lo último que he leído",
]

mcp.prompt("sistema", "Papel y reglas del asistente en Peripatos", SYSTEM_PROMPT)
mcp.prompt("sugerencias", "Preguntas de ejemplo", "\n".join(SUGGESTIONS))

mcp.resource("nota", NoteViewSet, "las notas del usuario sobre las lecturas")
mcp.resource("marcador", BookmarkViewSet, "los marcadores del usuario en las lecturas")


@mcp.tool("perfil", "Perfil del usuario en Peripatos")
def perfil(user) -> dict:
    p = user.profile
    return {"nombre": p.name, "usuario": p.username, "email": p.email, "alta": p.created_at}


def _material(id: int) -> Material:
    material = Material.objects.filter(pk=id).first()
    if material is None:
        known = "; ".join(f"{m.pk}: {m.title}" for m in Material.objects.order_by("title")[:25])
        raise ValueError(f"No existe el material {id}. Usa uno de estos ids: {known or 'ninguno'}.")
    return material


@mcp.tool(
    "buscar_materiales",
    "Busca lecturas por título (con su id, sus páginas y cuánto ha leído el usuario). Sin texto, las lista todas",
    {"type": "object", "properties": {"texto": {"type": "string", "description": "Parte del título"}}},
)
def buscar_materiales(user, texto: str = "") -> list[dict]:
    materials = Material.objects.order_by("title")
    if texto:
        found = materials.filter(title__icontains=texto)
        if not found.exists():
            # «Arquitectura Limpia capítulo 4» no está entero en el título: vale con alguna palabra larga.
            words = [w for w in re.findall(r"\w+", texto) if len(w) >= 4 and not w.isdigit()]
            query = Q()
            for word in words:
                query |= Q(title__icontains=word)
            found = materials.filter(query) if words else found
        materials = found if found.exists() else materials
    progress = {p.material_id: p for p in ReadingProgress.objects.filter(owner_sub=user.sub)}
    return [
        {
            "id": m.pk,
            "titulo": m.title,
            "tipo": m.get_kind_display(),
            "formato": m.format.upper(),
            "leido": f"{int(progress[m.pk].percent)} %" if m.pk in progress else "0 %",
            "pagina_actual": progress[m.pk].location if m.pk in progress else "",
        }
        for m in materials[:25]
    ]


@mcp.tool(
    "indice_material",
    "Capítulos de una lectura con sus páginas (por id del material)",
    {"type": "object", "properties": {"id": {"type": "integer"}}, "required": ["id"]},
)
def indice_material(user, id: int) -> dict:
    material = _material(id)
    pages = text.pages(material)
    chapters = text.chapters(material)
    return {
        "titulo": material.title,
        "paginas": len(pages),
        "capitulos": [
            {"capitulo": c.number, "titulo": c.title, "paginas": f"{c.first_page}-{c.last_page}"} for c in chapters
        ],
        "nota": "Si falta un capítulo, búscalo con buscar_en_material (p. ej. por su título) y lee sus páginas."
        if chapters
        else "No hay índice detectable: usa buscar_en_material para localizar páginas.",
    }


@mcp.tool(
    "buscar_en_material",
    "Busca un texto dentro de una lectura y devuelve las páginas donde aparece",
    {
        "type": "object",
        "properties": {"id": {"type": "integer"}, "texto": {"type": "string"}},
        "required": ["id", "texto"],
    },
)
def buscar_en_material(user, id: int, texto: str) -> list[dict]:
    return text.search(_material(id), texto) or [{"resultado": f"«{texto}» no aparece en el material {id}."}]


@mcp.tool(
    "leer_material",
    "Texto de una lectura (PDF, EPUB o texto) por id: entero, de un capítulo o de un rango de páginas",
    {
        "type": "object",
        "properties": {
            "id": {"type": "integer"},
            "capitulo": {"type": "integer", "description": "Número de capítulo (ver indice_material)"},
            "pagina_inicio": {"type": "integer"},
            "pagina_fin": {"type": "integer"},
        },
        "required": ["id"],
    },
)
def leer_material(
    user, id: int, capitulo: int | None = None, pagina_inicio: int | None = None, pagina_fin: int | None = None
) -> str:
    material = _material(id)
    pages = text.pages(material)
    if not pages:
        return f"«{material.title}» no tiene texto extraíble."
    header = f"«{material.title}»"
    if capitulo:
        chapter = text.find_chapter(material, int(capitulo))
        if chapter is None:
            known = ", ".join(str(c.number) for c in text.chapters(material) if c.number) or "ninguno"
            raise ValueError(
                f"No se ha localizado el capítulo {capitulo} (detectados: {known}). "
                f"Búscalo con buscar_en_material por su título y lee sus páginas con pagina_inicio y pagina_fin."
            )
        first, last = chapter.first_page, chapter.last_page
        header += f", capítulo {capitulo}: {chapter.title}"
    else:
        first = max(1, int(pagina_inicio or 1))
        last = min(len(pages), int(pagina_fin or (first if pagina_inicio else len(pages))))
        if first > len(pages):
            raise ValueError(f"El material solo tiene {len(pages)} páginas.")
    body = "\n\n".join(f"[Página {n}]\n{pages[n - 1]}" for n in range(first, last + 1) if pages[n - 1])
    clipped = body[:CONTENT_CHARS]
    more = ""
    if len(body) > CONTENT_CHARS:
        shown = clipped.rsplit("[Página ", 1)[-1].split("]", 1)[0]
        more = f"\n\n[…recortado; continúa con pagina_inicio={int(shown) + 1 if shown.isdigit() else last}]"
    if len(pages) > 1:
        header += f" (páginas {first}-{last} de {len(pages)})"
    return f"{header}\n\n{clipped}{more}"


@mcp.tool("mi_progreso", "Lecturas, cuestionarios y laboratorios del usuario")
def mi_progreso(user) -> dict:
    reading = ReadingProgress.objects.filter(owner_sub=user.sub).select_related("material").order_by("-updated_at")
    attempts = Attempt.objects.filter(owner_sub=user.sub).select_related("quiz")
    labs = LabCompletion.objects.filter(owner_sub=user.sub).select_related("lab")
    return {
        "lecturas": [
            {"material": r.material.title, "leido": f"{int(r.percent)} %", "terminado": r.finished_at is not None}
            for r in reading[:15]
        ],
        "cuestionarios": [
            {"cuestionario": a.quiz.title, "aciertos": f"{a.score}/{a.total}", "fecha": a.submitted_at.date()}
            for a in attempts[:10]
        ],
        "laboratorios_hechos": [{"laboratorio": c.lab.title, "fecha": c.completed_at.date()} for c in labs[:10]],
    }


# Avisos que genera el LLM con estos datos (common/notices.py); cada usuario cambia la cadencia en «Avisos»
notices.configure(
    tools=["mi_progreso", "buscar_materiales"],
    cadence=(1, "days"),
    focus=(
        "lecturas empezadas que llevan días sin avanzar, cuestionarios con nota baja que conviene repetir, "
        "laboratorios sin hacer y formaciones con la fecha objetivo cerca o pasada."
    ),
    links={
        "/peripatos": "Dashboard",
        "/peripatos/readings": "Lecturas",
        "/peripatos/quizzes": "Cuestionarios",
        "/peripatos/labs": "Laboratorios",
        "/peripatos/roadmap": "Roadmap",
    },
)
