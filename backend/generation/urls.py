from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import GenerationJobViewSet, MaterialChaptersView

router = SimpleRouter()
router.register("jobs", GenerationJobViewSet, basename="generation-job")
urlpatterns = [path("materials/<int:pk>/chapters/", MaterialChaptersView.as_view()), *router.urls]
