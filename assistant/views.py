import json
import time

from django.http import StreamingHttpResponse
from rest_framework import generics, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from . import llm_usage
from .models import Conversation, LLMModel, LLMRequest, Message
from .providers import ProviderError, stream_chat
from .tools import Toolbox
from .serializers import ChatSerializer, ConversationDetailSerializer, ConversationSerializer, LLMModelSerializer


def sse(event):
    return f"data: {json.dumps(event, ensure_ascii=False)}\n\n"


class LLMModelListView(generics.ListAPIView):
    serializer_class = LLMModelSerializer
    pagination_class = None

    def get_queryset(self):
        return LLMModel.objects.available()


class ConversationViewSet(viewsets.ModelViewSet):
    http_method_names = ["get", "post", "delete", "head", "options"]
    # Solo limita las acciones que lo fijan: DRF exige que el atributo exista para aceptarlo en @action
    throttle_scope = None

    def get_queryset(self):
        return Conversation.objects.filter(user=self.request.user)

    def get_serializer_class(self):
        return ConversationDetailSerializer if self.action == "retrieve" else ConversationSerializer

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    # Cada mensaje cuesta dinero o CPU: límite por usuario (DEFAULT_THROTTLE_RATES)
    @action(detail=True, methods=["post"], throttle_scope="assistant")
    def chat(self, request, pk=None):
        """Envía un mensaje y devuelve la respuesta como Server-Sent Events."""
        conversation = self.get_object()
        serializer = ChatSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        model = serializer.validated_data.get("model") or conversation.model
        # El de la conversación puede haberse desactivado desde que se usó
        if model is None or not LLMModel.objects.available().filter(pk=model.pk).exists():
            raise ValidationError({"model": "Elige un modelo disponible."})

        text = serializer.validated_data["message"]
        Message.objects.create(conversation=conversation, role=Message.Role.USER, content=text)
        conversation.model = model
        conversation.title = conversation.title or text[:60]
        conversation.save()

        history = [{"role": m.role, "content": m.content} for m in conversation.messages.all()]
        response = StreamingHttpResponse(
            self.event_stream(conversation, model, history, Toolbox(request.user), request.user), content_type="text/event-stream"
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"  # que nginx no acumule la respuesta
        return response

    def event_stream(self, conversation, model, history, toolbox=None, user=None):
        text, steps = [], []
        usage = {"input_tokens": 0, "output_tokens": 0}
        started, error = time.monotonic(), ""
        try:
            for event in stream_chat(model, history, toolbox):
                if event["type"] == "usage":
                    for key in usage:
                        usage[key] += event[key]
                    continue
                if event["type"] == "tool":
                    steps.append({k: event[k] for k in ("name", "ok", "write", "detail")})
                else:
                    text.append(event["text"])
                yield sse(event)
        except ProviderError as exc:
            error = str(exc)
            yield sse({"type": "error", "message": error})
        finally:
            llm_usage.record(
                user=user,
                provider=model.provider,
                model=model.name,
                request={"model": model.name, "messages": history},
                response={"text": "".join(text), "steps": steps, "usage": usage} if text or steps else None,
                latency_s=time.monotonic() - started,
                input_tokens=usage["input_tokens"] or None,
                output_tokens=usage["output_tokens"] or None,
                error=error or ("" if text or steps else "sin respuesta"),
            )
            # Se guarda lo recibido aunque el usuario pare la respuesta
            if text or steps:
                Message.objects.create(
                    conversation=conversation,
                    role=Message.Role.ASSISTANT,
                    content="".join(text),
                    model=model,
                    usage=usage,
                    steps=steps,
                )
        yield sse({"type": "done"})


class UsageView(APIView):
    """GET /api/assistant/usage/?days=30: uso del modelo del usuario (el de todos, en el admin)."""

    def get(self, request):
        try:
            days = min(max(int(request.query_params.get("days", 30)), 1), 365)
        except ValueError:
            days = 30
        return Response(llm_usage.summary(LLMRequest.objects.filter(user=request.user), days))
