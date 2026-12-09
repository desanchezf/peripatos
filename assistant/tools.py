"""Herramientas del asistente: consultan la plataforma y guardan notas y marcadores del usuario.

Las escrituras pasan por los mismos viewsets que el frontal (APIRequestFactory + force_authenticate), así que tienen
su validación y solo tocan lo del usuario. No hay herramientas de borrado: eso se hace en la interfaz.

Pensado también para modelos locales pequeños: se quitan los argumentos vacíos, se validan tipos y campos antes de
ejecutar, y los errores vuelven al modelo con texto que le dice cómo corregir la llamada.
"""

import json
import logging

from django.db import transaction
from rest_framework.test import APIRequestFactory, force_authenticate

from labs.models import Submission
from quizzes.models import Attempt
from roadmap.models import PathEnrollment
from theory.models import Material, Note, ReadingProgress
from theory.views import BookmarkViewSet, NoteViewSet

logger = logging.getLogger(__name__)

MAX_RESULT = 6000
CONTENT_CHARS = 5000

RULES = """Puedes consultar los datos de la plataforma y guardar notas y marcadores del usuario con las herramientas.
- Usa las herramientas en vez de suponer los datos. Para guardar una nota necesitas el id del material: búscalo con
  buscar_materiales; nunca lo adivines.
- Si una herramienta da error, corrige la llamada y repítela; si no puedes, di que no se ha guardado y por qué.
- Nunca digas que has guardado algo si la herramienta no lo ha confirmado. No puedes borrar: el usuario lo hace
  desde la pantalla."""


class ToolError(Exception):
    """Error que vuelve al modelo como resultado de la herramienta."""


def _call(viewset, actions, user, method, *, pk=None, data=None):
    request = getattr(APIRequestFactory(), method)("/", data=data, format="json")
    force_authenticate(request, user=user)
    response = viewset.as_view(actions)(request, pk=pk) if pk is not None else viewset.as_view(actions)(request)
    if response.status_code == 404:
        raise ToolError(f"No existe uno tuyo con id {pk}: búscalo con listar_notas.")
    if response.status_code >= 400:
        raise ToolError(json.dumps(response.data, ensure_ascii=False, default=str))
    return response.data


def _material(material_id):
    if not Material.objects.filter(pk=material_id).exists():
        known = "; ".join(f"{m.pk}: {m.title}" for m in Material.objects.order_by("title")[:25])
        raise ToolError(f"No existe el material {material_id}. Repite la llamada con uno de estos ids: {known or 'ninguno'}.")


# --- Herramientas -----------------------------------------------------------------------------------------------------


def buscar_materiales(user, texto: str = ""):
    materials = Material.objects.order_by("title")
    if texto:
        materials = materials.filter(title__icontains=texto)
    progress = {p.material_id: p for p in ReadingProgress.objects.filter(user=user)}
    return [
        {
            "id": m.pk,
            "titulo": m.title,
            "tipo": m.get_kind_display(),
            "leido": f"{progress[m.pk].percent:g} %" if m.pk in progress else "0 %",
        }
        for m in materials[:25]
    ]


def leer_material(user, id: int):
    material = Material.objects.filter(pk=id).first()
    if material is None:
        _material(id)
    if not material.content:
        return f"«{material.title}» es un fichero {material.format.upper()}: su texto no está disponible para el asistente."
    text = material.content
    return f"«{material.title}»\n\n{text[:CONTENT_CHARS]}" + ("\n\n[…recortado]" if len(text) > CONTENT_CHARS else "")


def mi_progreso(user):
    reading = ReadingProgress.objects.filter(user=user).select_related("material").order_by("-updated_at")[:15]
    attempts = Attempt.objects.filter(user=user).select_related("quiz")[:10]
    submissions = Submission.objects.filter(user=user).select_related("lab").order_by("-submitted_at")[:10]
    paths = PathEnrollment.objects.filter(user=user).select_related("path")
    return {
        "lecturas": [
            {"material": r.material.title, "leido": f"{r.percent:g} %", "terminado": r.finished_at is not None}
            for r in reading
        ],
        "cuestionarios": [
            {"cuestionario": a.quiz.title, "aciertos": f"{a.score}/{a.total}", "fecha": a.submitted_at.date()}
            for a in attempts
        ],
        "laboratorios": [{"laboratorio": s.lab.title, "estado": s.get_status_display()} for s in submissions],
        "trayectorias": [str(e.path) for e in paths],
    }


def listar_notas(user, material: int | None = None):
    notes = Note.objects.filter(user=user).select_related("material").order_by("-updated_at")
    if material:
        notes = notes.filter(material_id=material)
    return [{"id": n.pk, "material": n.material.title, "titulo": n.label, "texto": n.text[:300]} for n in notes[:25]]


def crear_nota(user, material: int, texto: str, titulo: str = "", cita: str = ""):
    _material(material)
    data = {"material": material, "text": texto, "label": titulo, "quote": cita}
    return _call(NoteViewSet, {"post": "create"}, user, "post", data=data)


