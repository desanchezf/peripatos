from rest_framework.routers import SimpleRouter

from .editing import LabEditViewSet
from .views import LabViewSet

router = SimpleRouter()
router.register("labs", LabViewSet, basename="lab")

router.register("manage/labs", LabEditViewSet, basename="lab-edit")
urlpatterns = router.urls
