from django.db import transaction
from rest_framework import serializers

from labs.models import Lab
from peripatos.editing import NestedId, StaffEditViewSet, assign, sync_children
from quizzes.models import Quiz
from theory.models import Material

from .models import Training, TrainingStep

LINKS = {"material": Material, "quiz": Quiz, "lab": Lab}


def link_field(model):
    return serializers.PrimaryKeyRelatedField(
        queryset=model.objects.all(), allow_null=True, required=False, default=None
    )


class StepEdit(serializers.Serializer):
    id = NestedId()
    material = link_field(Material)
    quiz = link_field(Quiz)
    lab = link_field(Lab)

    def validate(self, data):
        if sum(data.get(name) is not None for name in LINKS) != 1:
            raise serializers.ValidationError(
                "Cada paso enlaza exactamente una lectura, un cuestionario o un laboratorio."
            )
        return data


class TrainingEditSerializer(serializers.ModelSerializer):
    steps = StepEdit(many=True, required=False, default=list)

    class Meta:
        model = Training
        fields = ["id", "title", "description", "target_date", "order", "steps"]

    def to_representation(self, training):
        data = super().to_representation(training)
        data["steps"] = [
            {"id": s.id, "material": s.material_id, "quiz": s.quiz_id, "lab": s.lab_id} for s in training.steps.all()
        ]
        return data

    @transaction.atomic
    def save(self, **kwargs):
        data = self.validated_data
        training = assign(self.instance or Training(), data, ["title", "description", "target_date", "order"])
        training.save()

        def save_step(step, item, index):
            step = step or TrainingStep(training=training)
            assign(step, item, LINKS)
            step.order = index
            step.save()
            return step

        sync_children(training.steps, data.get("steps", []), save_step)
        self.instance = training
        return training


class TrainingEditViewSet(StaffEditViewSet):
    queryset = Training.objects.prefetch_related("steps")
    serializer_class = TrainingEditSerializer
