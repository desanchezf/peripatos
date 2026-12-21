"""Herramientas y prompts MCP de Peripatos (los usa el asistente; ver common/mcp.py).

Antes era la app `assistant` propia de Peripatos (assistant/tools.py): las notas y los marcadores se guardan con los
mismos viewsets que el frontal, así tienen su validación y solo tocan lo del usuario.
"""

from common import mcp
from labs.models import Submission
from quizzes.models import Attempt
from roadmap.models import PathEnrollment
from theory.models import Material, ReadingProgress
from theory.views import BookmarkViewSet, NoteViewSet

CONTENT_CHARS = 5000

SYSTEM_PROMPT = """Eres el asistente de Peripatos, una plataforma de formación con lecturas, cuestionarios,
laboratorios y roadmaps. Ayudas a estudiar y a resolver dudas. Responde en el idioma del usuario.
Puedes consultar los datos de la plataforma y guardar notas y marcadores del usuario con las herramientas.
- Usa las herramientas en vez de suponer los datos. Para guardar una nota o un marcador necesitas el id del
  material: búscalo con buscar_materiales; nunca lo adivines.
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


@mcp.tool(
    "buscar_materiales",
    "Busca lecturas por título (con su id y cuánto ha leído el usuario)",
    {"type": "object", "properties": {"texto": {"type": "string", "description": "Parte del título"}}},
)
def buscar_materiales(user, texto: str = "") -> list[dict]:
    materials = Material.objects.order_by("title")
    if texto:
        materials = materials.filter(title__icontains=texto)
    progress = {p.material_id: p for p in ReadingProgress.objects.filter(owner_sub=user.sub)}
    return [
        {
            "id": m.pk,
            "titulo": m.title,
            "tipo": m.get_kind_display(),
            "leido": f"{progress[m.pk].percent:g} %" if m.pk in progress else "0 %",
        }
        for m in materials[:25]
    ]


@mcp.tool(
    "leer_material",
    "Texto de una lectura (por id; los PDF y EPUB no tienen texto disponible)",
    {"type": "object", "properties": {"id": {"type": "integer"}}, "required": ["id"]},
)
def leer_material(user, id: int) -> str:
    material = Material.objects.filter(pk=id).first()
    if material is None:
        known = "; ".join(f"{m.pk}: {m.title}" for m in Material.objects.order_by("title")[:25])
        raise ValueError(f"No existe el material {id}. Usa uno de estos ids: {known or 'ninguno'}.")
    if not material.content:
        return f"«{material.title}» es un fichero {material.format.upper()}: su texto no está disponible."
    text = material.content
    return f"«{material.title}»\n\n{text[:CONTENT_CHARS]}" + ("\n\n[…recortado]" if len(text) > CONTENT_CHARS else "")


@mcp.tool("mi_progreso", "Lecturas, cuestionarios, laboratorios y trayectorias del usuario")
def mi_progreso(user) -> dict:
    reading = ReadingProgress.objects.filter(owner_sub=user.sub).select_related("material").order_by("-updated_at")
    attempts = Attempt.objects.filter(owner_sub=user.sub).select_related("quiz")
    submissions = Submission.objects.filter(owner_sub=user.sub).select_related("lab").order_by("-submitted_at")
    paths = PathEnrollment.objects.filter(owner_sub=user.sub).select_related("path")
    return {
        "lecturas": [
            {"material": r.material.title, "leido": f"{r.percent:g} %", "terminado": r.finished_at is not None}
            for r in reading[:15]
        ],
        "cuestionarios": [
            {"cuestionario": a.quiz.title, "aciertos": f"{a.score}/{a.total}", "fecha": a.submitted_at.date()}
            for a in attempts[:10]
        ],
        "laboratorios": [{"laboratorio": s.lab.title, "estado": s.get_status_display()} for s in submissions[:10]],
        "trayectorias": [str(e.path) for e in paths],
    }
