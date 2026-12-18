from django.urls import path

from rest_framework.routers import SimpleRouter

from .editing import NoticeEditViewSet
from .views import DashboardView, DismissNoticeView

router = SimpleRouter()
router.register("manage/notices", NoticeEditViewSet, basename="notice-edit")

urlpatterns = [
    path("", DashboardView.as_view()),
    path("notices/<int:pk>/dismiss/", DismissNoticeView.as_view()),
    *router.urls,
]
