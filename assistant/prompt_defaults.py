"""Textos por defecto de los prompts del asistente (editables en el admin: Asistente → Prompts)."""


def _system():
    from .providers import SYSTEM_PROMPT

    return SYSTEM_PROMPT


def _rules():
    from .tools import RULES

    return RULES


def _no_tools():
    from .providers import NO_TOOLS_PROMPT

    return NO_TOOLS_PROMPT


PROMPT_DEFAULTS = {
    "sistema": ("Quién es el asistente y para qué sirve. Va al principio de cada conversación.", _system),
    "reglas": ("Cómo usar las herramientas de la plataforma (modelos con herramientas).", _rules),
    "sin_herramientas": ("Lo que se le dice a un modelo que no puede usar herramientas.", _no_tools),
}
