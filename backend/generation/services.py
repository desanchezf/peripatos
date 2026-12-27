"""Genera cuestionarios, laboratorios y formaciones con el LLM a partir de un material (o un capítulo) o de un área.

Lo generado se guarda con los mismos serializadores que los editores, así que pasa sus validaciones y luego se
revisa y corrige en el editor.
"""

import logging
import random

from django.utils import timezone
from rest_framework.exceptions import ValidationError

from assistant.usage import as_source, default_model
from common.llm import LLMBadResponse, LLMUnavailable, ask_json
from labs.editing import LabEditSerializer
from labs.models import Lab
from quizzes.editing import QuizEditSerializer
from quizzes.models import Quiz
from roadmap.editing import TrainingEditSerializer
from theory import text
from theory.models import Material

from .models import GenerationJob

logger = logging.getLogger(__name__)

SOURCE_CHARS = 20_000  # cabe en el contexto (LLM_NUM_CTX) junto a la respuesta
MAX_TOKENS = 6000
DIFFICULTY = {"basic": "básico", "medium": "intermedio", "advanced": "avanzado"}
SYSTEM = "Eres un profesor que prepara material de formación técnica. Escribe siempre en español."


class GenerationError(Exception):
    """Algo que se le puede explicar al usuario (capítulo inexistente, respuesta inservible…)."""


def source(params: dict) -> tuple[str, str]:
    """(descripción, texto) del material elegido: el capítulo si se indicó, si no el documento (recortado)."""
    material = Material.objects.filter(pk=params.get("material")).first()
    if material is None:
        return "", ""
    pages = text.pages(material)
    index = params.get("chapter")
    if index:
        chapters = text.chapters(material)
        if not 1 <= index <= len(chapters):
            raise GenerationError(f"«{material.title}» no tiene el capítulo {index}.")
        chapter = chapters[index - 1]
        body = "\n\n".join(pages[chapter.first_page - 1 : chapter.last_page])
        label = f"«{material.title}», capítulo {chapter.number or index}: {chapter.title}"
    else:
        body = "\n\n".join(pages)
        label = f"«{material.title}»"
    body = body.strip()
    if not body:
        raise GenerationError(f"No se ha podido sacar texto de {label}.")
    return label, body[:SOURCE_CHARS]


def _brief(params: dict, what: str) -> list[dict]:
    """Mensajes comunes: de qué va, nivel, instrucciones extra y el texto de referencia."""
    label, body = source(params)
    area = (params.get("area") or "").strip()
    lines = [what]
    if label:
        lines.append(f"Básate en este material: {label}.")
    if area:
        lines.append(f"Área o tema: {area}.")
    lines.append(f"Nivel: {DIFFICULTY.get(params.get('difficulty'), 'intermedio')}.")
    if (params.get("instructions") or "").strip():
        lines.append(f"Indicaciones del profesor: {params['instructions'].strip()}")
    if body:
        lines.append(f"Texto del material (puede estar recortado):\n<<<\n{body}\n>>>")
    return [{"role": "system", "content": SYSTEM}, {"role": "user", "content": "\n\n".join(lines)}]


def _ask(messages: list[dict], schema: dict) -> dict:
    """Pide JSON; si la respuesta no sirve, lo intenta una vez más."""
    for attempt in range(2):
        try:
            data = ask_json(messages, schema, temperature=0.4, max_tokens=MAX_TOKENS, model=default_model())
        except LLMBadResponse:
            if attempt:
                raise
            continue
        if isinstance(data, dict):
            return data
    raise GenerationError("El modelo no devolvió lo que se le pidió.")


def _save(serializer_class, data: dict):
    serializer = serializer_class(data=data)
    try:
        serializer.is_valid(raise_exception=True)
    except ValidationError as exc:
        raise GenerationError(f"Lo generado no es válido: {exc.detail}") from exc
    return serializer.save()


QUIZ_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "questions": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "text": {"type": "string"},
                    "explanation": {"type": "string"},
                    "choices": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {"text": {"type": "string"}, "is_correct": {"type": "boolean"}},
                            "required": ["text", "is_correct"],
                        },
                    },
                },
                "required": ["text", "explanation", "choices"],
            },
        },
    },
    "required": ["title", "description", "questions"],
}


