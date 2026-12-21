from pathlib import Path

from django.http import FileResponse
from django.utils import timezone
from rest_framework import mixins, serializers, viewsets
from rest_framework.decorators import action

from common.auth import profile_model
from peripatos.editing import StaffEditViewSet

from .models import Lab, Submission


class LabEditSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lab
        fields = ["id", "title", "statement", "theory", "due_date"]


class LabEditViewSet(StaffEditViewSet):
    queryset = Lab.objects.all()
    serializer_class = LabEditSerializer


class ReviewSerializer(serializers.ModelSerializer):
    username = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    file_name = serializers.SerializerMethodField()
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = [
            "id",
            "lab",
            "username",
            "file_name",
            "file_url",
            "comment",
            "status",
            "status_label",
            "feedback",
            "submitted_at",
            "reviewed_at",
        ]
        read_only_fields = ["lab", "comment", "submitted_at", "reviewed_at"]

    def get_username(self, obj):
        profile = profile_model().objects.filter(sub=obj.owner_sub).first()
        return str(profile) if profile else obj.owner_sub

    def get_file_name(self, obj):
        return Path(obj.file.name).name

    def get_file_url(self, obj):
        return f"/api/labs/manage/submissions/{obj.id}/file/"

    def update(self, instance, validated_data):
        reviewed = validated_data.get("status", instance.status) == Submission.Status.REVIEWED
        instance.reviewed_at = (instance.reviewed_at or timezone.now()) if reviewed else None
        return super().update(instance, validated_data)


class ReviewViewSet(mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Entregas de todos los usuarios para revisarlas. Filtrable con ?lab=<id>."""

    permission_classes = StaffEditViewSet.permission_classes
    pagination_class = None
    serializer_class = ReviewSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        queryset = Submission.objects.all()
        lab = self.request.query_params.get("lab")
        return queryset.filter(lab_id=lab) if lab and lab.isdigit() else queryset

    @action(detail=True)
    def file(self, request, pk=None):
        submission = self.get_object()
        return FileResponse(submission.file.open("rb"), as_attachment=True, filename=Path(submission.file.name).name)
