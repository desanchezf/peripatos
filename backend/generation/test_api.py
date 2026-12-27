import json
from unittest import mock

from rest_framework.test import APITestCase

from common import llm
from common.llm.adapters import FakeAdapter
from labs.models import Lab
from peripatos.testing import hub_user
from quizzes.models import Quiz
from roadmap.models import Training
from theory.models import Material
from theory.text import Chapter

from .models import GenerationJob
from .services import run

QUIZ = {
    "title": "Docker básico",
    "description": "Repaso",
    "questions": [
        {
            "text": "¿Qué es una imagen?",
            "explanation": "Una plantilla",
            "choices": [{"text": "Una plantilla", "is_correct": True}, {"text": "Un proceso", "is_correct": False}],
        },
        {
            "text": "Sin correcta",
            "explanation": "",
            "choices": [{"text": "a", "is_correct": False}, {"text": "b", "is_correct": False}],
        },
    ],
}
LAB = {
    "title": "Lab de Docker",
    "theory": "Un contenedor es…",
    "requirements": ["Docker"],
    "exercises": [{"title": "Arranca nginx", "statement": "Lanza `nginx`.", "check": "Abre localhost:8080."}],
}


class GenerationTests(APITestCase):
    def setUp(self):
        self.staff = hub_user("staff", staff=True)
        self.client.force_authenticate(self.staff)
        self.fake = FakeAdapter()
        llm.set_llm(self.fake)
        self.addCleanup(llm.set_llm, None)
        self.material = Material.objects.create(title="Docker en la práctica", content="Las imágenes son plantillas.")

    def job(self, kind, **params):
        return GenerationJob.objects.create(kind=kind, params=params, created_by_sub=self.staff.sub)

    def test_only_staff_can_generate(self):
        self.client.force_authenticate(hub_user("ana"))
        self.assertEqual(self.client.post("/api/generation/jobs/", {"kind": "quiz"}, format="json").status_code, 403)

    def test_needs_a_material_or_an_area(self):
        response = self.client.post("/api/generation/jobs/", {"kind": "quiz", "params": {"count": 5}}, format="json")
        self.assertEqual(response.status_code, 400)
        too_many = {"kind": "lab", "params": {"area": "Redes", "count": 20}}
        self.assertEqual(self.client.post("/api/generation/jobs/", too_many, format="json").status_code, 400)

    def test_create_queues_the_job_in_the_worker(self):
        payload = {"kind": "quiz", "params": {"material": self.material.id, "count": 5, "difficulty": "basic"}}
        with mock.patch("generation.views.run_job.delay") as delay, self.captureOnCommitCallbacks(execute=True):
            response = self.client.post("/api/generation/jobs/", payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        delay.assert_called_once_with(response.data["id"])
        job = GenerationJob.objects.get()
        self.assertEqual((job.params["material"], job.params["count"], job.status), (self.material.id, 5, "pending"))
        self.assertEqual(self.client.get(f"/api/generation/jobs/{job.id}/").data["status_label"], "En cola")

    def test_quiz_is_generated_from_the_material(self):
        self.fake.replies.append(json.dumps(QUIZ))
        job = self.job("quiz", material=self.material.id, count=5, choices=2, topic="Contenedores")
        run(job.id)
        job.refresh_from_db()
        self.assertEqual(job.status, "done", job.error)
        quiz = Quiz.objects.get(pk=job.result_id)
        self.assertEqual((quiz.title, quiz.topic.name), ("Docker básico", "Contenedores"))
        self.assertEqual(
            [q.text for q in quiz.questions.all()], ["¿Qué es una imagen?"]
        )  # la que no tiene correcta, fuera
        prompt = self.fake.calls[0]["messages"][1]["content"]
        self.assertIn("Las imágenes son plantillas.", prompt)
        self.assertIn("5 preguntas", prompt)

    def test_lab_statement_has_exercises_and_how_to_check_them(self):
        self.fake.replies.append(json.dumps(LAB))
        job = self.job("lab", area="Docker", count=3, environment="Linux")
        run(job.id)
        lab = Lab.objects.get(pk=GenerationJob.objects.get().result_id)
        self.assertIn("- Docker", lab.statement)
        self.assertIn("### Ejercicio 1. Arranca nginx", lab.statement)
        self.assertIn("**Cómo comprobarlo:** Abre localhost:8080.", lab.statement)
        self.assertEqual(lab.theory, "Un contenedor es…")

    def test_training_uses_only_existing_content_with_the_material_first(self):
        quiz = Quiz.objects.create(title="Test de Docker")
        lab = Lab.objects.create(title="Lab")
        steps = [{"type": "quiz", "id": quiz.id}, {"type": "lab", "id": 999}, {"type": "lab", "id": lab.id}]
        self.fake.replies.append(json.dumps({"title": "Docker", "description": "Ruta", "steps": steps}))
        job = self.job("training", area="Docker", material=self.material.id, count=5, target_date="2027-03-01")
        run(job.id)
        training = Training.objects.get(pk=GenerationJob.objects.get().result_id)
        links = [(s.material_id, s.quiz_id, s.lab_id) for s in training.steps.all()]
        self.assertEqual(links, [(self.material.id, None, None), (None, quiz.id, None), (None, None, lab.id)])
        self.assertEqual(str(training.target_date), "2027-03-01")

    def test_chapter_text_is_the_source(self):
        chapters = [Chapter(1, "Intro", 1, 1), Chapter(2, "Redes", 2, 3)]
        pages = ["intro", "redes 1", "redes 2", "otro"]
        self.fake.replies.append(json.dumps(LAB))
        with (
            mock.patch("theory.text.chapters", return_value=chapters),
            mock.patch("theory.text.pages", return_value=pages),
        ):
            run(self.job("lab", material=self.material.id, chapter=2).id)
            prompt = self.fake.calls[0]["messages"][1]["content"]
            self.assertIn("redes 1\n\nredes 2", prompt)
            self.assertNotIn("otro", prompt)
            self.assertIn("capítulo 2: Redes", prompt)

            job = self.job("lab", material=self.material.id, chapter=7)
            run(job.id)
        job.refresh_from_db()
        self.assertEqual(job.status, "failed")
        self.assertIn("no tiene el capítulo 7", job.error)

    def test_model_down_marks_the_job_as_failed(self):
        job = self.job("quiz", area="Redes")
        run(job.id)
        job.refresh_from_db()
        self.assertEqual(job.status, "failed")
        self.assertTrue(job.error)
        self.assertIsNotNone(job.finished_at)

    def test_jobs_of_others_are_hidden(self):
        job = self.job("quiz", area="Redes")
        self.client.force_authenticate(hub_user("otro", staff=True))
        self.assertEqual(self.client.get(f"/api/generation/jobs/{job.id}/").status_code, 404)

    def test_chapters_of_a_text_material(self):
        self.assertEqual(self.client.get(f"/api/generation/materials/{self.material.id}/chapters/").data, [])
