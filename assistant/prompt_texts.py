"""Prompts del asistente: el texto por defecto está en el código (DEFAULTS) y se puede personalizar en el admin."""

from django.db import DatabaseError

# clave → (descripción, función que devuelve el texto por defecto). Se rellena en prompt_defaults.
from .prompt_defaults import PROMPT_DEFAULTS


def defaults():
    return {key: (description, text()) for key, (description, text) in PROMPT_DEFAULTS.items()}


def get(key):
    """Texto vigente: el del admin si se ha personalizado; si no, el del código."""
    from .models import Prompt

    try:
        text = Prompt.objects.filter(key=key, customized=True).values_list("text", flat=True).first()
    except DatabaseError:  # p. ej. antes de migrar
        text = None
    if text is not None:
        return text
    return defaults()[key][1]


def sync_default_prompts(**kwargs):
    """Tras migrar: crea los prompts que falten y actualiza los no personalizados al texto del código."""
    from .models import Prompt

    for key, (description, text) in defaults().items():
        p = Prompt.objects.filter(key=key).first()
        if p is None:
            Prompt.objects.create(key=key, description=description, text=text, default_text=text)
            continue
        changed = {"default_text": text, "description": description}
        if not p.customized:
            changed["text"] = text
        if any(getattr(p, k) != v for k, v in changed.items()):
            Prompt.objects.filter(pk=p.pk).update(**changed)
