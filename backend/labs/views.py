from django.db.models import Prefetch
from django.http import HttpResponse
from django.utils.text import slugify
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import Lab, LabCompletion
from .serializers import LabSerializer


class LabViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = LabSerializer
    pagination_class = None

    def get_queryset(self):
        mine = LabCompletion.objects.filter(owner_sub=self.request.user.sub)
        return Lab.objects.prefetch_related(Prefetch("completions", queryset=mine, to_attr="user_completions"))

    @action(detail=True)
    def statement(self, request, pk=None):
        """El enunciado en Markdown, como descarga."""
        lab = self.get_object()
        response = HttpResponse(lab.as_markdown(), content_type="text/markdown; charset=utf-8")
        name = slugify(lab.title) or f"laboratorio-{lab.id}"
        response["Content-Disposition"] = f'attachment; filename="{name}.md"'
        return response

    @action(detail=True, methods=["post", "delete"])
    def done(self, request, pk=None):
        """POST lo marca como hecho; DELETE lo desmarca."""
        lab = self.get_object()
        if request.method == "POST":
            LabCompletion.objects.get_or_create(owner_sub=request.user.sub, lab=lab)
        else:
            LabCompletion.objects.filter(owner_sub=request.user.sub, lab=lab).delete()
        return Response({"done": request.method == "POST"})
