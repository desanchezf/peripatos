from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .editing import LLMModelEditViewSet, ProviderStatusView
from .views import ConversationViewSet, LLMModelListView, UsageView

router = DefaultRouter()
router.register("manage/models", LLMModelEditViewSet, basename="llm-model-edit")
router.register("conversations", ConversationViewSet, basename="conversation")

urlpatterns = [
    path("models/", LLMModelListView.as_view(), name="llm-models"),
    path("usage/", UsageView.as_view(), name="llm-usage"),
    path("manage/providers/", ProviderStatusView.as_view(), name="llm-providers"),
    path("", include(router.urls)),
]
