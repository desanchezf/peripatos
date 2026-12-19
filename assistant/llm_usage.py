"""Registro y resumen de las llamadas al modelo (`LLMRequest`): una por mensaje del asistente."""

import json
import logging
from datetime import timedelta

from django.db.models import Avg, Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from . import crypto
from .models import LLMRequest

logger = logging.getLogger(__name__)


def record(*, user, provider, model, request, response, latency_s, input_tokens=None, output_tokens=None, error=""):
    """Guarda una llamada. Nunca rompe la respuesta al usuario: si falla, solo se registra en el log."""
    try:
        LLMRequest.objects.create(
            user=user,
            source="asistente",
            provider=provider,
            model=model,
            status=LLMRequest.Status.FAILED if error else LLMRequest.Status.COMPLETED,
            error=error[:300],
            request_enc=crypto.encrypt(request),
            response_enc=crypto.encrypt(response) if response else None,
            request_bytes=len(json.dumps(request, ensure_ascii=False, default=str).encode()),
            response_bytes=len(json.dumps(response, ensure_ascii=False, default=str).encode()) if response else None,
            latency_ms=round(latency_s * 1000),
            prompt_tokens=input_tokens,
            completion_tokens=output_tokens,
            tokens_per_second=round(output_tokens / latency_s, 2) if output_tokens and latency_s else None,
        )
    except Exception:  # noqa: BLE001 — el registro no puede romper la respuesta
        logger.exception("asistente: no se pudo registrar la llamada al modelo")


def summary(queryset, days=30):
    """Totales, por día, por modelo y por origen de las llamadas de los últimos `days` días (mismo formato que las
    apps de la plantilla, para que el frontal sea igual)."""
    qs = queryset.filter(created_at__gte=timezone.now() - timedelta(days=days))
    failed = Q(status=LLMRequest.Status.FAILED)
    totals = qs.aggregate(
        requests=Count("id"),
        failed=Count("id", filter=failed),
        prompt_tokens=Sum("prompt_tokens"),
        completion_tokens=Sum("completion_tokens"),
        avg_latency_ms=Avg("latency_ms"),
        avg_tokens_per_second=Avg("tokens_per_second"),
    )
    by_day = (
        qs.annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(requests=Count("id"), failed=Count("id", filter=failed), tokens=Sum("completion_tokens"))
        .order_by("day")
    )
    by_model = (
        qs.values("model")
        .annotate(
            requests=Count("id"),
            failed=Count("id", filter=failed),
            prompt_tokens=Sum("prompt_tokens"),
            completion_tokens=Sum("completion_tokens"),
            avg_latency_ms=Avg("latency_ms"),
        )
        .order_by("-requests")
    )
    by_source = qs.values("source").annotate(requests=Count("id")).order_by("-requests")
    recent = qs.values(
        "id", "created_at", "source", "model", "status", "error", "latency_ms", "prompt_tokens", "completion_tokens"
    )[:20]

    def rnd(v):
        return round(v) if v is not None else None

    tps = totals["avg_tokens_per_second"]
    return {
        "days": days,
        "totals": {
            **{k: totals[k] or 0 for k in ("requests", "failed", "prompt_tokens", "completion_tokens")},
            "avg_latency_ms": rnd(totals["avg_latency_ms"]),
            "avg_tokens_per_second": round(tps, 1) if tps else None,
        },
        "by_day": [{**d, "day": d["day"].isoformat(), "tokens": d["tokens"] or 0} for d in by_day],
        "by_model": [
            {
                **m,
                "prompt_tokens": m["prompt_tokens"] or 0,
                "completion_tokens": m["completion_tokens"] or 0,
                "avg_latency_ms": rnd(m["avg_latency_ms"]),
            }
            for m in by_model
        ],
        "by_source": [{"source": s["source"] or "app", "requests": s["requests"]} for s in by_source],
        "recent": list(recent),
    }
