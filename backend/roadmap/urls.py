from django.urls import path
from rest_framework.routers import SimpleRouter

from .editing import TrainingEditViewSet
from .views import RoadmapDetailView, RoadmapListView

router = SimpleRouter()
router.register("manage/trainings", TrainingEditViewSet, basename="training-edit")
urlpatterns = [
    path("trainings/", RoadmapListView.as_view()),
    path("trainings/<int:pk>/", RoadmapDetailView.as_view()),
    *router.urls,
]