def editar_nota(user, id: int, texto: str = "", titulo: str = ""):
    data = {k: v for k, v in {"text": texto, "label": titulo}.items() if v}
    if not data:
        raise ToolError("Indica el texto o el título nuevos.")
    return _call(NoteViewSet, {"patch": "partial_update"}, user, "patch", pk=id, data=data)


def crear_marcador(user, material: int, ubicacion: str, titulo: str = ""):
    _material(material)
    data = {"material": material, "location": ubicacion, "label": titulo}
    return _call(BookmarkViewSet, {"post": "create"}, user, "post", data=data)


def _schema(properties, required=()):
    return {"type": "object", "properties": properties, "required": list(required)}


TOOLS = {
    "buscar_materiales": (
        buscar_materiales,
        "Busca lecturas y materiales de teoría por título (vacío: todos) con su id y lo que lleva leído el usuario",
        _schema({"texto": {"type": "string"}}),
    ),
    "leer_material": (
        leer_material,
        "Devuelve el texto de un material (los que no son PDF ni EPUB) para responder dudas sobre él",
        _schema({"id": {"type": "integer"}}, ["id"]),
    ),
    "mi_progreso": (
        mi_progreso,
        "Progreso del usuario: lecturas, intentos de cuestionarios, entregas de laboratorios y trayectorias",
        _schema({}),
    ),
    "listar_notas": (
        listar_notas,
        "Notas de lectura del usuario, con su id (opcional: solo las de un material)",
        _schema({"material": {"type": "integer", "description": "id del material"}}),
    ),
    "crear_nota": (
        crear_nota,
        "Guarda una nota de lectura del usuario sobre un material",
        _schema(
            {
                "material": {"type": "integer", "description": "id del material (buscar_materiales)"},
                "texto": {"type": "string"},
                "titulo": {"type": "string"},
                "cita": {"type": "string", "description": "Fragmento del material al que se refiere"},
            },
            ["material", "texto"],
        ),
    ),
    "editar_nota": (
        editar_nota,
        "Cambia el texto o el título de una nota del usuario",
        _schema({"id": {"type": "integer"}, "texto": {"type": "string"}, "titulo": {"type": "string"}}, ["id"]),
    ),
    "crear_marcador": (
        crear_marcador,
        "Guarda un marcador en un material (página del PDF o posición del EPUB)",
        _schema(
            {"material": {"type": "integer"}, "ubicacion": {"type": "string"}, "titulo": {"type": "string"}},
            ["material", "ubicacion"],
        ),
    ),
}
WRITE_TOOLS = {"crear_nota", "editar_nota", "crear_marcador"}

_TYPES = {"string": str, "integer": int, "number": (int, float), "boolean": bool, "object": dict, "array": list}


def definitions():
    """[(nombre, descripción, esquema JSON)] para los proveedores."""
    return [(name, description, schema) for name, (_, description, schema) in TOOLS.items()]


def validate(schema, args):
    errors = [f"falta el campo obligatorio '{f}'" for f in schema.get("required", []) if f not in args]
    props = schema.get("properties", {})
    for key, value in args.items():
        if key not in props:
            errors.append(f"campo desconocido '{key}' (válidos: {', '.join(props) or 'ninguno'})")
            continue
        expected = props[key].get("type")
        python = _TYPES.get(expected)
        if python and (not isinstance(value, python) or (isinstance(value, bool) and expected != "boolean")):
            errors.append(f"'{key}' debe ser {expected}")
    return errors


def run(user, name, arguments):
    """Ejecuta una herramienta: (resultado en texto, es_error)."""
    if name not in TOOLS:
        return f"Herramienta desconocida: {name}. Usa una de estas: {', '.join(TOOLS)}.", True
    if isinstance(arguments, str):
        try:
            arguments = json.loads(arguments or "{}")
        except ValueError:
            return "Los argumentos no son JSON válido.", True
    fn, _, schema = TOOLS[name]
    args = {k: v for k, v in (arguments or {}).items() if v not in (None, "")}
    if errors := validate(schema, args):
        return "Argumentos no válidos: " + "; ".join(errors), True
    try:
        with transaction.atomic():
            result = fn(user, **args)
    except ToolError as exc:
        return f"Error: {exc}", True
    except Exception as exc:  # noqa: BLE001 — el error vuelve al modelo, no corta la respuesta
        logger.exception("asistente: falló la herramienta %s", name)
        return f"Error: {exc}", True
    text = result if isinstance(result, str) else json.dumps(result, ensure_ascii=False, default=str)
    return text[:MAX_RESULT], False


class Toolbox:
    """Las herramientas de un usuario, para los proveedores."""

    def __init__(self, user):
        self.user = user

    @staticmethod
    def definitions():
        return definitions()

    def run(self, name, arguments):
        return run(self.user, name, arguments)
