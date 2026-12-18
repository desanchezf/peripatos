import httpx
import ollama
from django.conf import settings
from rest_framework import serializers
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from peripatos.editing import StaffEditViewSet

from .models import LLMModel


class LLMModelEditSerializer(serializers.ModelSerializer):
    provider_label = serializers.CharField(source="get_provider_display", read_only=True)
    available = serializers.SerializerMethodField()

    class Meta:
        model = LLMModel
        fields = ["id", "provider", "provider_label", "name", "display_name", "position", "is_active", "available"]

    def get_available(self, obj):
        return obj.is_active and (obj.provider != LLMModel.Provider.ANTHROPIC or bool(settings.ANTHROPIC_API_KEY))


class LLMModelEditViewSet(StaffEditViewSet):
    queryset = LLMModel.objects.all()
    serializer_class = LLMModelEditSerializer


class ProviderStatusView(APIView):
    """Qué se puede añadir: si hay clave de Claude y qué modelos tiene descargados Ollama."""

    permission_classes = [IsAdminUser]

    def get(self, request):
        try:
            installed = sorted(m.model for m in ollama.Client(host=settings.OLLAMA_BASE_URL, timeout=3).list().models)
            ollama_error = ""
        except (ConnectionError, httpx.HTTPError, ollama.ResponseError) as exc:
            installed, ollama_error = [], f"No se puede conectar con Ollama en {settings.OLLAMA_BASE_URL} ({exc.__class__.__name__})."
        return Response(
            {
                "anthropic_configured": bool(settings.ANTHROPIC_API_KEY),
                "ollama_url": settings.OLLAMA_BASE_URL,
                "ollama_models": installed,
                "ollama_error": ollama_error,
            }
        )
