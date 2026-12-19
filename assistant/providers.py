"""Proveedores de modelos. Todos emiten los mismos eventos, y el frontal no depende de cuál responde:

    {"type": "text", "text": ...}
    {"type": "usage", "input_tokens": ..., "output_tokens": ...}
    {"type": "tool", "name": ..., "ok": ..., "write": ..., "detail": ...}   (con `toolbox`: una por herramienta usada)

Con `toolbox` (tools.Toolbox) el modelo puede llamar a herramientas: el proveedor las ejecuta y repite la petición con
el resultado hasta que responde sin pedir ninguna (como mucho MAX_TOOL_ROUNDS veces).
"""

import anthropic
import httpx
import ollama
from django.conf import settings

from .models import LLMModel
from .tools import RULES, WRITE_TOOLS

SYSTEM_PROMPT = (
    "Eres el asistente de Peripatos, una plataforma de formación con lecturas, cuestionarios, "
    "laboratorios y roadmaps. Ayudas a estudiar y a resolver dudas. Responde en el idioma del usuario."
)
NO_TOOLS_PROMPT = "No puedes consultar los datos de la plataforma: si te preguntan por ellos, dilo en lugar de suponerlos."

MAX_TOOL_ROUNDS = 6

# Las conversaciones de estudio no necesitan más. Opus 5.5 y Haiku 5.5 ya usan medium por defecto; Sonnet 5.5, high
EFFORT = "medium"
EFFORT_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-fable-5-1"}
# Si el clasificador de seguridad rechaza la petición, la API la repite en el modelo que recomienda Anthropic
REFUSAL_FALLBACK_MODELS = {"claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-1"}

# Ollama usa 4096 tokens si no se le indica otra cosa, y lo que no cabe lo recorta sin avisar
OLLAMA_CONTEXT = 8192


class ProviderError(Exception):
    """Error del proveedor que se muestra al usuario."""


def system_prompt(toolbox):
    """Los textos del admin (Asistente → Prompts) si se han personalizado; si no, los de aquí."""
    from .prompt_texts import get

    return f"{get('sistema')}\n\n{get('reglas') if toolbox else get('sin_herramientas')}"


def run_tool(toolbox, name, arguments):
    """Ejecuta la herramienta: (texto para el modelo, evento para el frontal)."""
    text, is_error = toolbox.run(name, arguments)
    event = {"type": "tool", "name": name, "ok": not is_error, "write": name in WRITE_TOOLS, "detail": text[:300] if is_error else ""}
    return text, is_error, event


def describe_anthropic_error(exc):
    if isinstance(exc, anthropic.AuthenticationError):
        return "La API key de Anthropic no es válida."
    if isinstance(exc, anthropic.NotFoundError):
        return "El modelo no existe o la cuenta no tiene acceso."
    if isinstance(exc, anthropic.RateLimitError):
        return "Límite de peticiones de Anthropic alcanzado. Inténtalo en unos segundos."
    if isinstance(exc, anthropic.APIStatusError):
        return f"Error de la API de Anthropic ({exc.status_code}): {exc.message}"
    if isinstance(exc, anthropic.APIConnectionError):
        return "No se pudo conectar con la API de Anthropic."
    return str(exc)


