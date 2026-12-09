import json
from unittest.mock import patch

import httpx
from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase
from rest_framework.throttling import ScopedRateThrottle

from types import SimpleNamespace

from theory.models import Material, Note

from .models import Conversation, LLMModel, Message
from .providers import ProviderError, stream_anthropic, stream_ollama
from .tools import Toolbox
from .views import ConversationViewSet

LOCMEM = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}


def events(response):
    body = b"".join(response.streaming_content).decode()
    return [json.loads(chunk[6:]) for chunk in body.split("\n\n") if chunk]


@override_settings(ANTHROPIC_API_KEY="", CACHES=LOCMEM)
class AssistantTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("ana", password="clave-segura-1")
        self.other = get_user_model().objects.create_user("luis", password="clave-segura-2")
        LLMModel.objects.all().delete()
        self.local = LLMModel.objects.create(provider=LLMModel.Provider.OLLAMA, name="local:1b")
        self.claude = LLMModel.objects.create(provider=LLMModel.Provider.ANTHROPIC, name="claude-opus-5-5")
        self.conversation = Conversation.objects.create(user=self.user)
        self.url = f"/api/assistant/conversations/{self.conversation.pk}/chat/"
        self.client.force_login(self.user)

    def post(self, **data):
        return self.client.post(self.url, {"message": "Hola", "model": self.local.pk, **data}, format="json")

    def test_requires_session(self):
        self.client.logout()
        self.assertIn(self.client.get("/api/assistant/models/").status_code, (401, 403))
        self.assertIn(self.post().status_code, (401, 403))

    def test_claude_is_hidden_without_api_key(self):
        names = [m["name"] for m in self.client.get("/api/assistant/models/").data]
        self.assertEqual(names, ["local:1b"])
        with override_settings(ANTHROPIC_API_KEY="clave"):
            names = [m["name"] for m in self.client.get("/api/assistant/models/").data]
        self.assertEqual(names, ["claude-opus-5-5", "local:1b"])

    def test_inactive_model_is_rejected(self):
        self.local.is_active = False
        self.local.save()
        with patch("assistant.views.stream_chat") as stream:
            self.assertEqual(self.post().status_code, 400)
        stream.assert_not_called()

    def test_conversation_model_no_longer_available_is_rejected(self):
        self.conversation.model = self.claude
        self.conversation.save()
        self.assertEqual(self.client.post(self.url, {"message": "Hola"}, format="json").status_code, 400)

    def test_chat_streams_and_saves_both_messages(self):
        chunks = [
            {"type": "text", "text": "Buenos "},
            {"type": "text", "text": "días"},
            {"type": "usage", "input_tokens": 3, "output_tokens": 2},
        ]
        with patch("assistant.views.stream_chat", return_value=iter(chunks)) as stream:
            response = self.post()
            self.assertEqual(response["Content-Type"], "text/event-stream")
            received = events(response)
        self.assertEqual(received, [{"type": "text", "text": "Buenos "}, {"type": "text", "text": "días"}, {"type": "done"}])
        stream.assert_called_once()
        self.assertEqual(stream.call_args.args[:2], (self.local, [{"role": "user", "content": "Hola"}]))
        self.assertEqual(stream.call_args.args[2].user, self.user)  # herramientas del usuario de la sesión

        user, assistant = self.conversation.messages.all()
        self.assertEqual((user.role, user.content), ("user", "Hola"))
        self.assertEqual((assistant.role, assistant.content, assistant.model), ("assistant", "Buenos días", self.local))
        self.assertEqual(assistant.usage, {"input_tokens": 3, "output_tokens": 2})
        self.conversation.refresh_from_db()
        self.assertEqual(self.conversation.title, "Hola")

    def test_history_is_sent_in_order(self):
        Message.objects.create(conversation=self.conversation, role="user", content="Uno")
        Message.objects.create(conversation=self.conversation, role="assistant", content="Dos")
        with patch("assistant.views.stream_chat", return_value=iter([])) as stream:
            events(self.post(message="Tres"))
        self.assertEqual([m["content"] for m in stream.call_args.args[1]], ["Uno", "Dos", "Tres"])

    def test_provider_error_reaches_the_client_and_keeps_partial_text(self):
        def failing(*args):
            yield {"type": "text", "text": "Parcial"}
            raise ProviderError("Sin conexión")

        with patch("assistant.views.stream_chat", side_effect=failing):
            received = events(self.post())
        self.assertEqual(received[1], {"type": "error", "message": "Sin conexión"})
        self.assertEqual(self.conversation.messages.last().content, "Parcial")

    def test_stopping_the_response_keeps_partial_text(self):
        def chunks(*args):
            yield {"type": "text", "text": "Parcial"}
            yield {"type": "text", "text": " y más"}

        with patch("assistant.views.stream_chat", side_effect=chunks):
            stream = ConversationViewSet().event_stream(self.conversation, self.local, [])
            next(stream)
            stream.close()
        self.assertEqual(self.conversation.messages.last().content, "Parcial")

    def test_ollama_down_is_a_provider_error(self):
        with patch("assistant.providers.ollama.Client") as client:
            client.return_value.chat.side_effect = httpx.ConnectError("sin red")
            with self.assertRaisesMessage(ProviderError, "perfil ollama"):
                list(stream_ollama("local:1b", []))

    def test_empty_message_is_rejected(self):
        self.assertEqual(self.post(message="").status_code, 400)

    def test_other_users_cannot_use_a_conversation(self):
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(f"/api/assistant/conversations/{self.conversation.pk}/").status_code, 404)
        self.assertEqual(self.post().status_code, 404)
        self.assertEqual(self.client.delete(f"/api/assistant/conversations/{self.conversation.pk}/").status_code, 404)
        self.assertEqual(self.client.get("/api/assistant/conversations/").data["count"], 0)

    def test_create_and_delete_conversation(self):
        created = self.client.post("/api/assistant/conversations/", {"model": self.local.pk}, format="json")
        self.assertEqual(created.status_code, 201)
        self.assertEqual(Conversation.objects.get(pk=created.data["id"]).user, self.user)
        self.assertEqual(self.client.delete(f"/api/assistant/conversations/{created.data['id']}/").status_code, 204)

    def test_chat_is_throttled(self):
        rates = {"assistant": "1/min", "login": "10/min"}
        with patch.object(ScopedRateThrottle, "THROTTLE_RATES", rates), patch("assistant.views.stream_chat", return_value=iter([])):
            events(self.post())
            self.assertEqual(self.post().status_code, 429)


