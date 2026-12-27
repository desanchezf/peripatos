from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.test import APITestCase

from peripatos.testing import hub_user
from quizzes.models import Attempt, Quiz
from theory.models import Material, ReadingProgress

from .models import Training, TrainingStep


class RoadmapApiTests(APITestCase):
    def setUp(self):
        self.ana = hub_user("ana")
        self.luis = hub_user("luis")
        self.client.force_authenticate(self.ana)
        self.material = Material.objects.create(title="Libro")
        self.quiz = Quiz.objects.create(title="Test")
        self.training = Training.objects.create(title="Backend")
        TrainingStep.objects.create(training=self.training, order=1, material=self.material)
        TrainingStep.objects.create(training=self.training, order=2, quiz=self.quiz)
        self.other = Training.objects.create(title="Frontend")

    def test_each_training_has_its_own_ordered_steps(self):
        data = self.client.get(f"/api/roadmap/trainings/{self.training.id}/").data
        self.assertEqual([step["title"] for step in data["steps"]], ["Libro", "Test"])
        self.assertEqual(self.client.get(f"/api/roadmap/trainings/{self.other.id}/").data["steps"], [])

    def test_progress_is_computed_per_user(self):
        ReadingProgress.objects.create(owner_sub=self.ana.sub, material=self.material, finished_at=timezone.now())
        data = self.client.get(f"/api/roadmap/trainings/{self.training.id}/").data
        self.assertEqual((data["done_steps"], data["percent"], data["completed"]), (1, 50, False))

        Attempt.objects.create(owner_sub=self.ana.sub, quiz=self.quiz, score=0, total=1)
        self.assertTrue(self.client.get(f"/api/roadmap/trainings/{self.training.id}/").data["completed"])

        self.client.force_authenticate(self.luis)
        self.assertEqual(self.client.get(f"/api/roadmap/trainings/{self.training.id}/").data["done_steps"], 0)

    def test_unknown_training_is_404(self):
        self.assertEqual(self.client.get("/api/roadmap/trainings/999999/").status_code, 404)

    def test_step_must_link_exactly_one_item(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            TrainingStep.objects.create(training=self.training)
        with self.assertRaises(IntegrityError), transaction.atomic():
            TrainingStep.objects.create(training=self.training, material=self.material, quiz=self.quiz)
