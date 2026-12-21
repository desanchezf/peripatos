from django.db import transaction
from rest_framework import serializers

from labs.models import Lab
from peripatos.editing import NestedId, StaffEditViewSet, assign, sync_children
from quizzes.models import Quiz
from theory.models import Material

from .models import CareerPath, PathNode, PathStage, Training, TrainingStep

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


NODE_FIELDS = ["title", "description", "kind", "material", "quiz", "lab", "training", "resource_url"]


class NodeEdit(serializers.Serializer):
    id = NestedId()
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(allow_blank=True, required=False, default="")
    kind = serializers.ChoiceField(PathNode.Kind.choices, default=PathNode.Kind.CORE)
    material = link_field(Material)
    quiz = link_field(Quiz)
    lab = link_field(Lab)
    training = link_field(Training)
    resource_url = serializers.URLField(allow_blank=True, required=False, default="")


class StageEdit(serializers.Serializer):
    id = NestedId()
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(allow_blank=True, required=False, default="")
    nodes = NodeEdit(many=True, required=False, default=list)


class CareerPathEditSerializer(serializers.ModelSerializer):
    stages = StageEdit(many=True, required=False, default=list)

    class Meta:
        model = CareerPath
        fields = ["id", "title", "summary", "description", "published", "order", "stages"]

    def to_representation(self, path):
        data = super().to_representation(path)
        data["stages"] = [
            {
                "id": stage.id,
                "title": stage.title,
                "description": stage.description,
                "nodes": [
                    {
                        "id": n.id,
                        "title": n.title,
                        "description": n.description,
                        "kind": n.kind,
                        "material": n.material_id,
                        "quiz": n.quiz_id,
                        "lab": n.lab_id,
                        "training": n.training_id,
                        "resource_url": n.resource_url,
                    }
                    for n in stage.nodes.all()
                ],
            }
            for stage in path.stages.all()
        ]
        return data

    @transaction.atomic
    def save(self, **kwargs):
        data = self.validated_data
        path = assign(self.instance or CareerPath(), data, ["title", "summary", "description", "published", "order"])
        path.save()

        def save_stage(stage, item, index):
            stage = assign(stage or PathStage(path=path), item, ["title", "description"])
            stage.order = index
            stage.save()

            def save_node(node, node_item, node_index):
                node = assign(node or PathNode(stage=stage), node_item, NODE_FIELDS)
                node.order = node_index
                node.save()
                return node

            sync_children(stage.nodes, item.get("nodes", []), save_node)
            return stage

        sync_children(path.stages, data.get("stages", []), save_stage)
        self.instance = path
        return path


class CareerPathEditViewSet(StaffEditViewSet):
    queryset = CareerPath.objects.prefetch_related("stages__nodes")
    serializer_class = CareerPathEditSerializer
