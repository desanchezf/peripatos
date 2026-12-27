from pathlib import Path

from rest_framework import serializers
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from peripatos.editing import StaffEditViewSet

from .covers import delete_covers
from .models import Material

MAX_MATERIAL_SIZE = 100 * 1024 * 1024


class MaterialEditSerializer(serializers.ModelSerializer):
    file_name = serializers.SerializerMethodField()
    remove_file = serializers.BooleanField(write_only=True, required=False, default=False)

    class Meta:
        model = Material
        fields = ["id", "title", "kind", "content", "file", "file_name", "remove_file", "source_url"]
        extra_kwargs = {"file": {"write_only": True, "required": False, "allow_null": True}}

    def get_file_name(self, obj):
        return Path(obj.file.name).name if obj.file else None

    def validate_file(self, file):
        if file and file.size > MAX_MATERIAL_SIZE:
            raise serializers.ValidationError("El fichero no puede superar los 100 MB.")
        return file

    def validate(self, data):
        has_file = data.get("file") or (self.instance and self.instance.file and not data.get("remove_file"))
        content = data.get("content", self.instance.content if self.instance else "")
        source = data.get("source_url", self.instance.source_url if self.instance else "")
        if not (has_file or content.strip() or source):
            raise serializers.ValidationError(
                {"detail": "Sube un PDF o EPUB, escribe el contenido o indica un enlace."}
            )
        return data

    def save(self, **kwargs):
        remove = self.validated_data.pop("remove_file", False)
        if self.instance and (remove or self.validated_data.get("file")) and self.instance.file:
            self.instance.file.delete(save=False)
        return super().save(**kwargs)


class MaterialEditViewSet(StaffEditViewSet):
    queryset = Material.objects.all()
    serializer_class = MaterialEditSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def perform_destroy(self, instance):
        delete_covers(instance)
        if instance.file:
            instance.file.delete(save=False)
        instance.delete()