def generate_quiz(params: dict) -> Quiz:
    count, choices = params.get("count", 10), params.get("choices", 4)
    messages = _brief(
        params,
        f"Prepara un cuestionario tipo test de {count} preguntas, cada una con {choices} respuestas de las que "
        "solo una es correcta. Las respuestas incorrectas deben ser plausibles. Añade una explicación breve de "
        "por qué la correcta lo es. Pregunta por conceptos importantes, no por detalles anecdóticos. "
        "Devuelve JSON con title, description y questions.",
    )
    data = _ask(messages, QUIZ_SCHEMA)
    questions = []
    for item in data.get("questions") or []:
        options = [
            {"text": str(c.get("text", "")).strip()[:500], "is_correct": bool(c.get("is_correct"))}
            for c in item.get("choices") or []
            if isinstance(c, dict) and str(c.get("text", "")).strip()
        ]
        if len(options) >= 2 and any(o["is_correct"] for o in options) and str(item.get("text", "")).strip():
            random.shuffle(options)  # el modelo tiende a poner la correcta siempre en el mismo sitio
            questions.append(
                {
                    "text": item["text"].strip(),
                    "explanation": str(item.get("explanation", "")).strip(),
                    "choices": options,
                }
            )
    if not questions:
        raise GenerationError("El modelo no generó ninguna pregunta válida.")
    material = Material.objects.filter(pk=params.get("material")).first()
    topic = (params.get("topic") or params.get("area") or (material.title if material else "")).strip()[:120]
    return _save(
        QuizEditSerializer,
        {
            "title": str(data.get("title") or "Cuestionario").strip()[:200],
            "description": str(data.get("description") or "").strip(),
            "topic_name": topic,
            "questions": questions[:count],
        },
    )


LAB_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "theory": {"type": "string"},
        "requirements": {"type": "array", "items": {"type": "string"}},
        "exercises": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "statement": {"type": "string"},
                    "check": {"type": "string"},
                },
                "required": ["title", "statement", "check"],
            },
        },
    },
    "required": ["title", "theory", "requirements", "exercises"],
}


def lab_statement(requirements: list[str], exercises: list[dict]) -> str:
    parts = []
    if requirements:
        parts.append("**Qué necesitas en tu ordenador:**\n\n" + "\n".join(f"- {r}" for r in requirements))
    for n, exercise in enumerate(exercises, 1):
        block = f"### Ejercicio {n}. {exercise['title']}\n\n{exercise['statement']}"
        if exercise["check"]:
            block += f"\n\n**Cómo comprobarlo:** {exercise['check']}"
        parts.append(block)
    return "\n\n".join(parts)


def generate_lab(params: dict) -> Lab:
    count = params.get("count", 5)
    environment = (params.get("environment") or "").strip()
    messages = _brief(
        params,
        f"Prepara un laboratorio práctico de {count} ejercicios que el alumno hará por su cuenta en su ordenador "
        "(no entrega la solución). "
        + (f"Entorno o tecnología: {environment}. " if environment else "")
        + "Incluye una teoría breve en Markdown con lo necesario para hacerlo, la lista de requisitos (software "
        "que debe tener instalado) y ejercicios de dificultad creciente con un enunciado concreto en Markdown y "
        "una forma de comprobar por sí mismo que lo ha hecho bien. No incluyas las soluciones. "
        "Devuelve JSON con title, theory, requirements y exercises.",
    )
    data = _ask(messages, LAB_SCHEMA)
    exercises = [
        {
            "title": str(e.get("title", "")).strip() or "Ejercicio",
            "statement": str(e.get("statement", "")).strip(),
            "check": str(e.get("check", "")).strip(),
        }
        for e in data.get("exercises") or []
        if isinstance(e, dict) and str(e.get("statement", "")).strip()
    ][:count]
    if not exercises:
        raise GenerationError("El modelo no generó ningún ejercicio.")
    requirements = [str(r).strip() for r in data.get("requirements") or [] if str(r).strip()]
    return _save(
        LabEditSerializer,
        {
            "title": str(data.get("title") or "Laboratorio").strip()[:200],
            "theory": str(data.get("theory") or "").strip(),
            "statement": lab_statement(requirements, exercises),
        },
    )


