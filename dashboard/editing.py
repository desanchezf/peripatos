from rest_framework import serializers

from peripatos.editing import StaffEditViewSet

from .models import Notice


class NoticeEditSerializer(serializers.ModelSerializer):
    level_label = serializers.CharField(source="get_level_display", read_only=True)

    class Meta:
        model = Notice
        fields = ["id", "title", "body", "level", "level_label", "active", "created_at"]
        read_only_fields = ["created_at"]


class NoticeEditViewSet(StaffEditViewSet):
    queryset = Notice.objects.all()
    serializer_class = NoticeEditSerializer