class FakeStream:
    """El `with client.messages.stream(...)` de Anthropic: eventos de texto y el mensaje final."""

    def __init__(self, final):
        self.final = final

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def __iter__(self):
        return iter(SimpleNamespace(type="text", text=b.text) for b in self.final.content if b.type == "text")

    def get_final_message(self):
        return self.final


def chunk(content="", tool_calls=None, done=False):
    message = SimpleNamespace(content=content, tool_calls=tool_calls)
    return SimpleNamespace(message=message, done=done, prompt_eval_count=1, eval_count=1)


def tool_call(name, **arguments):
    return SimpleNamespace(function=SimpleNamespace(name=name, arguments=arguments))


@override_settings(ANTHROPIC_API_KEY="", CACHES=LOCMEM)
class ToolTests(APITestCase):
    def setUp(self):
        self.ana = get_user_model().objects.create_user("ana", password="clave-segura-1")
        self.luis = get_user_model().objects.create_user("luis", password="clave-segura-2")
        self.material = Material.objects.create(title="Redes neuronales", content="Una neurona suma sus entradas.")

    def test_notes_are_saved_for_the_user_with_the_api_validation(self):
        text, error = Toolbox(self.ana).run("crear_nota", {"material": self.material.pk, "texto": "Repasar", "titulo": None})
        self.assertFalse(error, text)
        note = Note.objects.get(user=self.ana)
        self.assertEqual((note.material, note.text, note.label), (self.material, "Repasar", ""))

        text, error = Toolbox(self.luis).run("editar_nota", {"id": note.pk, "texto": "Mío"})
        self.assertTrue(error)
        note.refresh_from_db()
        self.assertEqual(note.text, "Repasar")
        self.assertEqual(Toolbox(self.luis).run("listar_notas", {}), ("[]", False))

    def test_bad_calls_return_errors_that_help_the_model(self):
        box = Toolbox(self.ana)
        text, error = box.run("crear_nota", {"material": 999, "texto": "x"})
        self.assertTrue(error)
        self.assertIn(f"{self.material.pk}: Redes neuronales", text)
        self.assertIn("debe ser integer", box.run("crear_nota", {"material": "1", "texto": "x"})[0])
        self.assertIn("campo desconocido", box.run("mi_progreso", {"usuario": "ana"})[0])
        self.assertTrue(box.run("borrar_nota", {"id": 1})[1])
        self.assertIn("suma sus entradas", box.run("leer_material", {"id": self.material.pk})[0])

    def test_ollama_runs_the_tools_and_answers_with_the_result(self):
        rounds = [
            [chunk(tool_calls=[tool_call("crear_nota", material=self.material.pk, texto="Idea")], done=True)],
            [chunk("Guardada."), chunk(done=True)],
        ]
        with patch("assistant.providers.ollama.Client") as client:
            client.return_value.chat.side_effect = lambda **kw: iter(rounds.pop(0))
            events = list(stream_ollama("qwen2.5:7b", [{"role": "user", "content": "Apunta: Idea"}], Toolbox(self.ana)))
            second = client.return_value.chat.call_args.kwargs["messages"]
        self.assertIn({"type": "tool", "name": "crear_nota", "ok": True, "write": True, "detail": ""}, events)
        self.assertIn({"type": "text", "text": "Guardada."}, events)
        self.assertEqual(second[-1]["role"], "tool")
        self.assertEqual(second[-2]["tool_calls"][0]["function"]["name"], "crear_nota")
        self.assertTrue(Note.objects.filter(user=self.ana, text="Idea").exists())

    def test_claude_runs_the_tools_and_answers_with_the_result(self):
        use = SimpleNamespace(type="tool_use", id="t1", name="mi_progreso", input={})
        usage = SimpleNamespace(input_tokens=1, output_tokens=1)
        finals = [
            SimpleNamespace(content=[use], stop_reason="tool_use", usage=usage),
            SimpleNamespace(content=[SimpleNamespace(type="text", text="Vas al día.")], stop_reason="end_turn", usage=usage),
        ]
        sent = []

        def stream(**params):
            sent.append(list(params["messages"]))
            return FakeStream(finals.pop(0))

        with patch("assistant.providers.anthropic.Anthropic") as client:
            client.return_value.messages.stream.side_effect = stream
            events = list(stream_anthropic("claude-test", [{"role": "user", "content": "¿Cómo voy?"}], Toolbox(self.ana)))
        self.assertIn({"type": "tool", "name": "mi_progreso", "ok": True, "write": False, "detail": ""}, events)
        self.assertIn({"type": "text", "text": "Vas al día."}, events)
        result = sent[1][-1]["content"][0]
        self.assertEqual((result["type"], result["tool_use_id"], result["is_error"]), ("tool_result", "t1", False))
        self.assertIn("lecturas", result["content"])

    def test_model_without_tools_still_answers(self):
        import ollama

        calls = []

        def chat(**kw):
            calls.append(kw["tools"])
            if kw["tools"]:
                raise ollama.ResponseError("registry.ollama.ai/library/x does not support tools", 400)
            return iter([chunk("Hola"), chunk(done=True)])

        with patch("assistant.providers.ollama.Client") as client:
            client.return_value.chat.side_effect = chat
            events = list(stream_ollama("x", [{"role": "user", "content": "Hola"}], Toolbox(self.ana)))
        self.assertEqual(calls[1], None)
        self.assertIn({"type": "text", "text": "Hola"}, events)

    def test_the_steps_are_sent_and_saved_with_the_answer(self):
        local = LLMModel.objects.create(provider=LLMModel.Provider.OLLAMA, name="qwen2.5:7b")
        conversation = Conversation.objects.create(user=self.ana)
        tool = {"type": "tool", "name": "mi_progreso", "ok": True, "write": False, "detail": ""}
        self.client.force_login(self.ana)
        with patch("assistant.views.stream_chat", return_value=iter([tool, {"type": "text", "text": "Vas bien."}])):
            received = events(
                self.client.post(f"/api/assistant/conversations/{conversation.pk}/chat/", {"message": "¿Cómo voy?", "model": local.pk}, format="json")
            )
        self.assertEqual(received[0], tool)
        answer = conversation.messages.last()
        self.assertEqual(answer.steps, [{"name": "mi_progreso", "ok": True, "write": False, "detail": ""}])
        detail = self.client.get(f"/api/assistant/conversations/{conversation.pk}/").data
        self.assertEqual(detail["messages"][-1]["steps"][0]["name"], "mi_progreso")
