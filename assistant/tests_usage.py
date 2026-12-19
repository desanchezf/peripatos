"""Registro de uso del asistente (LLMRequest), prompts editables y su admin."""

import json
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from . import crypto
from .models import Conversation, LLMModel, LLMRequest, Prompt
from .prompt_texts import get, sync_default_prompts
from .providers import SYSTEM_PROMPT, system_prompt

LOCMEM = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
STATIC = {"default": {"BACKEND": "django.core.files.storage.FileSystemStorage"}, "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"}}


def drain(response):
    return [json.loads(c[6:]) for c in b"".join(response.streaming_content).decode().split("\n\n") if c]


@override_settings(ANTHROPIC_API_KEY="", CACHES=LOCMEM, ASSISTANT_LOG_SECRET_KEY="clave-de-prueba")
class UsageTests(APITestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user("ana", password="clave-segura-1")
        LLMModel.objects.all().delete()
        self.local = LLMModel.objects.create(provider=LLMModel.Provider.OLLAMA, name="local:1b")
        self.conversation = Conversation.objects.create(user=self.user)
        self.client.force_login(self.user)

    def chat(self, chunks=None, side_effect=None):
        url = f"/api/assistant/conversations/{self.conversation.pk}/chat/"
        kw = {"side_effect": side_effect} if side_effect else {"return_value": iter(chunks or [])}
        with patch("assistant.views.stream_chat", **kw):
            return drain(self.client.post(url, {"message": "Hola", "model": self.local.pk}, format="json"))

    def test_each_message_is_recorded_with_metrics_and_encrypted_conversation(self):
        self.chat([{"type": "text", "text": "Buenas"}, {"type": "usage", "input_tokens": 7, "output_tokens": 2}])
        r = LLMRequest.objects.get()
        self.assertEqual((r.user, r.provider, r.model, r.status), (self.user, "ollama", "local:1b", "completed"))
        self.assertEqual((r.prompt_tokens, r.completion_tokens, r.source), (7, 2, "asistente"))
        self.assertNotIn(b"Hola", bytes(r.request_enc))
        self.assertEqual(crypto.decrypt(r.request_enc)["messages"], [{"role": "user", "content": "Hola"}])
        self.assertEqual(crypto.decrypt(r.response_enc)["text"], "Buenas")

    def test_provider_errors_are_recorded_as_failed(self):
        from .providers import ProviderError

        def failing(*args):
            raise ProviderError("Ollama no responde")
            yield

        self.chat(side_effect=failing)
        r = LLMRequest.objects.get()
        self.assertEqual((r.status, r.error), ("failed", "Ollama no responde"))

    def test_usage_endpoint_only_counts_the_users_requests(self):
        self.chat([{"type": "text", "text": "x"}, {"type": "usage", "input_tokens": 5, "output_tokens": 1}])
        other = get_user_model().objects.create_user("luis", password="clave-segura-2")
        LLMRequest.objects.create(user=other, provider="ollama", model="m", status="completed", completion_tokens=99)
        body = self.client.get("/api/assistant/usage/").json()
        self.assertEqual(body["totals"]["requests"], 1)
        self.assertEqual(body["totals"]["completion_tokens"], 1)
        self.assertEqual(body["by_source"], [{"source": "asistente", "requests": 1}])

    def test_edited_prompts_replace_the_code_ones(self):
        sync_default_prompts()
        self.assertEqual(get("sistema"), SYSTEM_PROMPT)
        Prompt.objects.filter(key="sistema").update(text="Eres un tutor muy breve.", customized=True)
        self.assertTrue(system_prompt(None).startswith("Eres un tutor muy breve."))
        sync_default_prompts()  # no pisa lo personalizado
        self.assertEqual(get("sistema"), "Eres un tutor muy breve.")

    @override_settings(STORAGES=STATIC)
    def test_admin_shows_the_decrypted_conversation(self):
        self.chat([{"type": "text", "text": "Respuesta secreta"}])
        admin = get_user_model().objects.create_superuser("root", password="clave-segura-3")
        self.client.force_login(admin)
        r = LLMRequest.objects.get()
        self.assertEqual(self.client.get("/admin/assistant/llmrequest/").status_code, 200)
        page = self.client.get(f"/admin/assistant/llmrequest/{r.pk}/change/")
        self.assertContains(page, "Respuesta secreta")
        self.assertEqual(self.client.get("/admin/assistant/prompt/").status_code, 200)
