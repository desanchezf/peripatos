from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import mixins, serializers, viewsets
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from theory import text
from theory.models import Material

from .models import GenerationJob
from .tasks import run_job

DIFFICULTIES = ["basic", "medium", "advanced"]
LIMITS = {GenerationJob.Kind.QUIZ: 30, GenerationJob.Kind.LAB: 12, GenerationJob.Kind.TRAINING: 20}


class ParamsSerializer(serializers.Serializer):
    material = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all(), allow_null=True, required=False)
    chapter = serializers.IntegerField(min_value=1, allow_null=True, required=False)
    area = serializers.CharField(max_length=200, allow_blank=True, required=False, default="")
    count = serializers.IntegerField(min_value=1, max_value=30, required=False)
    choices = serializers.IntegerField(min_value=2, max_value=6, required=False, default=4)
    difficulty = serializers.ChoiceField(DIFFICULTIES, required=False, default="medium")
    topic = serializers.CharField(max_length=120, allow_blank=True, required=False, default="")
    environment = serializers.CharField(max_length=200, allow_blank=True, required=False, default="")
    target_date = serializers.DateField(allow_null=True, required=False)
    instructions = serializers.CharField(max_length=2000, allow_blank=True, required=False, default="")

    def to_representation(self, instance):
        return instance  # se guarda ya normalizado (ids y fechas en texto)


class JobSerializer(serializers.ModelSerializer):
    params = ParamsSerializer()
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = GenerationJob
        fields = ["id", "kind", "params", "status", "status_label", "error", "result_id", "created_at", "finished_at"]
        read_only_fields = ["status", "error", "result_id", "created_at", "finished_at"]

    def validate(self, data):
        params, kind = data["params"], data["kind"]
        if not params.get("material") and not params.get("area", "").strip():
            raise serializers.ValidationError({"params": "Elige un material o escribe un área."})
        if params.get("chapter") and not params.get("material"):
            raise serializers.ValidationError({"params": "El capítulo es de un material: elige el material."})
        if params.get("count", 0) > LIMITS[kind]:
            raise serializers.ValidationError({"params": f"Como mucho {LIMITS[kind]}."})
        material = params.get("material")
        data["params"] = {
            **params,
            "material": material.id if material else None,
            "target_date": params["target_date"].isoformat() if params.get("target_date") else None,
        }
        return data


class GenerationJobViewSet(
    mixins.CreateModelMixin, mixins.RetrieveModelMixin, mixins.ListModelMixin, viewsets.GenericViewSet
):
    """POST encola la generación; GET /<id>/ para seguirla hasta que esté hecha (`result_id`)."""

    permission_classes = [IsAdminUser]
    serializer_class = JobSerializer
    pagination_class = None

    def get_queryset(self):
        return GenerationJob.objects.filter(created_by_sub=self.request.user.sub)[:50]

    def get_object(self):
        return get_object_or_404(GenerationJob, pk=self.kwargs["pk"], created_by_sub=self.request.user.sub)

    def perform_create(self, serializer):
        job = serializer.save(created_by_sub=self.request.user.sub)
        transaction.on_commit(lambda: run_job.delay(job.id))


class MaterialChaptersView(APIView):
    """Capítulos de un material, para elegir de cuál generar."""

    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        material = get_object_or_404(Material, pk=pk)
        chapters = text.chapters(material) if material.format in ("pdf", "epub") else []
        return Response(
            [
                {"index": i, "number": c.number, "title": c.title, "pages": f"{c.first_page}-{c.last_page}"}
                for i, c in enumerate(chapters, 1)
            ]
        )