TRAINING_SCHEMA = {
    "type": "object",
    "properties": {
        "title": {"type": "string"},
        "description": {"type": "string"},
        "steps": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "type": {"type": "string", "enum": ["reading", "quiz", "lab"]},
                    "id": {"type": "integer"},
                },
                "required": ["type", "id"],
            },
        },
    },
    "required": ["title", "description", "steps"],
}
STEP_FIELD = {"reading": "material", "quiz": "quiz", "lab": "lab"}
CATALOG_LIMIT = 150


def catalog() -> dict[str, dict[int, str]]:
    return {
        "reading": dict(Material.objects.values_list("id", "title")[:CATALOG_LIMIT]),
        "quiz": {
            q.id: f"{q.title} ({q.topic.name})" if q.topic else q.title
            for q in Quiz.objects.select_related("topic")[:CATALOG_LIMIT]
        },
        "lab": dict(Lab.objects.values_list("id", "title")[:CATALOG_LIMIT]),
    }


def generate_training(params: dict):
    """Formación: el modelo ordena lecturas, cuestionarios y laboratorios que ya existen."""
    count = params.get("count", 8)
    items = catalog()
    if not any(items.values()):
        raise GenerationError("No hay lecturas, cuestionarios ni laboratorios con los que montar la formación.")
    listing = "\n".join(
        f"- type={kind} id={pk}: {title}" for kind, entries in items.items() for pk, title in entries.items()
    )
    goal = (params.get("area") or "").strip()
    messages = [
        {"role": "system", "content": SYSTEM},
        {
            "role": "user",
            "content": (
                f"Monta una formación (roadmap) de como mucho {count} pasos"
                + (f" sobre: {goal}" if goal else "")
                + f". Nivel: {DIFFICULTY.get(params.get('difficulty'), 'intermedio')}. "
                + "Elige solo contenido de este catálogo que tenga que ver con el tema y ordénalo para aprender "
                "de forma progresiva: primero la lectura, luego el cuestionario para repasarla y después el "
                "laboratorio para practicar. No te inventes ids.\n"
                + (
                    f"Indicaciones del profesor: {params['instructions'].strip()}\n"
                    if params.get("instructions")
                    else ""
                )
                + f"\nCatálogo:\n{listing}\n\nDevuelve JSON con title, description (Markdown breve) y steps."
            ),
        },
    ]
    data = _ask(messages, TRAINING_SCHEMA)
    steps, seen = [], set()
    material = params.get("material")
    if material in items["reading"]:  # el material elegido va siempre primero
        steps.append({"material": material})
        seen.add(("reading", material))
    for step in data.get("steps") or []:
        kind, pk = (step.get("type"), step.get("id")) if isinstance(step, dict) else (None, None)
        if kind in items and pk in items[kind] and (kind, pk) not in seen:
            seen.add((kind, pk))
            steps.append({STEP_FIELD[kind]: pk})
    if not steps:
        raise GenerationError("El modelo no eligió ningún contenido del catálogo.")
    return _save(
        TrainingEditSerializer,
        {
            "title": str(data.get("title") or goal or "Formación").strip()[:200],
            "description": str(data.get("description") or "").strip(),
            "target_date": params.get("target_date"),
            "steps": steps[:count],
        },
    )


GENERATORS = {
    GenerationJob.Kind.QUIZ: generate_quiz,
    GenerationJob.Kind.LAB: generate_lab,
    GenerationJob.Kind.TRAINING: generate_training,
}


def run(job_id: int) -> None:
    job = GenerationJob.objects.filter(pk=job_id, status=GenerationJob.Status.PENDING).first()
    if job is None:
        return
    job.status = GenerationJob.Status.RUNNING
    job.save(update_fields=["status"])
    try:
        with as_source("generador"):
            job.result_id = GENERATORS[job.kind](job.params).id
        job.status = GenerationJob.Status.DONE
    except (GenerationError, LLMBadResponse, LLMUnavailable) as exc:
        job.status, job.error = GenerationJob.Status.FAILED, str(exc)
    except Exception:
        logger.exception("Falló la generación %s", job.id)
        job.status, job.error = GenerationJob.Status.FAILED, "Error inesperado al generar."
    job.finished_at = timezone.now()
    job.save(update_fields=["status", "error", "result_id", "finished_at"])
