from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from labs.models import Lab, Submission
from quizzes.models import Attempt, AttemptAnswer, Quiz
from roadmap.models import CareerPath, NodeProgress, Training
from theory.models import Material

from .test_utils import TemporaryPrivateStorage


class EditingTests(TemporaryPrivateStorage, APITestCase):
    def setUp(self):
        super().setUp()
        User = get_user_model()
        self.staff = User.objects.create_user("staff", is_staff=True)
        self.ana = User.objects.create_user("ana")
        self.client.force_authenticate(self.staff)

    def test_learners_cannot_edit(self):
        self.client.force_authenticate(self.ana)
        for url in [
            "/api/theory/manage/materials/", "/api/quizzes/manage/quizzes/", "/api/labs/manage/labs/",
            "/api/labs/manage/submissions/", "/api/roadmap/manage/trainings/", "/api/roadmap/manage/paths/",
            "/api/assistant/manage/models/", "/api/assistant/manage/providers/", "/api/dashboard/manage/notices/",
        ]:
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_upload_material_and_replace_its_file(self):
        pdf = SimpleUploadedFile("libro.pdf", b"%PDF-1.4", content_type="application/pdf")
        response = self.client.post("/api/theory/manage/materials/", {"title": "Libro", "kind": "reading", "file": pdf})
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["file_name"], "libro.pdf")
        material = Material.objects.get()
        self.assertEqual(material.format, "pdf")

        response = self.client.patch(f"/api/theory/manage/materials/{material.id}/", {"remove_file": True, "content": "# Hola"})
        self.assertEqual(response.status_code, 200, response.data)
        material.refresh_from_db()
        self.assertEqual(material.format, "text")

    def test_material_needs_some_content_and_a_valid_extension(self):
        response = self.client.post("/api/theory/manage/materials/", {"title": "Vacío"})
        self.assertEqual(response.status_code, 400)
        doc = SimpleUploadedFile("libro.docx", b"x")
        response = self.client.post("/api/theory/manage/materials/", {"title": "Word", "file": doc})
        self.assertEqual(response.status_code, 400)

    def quiz_payload(self, **extra):
        return {
            "title": "Docker", "topic_name": "Contenedores",
            "questions": [{"text": "¿Qué es una imagen?", "choices": [{"text": "Plantilla", "is_correct": True}, {"text": "Proceso"}]}],
            **extra,
        }

    def test_quiz_with_questions_keeps_attempt_history_on_edit(self):
        response = self.client.post("/api/quizzes/manage/quizzes/", self.quiz_payload(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        quiz = Quiz.objects.get()
        self.assertEqual(quiz.topic.name, "Contenedores")
        question = response.data["questions"][0]
        attempt = Attempt.objects.create(user=self.ana, quiz=quiz, score=1, total=1)
        AttemptAnswer.objects.create(attempt=attempt, question_id=question["id"], choice_id=question["choices"][0]["id"])

        question["text"] = "¿Qué es una imagen de Docker?"
        question["choices"].append({"text": "Volumen", "is_correct": False})
        payload = {**response.data, "questions": [question, {"text": "Nueva", "choices": [{"text": "a", "is_correct": True}, {"text": "b"}]}]}
        response = self.client.put(f"/api/quizzes/manage/quizzes/{quiz.id}/", payload, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual([len(q["choices"]) for q in response.data["questions"]], [3, 2])
        self.assertEqual(AttemptAnswer.objects.count(), 1)

    def test_question_needs_a_correct_choice(self):
        payload = self.quiz_payload(questions=[{"text": "?", "choices": [{"text": "a"}, {"text": "b"}]}])
        self.assertEqual(self.client.post("/api/quizzes/manage/quizzes/", payload, format="json").status_code, 400)

    def test_review_a_submission(self):
        response = self.client.post("/api/labs/manage/labs/", {"title": "Kubernetes", "statement": "Despliega"}, format="json")
        self.assertEqual(response.status_code, 201)
        lab = Lab.objects.get()
        submission = Submission.objects.create(user=self.ana, lab=lab, file=SimpleUploadedFile("s.zip", b"zip"))

        listed = self.client.get(f"/api/labs/manage/submissions/?lab={lab.id}").data
        self.assertEqual(listed[0]["username"], "ana")
        response = self.client.patch(f"/api/labs/manage/submissions/{submission.id}/", {"status": "reviewed", "feedback": "Bien"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertIsNotNone(response.data["reviewed_at"])
        self.assertEqual(self.client.get(f"/api/labs/manage/submissions/{submission.id}/file/").status_code, 200)

    def test_training_steps_link_exactly_one_item(self):
        material = Material.objects.create(title="Libro", content="x")
        lab = Lab.objects.create(title="Lab")
        payload = {"title": "Cloud", "steps": [{"material": material.id}, {"lab": lab.id}]}
        response = self.client.post("/api/roadmap/manage/trainings/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Training.objects.get().steps.count(), 2)

        bad = {"title": "Mal", "steps": [{"material": material.id, "lab": lab.id}]}
        self.assertEqual(self.client.post("/api/roadmap/manage/trainings/", bad, format="json").status_code, 400)

    def test_career_path_keeps_node_progress_and_drafts_are_staff_only(self):
        payload = {"title": "SRE", "published": False, "stages": [{"title": "Base", "nodes": [{"title": "Linux"}, {"title": "Redes", "kind": "optional"}]}]}
        response = self.client.post("/api/roadmap/manage/paths/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        path = CareerPath.objects.get()
        linux = response.data["stages"][0]["nodes"][0]
        NodeProgress.objects.create(user=self.ana, node_id=linux["id"], status="done")

        stage = {**response.data["stages"][0], "nodes": [linux]}
        response = self.client.patch(f"/api/roadmap/manage/paths/{path.id}/", {"stages": [stage]}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(NodeProgress.objects.count(), 1)

        self.assertEqual(len(self.client.get("/api/roadmap/paths/").data), 1)
        self.client.force_authenticate(self.ana)
        self.assertEqual(self.client.get("/api/roadmap/paths/").data, [])

    def test_models_and_provider_status(self):
        response = self.client.post("/api/assistant/manage/models/", {"provider": "ollama", "name": "qwen3:4b"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.data["available"])
        with mock.patch("assistant.editing.ollama.Client") as client:
            client.return_value.list.side_effect = ConnectionError("down")
            data = self.client.get("/api/assistant/manage/providers/").data
        self.assertEqual(data["ollama_models"], [])
        self.assertIn("Ollama", data["ollama_error"])

    def test_notices(self):
        response = self.client.post("/api/dashboard/manage/notices/", {"title": "Mantenimiento", "level": "warning"}, format="json")
        self.assertEqual(response.status_code, 201)
        self.client.force_authenticate(self.ana)
        titles = [n["title"] for n in self.client.get("/api/dashboard/").data["notices"]]
        self.assertIn("Mantenimiento", titles)
