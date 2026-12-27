from rest_framework import serializers

from peripatos.editing import StaffEditViewSet

from .models import Lab


class LabEditSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lab
        fields = ["id", "title", "statement", "theory"]


class LabEditViewSet(StaffEditViewSet):
    queryset = Lab.objects.all()
    serializer_class = LabEditSerializer
