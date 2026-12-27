from rest_framework import serializers

from .models import Lab


class LabSerializer(serializers.ModelSerializer):
    done = serializers.SerializerMethodField()

    class Meta:
        model = Lab
        fields = ["id", "title", "statement", "theory", "done", "updated_at"]

    def get_done(self, obj) -> bool:
        return bool(obj.user_completions)