def stream_anthropic(name, history, toolbox=None):
    client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
    messages = list(history)
    # max_tokens alto: en streaming no hay riesgo de timeout HTTP
    params = {
        "model": name,
        "max_tokens": 64000,
        "system": system_prompt(toolbox),
        # El historial se reenvía en cada turno: cacheado cuesta ~0,1x
        "cache_control": {"type": "ephemeral"},
    }
    if toolbox:
        params["tools"] = [{"name": n, "description": d, "input_schema": schema} for n, d, schema in toolbox.definitions()]
    if name in EFFORT_MODELS:
        params["output_config"] = {"effort": EFFORT}
    stream = client.messages.stream
    if name in REFUSAL_FALLBACK_MODELS:
        stream = client.beta.messages.stream
        params.update(betas=["server-side-fallback-2026-07-01"], fallbacks="default")

    said = False
    for _ in range(MAX_TOOL_ROUNDS):
        first = True
        try:
            with stream(**params, messages=messages) as response_stream:
                for event in response_stream:
                    if event.type == "text":
                        if first and said:
                            yield {"type": "text", "text": "\n\n"}  # el texto de cada vuelta, en su párrafo
                        first, said = False, True
                        yield {"type": "text", "text": event.text}
                response = response_stream.get_final_message()
        except anthropic.APIError as exc:
            raise ProviderError(describe_anthropic_error(exc)) from exc

        yield {"type": "usage", "input_tokens": response.usage.input_tokens, "output_tokens": response.usage.output_tokens}
        if response.stop_reason == "refusal":
            raise ProviderError("El modelo ha rechazado la petición.")
        if response.stop_reason == "max_tokens":
            raise ProviderError("La respuesta se cortó por superar la longitud máxima.")
        if response.stop_reason != "tool_use" or not toolbox:
            return
        # Se devuelve el contenido tal cual (también los bloques de razonamiento) y los resultados de cada llamada
        messages.append({"role": "assistant", "content": response.content})
        results = []
        for block in response.content:
            if block.type == "tool_use":
                text, is_error, event = run_tool(toolbox, block.name, block.input)
                yield event
                results.append({"type": "tool_result", "tool_use_id": block.id, "content": text, "is_error": is_error})
        messages.append({"role": "user", "content": results})
    raise ProviderError("El modelo ha encadenado demasiadas herramientas sin responder. Prueba a pedirlo por partes.")


def _ollama_tool_call(call):
    return {"function": {"name": call.function.name, "arguments": dict(call.function.arguments or {})}}


def stream_ollama(name, history, toolbox=None):
    client = ollama.Client(host=settings.OLLAMA_BASE_URL)
    messages = [{"role": "system", "content": system_prompt(toolbox)}, *history]
    tools = None
    if toolbox:
        tools = [{"type": "function", "function": {"name": n, "description": d, "parameters": schema}} for n, d, schema in toolbox.definitions()]

    said = False
    for _ in range(MAX_TOOL_ROUNDS):
        calls, content = [], []
        try:
            for chunk in client.chat(model=name, messages=messages, tools=tools, stream=True, options={"num_ctx": OLLAMA_CONTEXT}):
                if chunk.message.content:
                    if not content and said:
                        yield {"type": "text", "text": "\n\n"}  # el texto de cada vuelta, en su párrafo
                    said = True
                    content.append(chunk.message.content)
                    yield {"type": "text", "text": chunk.message.content}
                calls.extend(chunk.message.tool_calls or [])
                if chunk.done:
                    yield {"type": "usage", "input_tokens": chunk.prompt_eval_count or 0, "output_tokens": chunk.eval_count or 0}
        except ollama.ResponseError as exc:
            if exc.status_code == 404:
                raise ProviderError(f"El modelo {name} no está descargado en Ollama.") from exc
            if tools and "does not support tools" in str(exc.error):
                # Modelo sin herramientas: se responde sin ellas
                tools = None
                messages[0] = {"role": "system", "content": system_prompt(None)}
                continue
            raise ProviderError(f"Ollama: {exc.error}") from exc
        # En streaming, la librería deja pasar los errores de httpx sin convertirlos en ConnectionError
        except (ConnectionError, httpx.TransportError) as exc:
            raise ProviderError("No se pudo conectar con Ollama. ¿Está levantado el perfil ollama de Docker Compose?") from exc

        if not calls or not toolbox:
            return
        messages.append({"role": "assistant", "content": "".join(content), "tool_calls": [_ollama_tool_call(c) for c in calls]})
        for call in calls:
            text, _, event = run_tool(toolbox, call.function.name, call.function.arguments)
            yield event
            messages.append({"role": "tool", "tool_name": call.function.name, "content": text})
    raise ProviderError("El modelo ha encadenado demasiadas herramientas sin responder. Prueba a pedirlo por partes.")


def stream_chat(model, history, toolbox=None):
    streams = {LLMModel.Provider.ANTHROPIC: stream_anthropic, LLMModel.Provider.OLLAMA: stream_ollama}
    return streams[model.provider](model.name, history, toolbox)
