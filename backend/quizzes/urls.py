from rest_framework.routers import SimpleRouter

from .editing import QuizEditViewSet
from .views import QuizViewSet

router = SimpleRouter()
router.register("quizzes", QuizViewSet, basename="quiz")

router.register("manage/quizzes", QuizEditViewSet, basename="quiz-edit")
urlpatterns = router.urls
