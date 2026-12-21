from rest_framework.routers import SimpleRouter

from .editing import LabEditViewSet, ReviewViewSet
from .views import LabViewSet, SubmissionViewSet

router = SimpleRouter()
router.register("labs", LabViewSet, basename="lab")
router.register("submissions", SubmissionViewSet, basename="submission")

router.register("manage/labs", LabEditViewSet, basename="lab-edit")
router.register("manage/submissions", ReviewViewSet, basename="submission-review")
urlpatterns = router.urls
