from django.urls import path
from rest_framework.routers import SimpleRouter

from .editing import CareerPathEditViewSet, TrainingEditViewSet
from .paths import CareerPathViewSet, NodeProgressView
from .views import RoadmapDetailView, RoadmapListView

router = SimpleRouter()
router.register("paths", CareerPathViewSet, basename="career-path")

router.register("manage/trainings", TrainingEditViewSet, basename="training-edit")
router.register("manage/paths", CareerPathEditViewSet, basename="path-edit")
urlpatterns = [
    path("trainings/", RoadmapListView.as_view()),
    path("trainings/<int:pk>/", RoadmapDetailView.as_view()),
    path("nodes/<int:pk>/progress/", NodeProgressView.as_view()),
    *router.urls,
]
