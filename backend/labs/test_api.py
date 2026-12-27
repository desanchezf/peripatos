from rest_framework.test import APITestCase

from peripatos.testing import hub_user

from .models import Lab, LabCompletion


class LabApiTests(APITestCase):
    def setUp(self):
        self.ana = hub_user("ana")
        self.luis = hub_user("luis")
        self.lab = Lab.objects.create(title="Lab de Docker", statement="1. Haz X", theory="Porque Y")
        self.client.force_authenticate(self.ana)

    def test_lab_exposes_statement_and_theory(self):
        data = self.client.get(f"/api/labs/labs/{self.lab.id}/").data
        self.assertEqual((data["statement"], data["theory"], data["done"]), ("1. Haz X", "Porque Y", False))

    def test_statement_downloads_as_markdown(self):
        response = self.client.get(f"/api/labs/labs/{self.lab.id}/statement/")
        self.assertEqual(response.status_code, 200)
        self.assertIn('attachment; filename="lab-de-docker.md"', response["Content-Disposition"])
        body = response.content.decode()
        self.assertTrue(body.startswith("# Lab de Docker"))
        self.assertIn("## Teoría\n\nPorque Y", body)
        self.assertIn("## Enunciado\n\n1. Haz X", body)

    def test_mark_done_is_per_user(self):
        self.assertEqual(self.client.post(f"/api/labs/labs/{self.lab.id}/done/").data, {"done": True})
        self.client.post(f"/api/labs/labs/{self.lab.id}/done/")
        self.assertEqual(LabCompletion.objects.count(), 1)
        self.assertTrue(self.client.get(f"/api/labs/labs/{self.lab.id}/").data["done"])

        self.client.force_authenticate(self.luis)
        self.assertFalse(self.client.get(f"/api/labs/labs/{self.lab.id}/").data["done"])

        self.client.force_authenticate(self.ana)
        self.assertEqual(self.client.delete(f"/api/labs/labs/{self.lab.id}/done/").data, {"done": False})
        self.assertFalse(LabCompletion.objects.exists())
