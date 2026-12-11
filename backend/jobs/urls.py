from django.urls import path
from rest_framework.routers import SimpleRouter

from . import views

# SimpleRouter rather than DefaultRouter: no browsable API root view is needed.
router = SimpleRouter()
router.register("jobs", views.JobViewSet, basename="job")

urlpatterns = [
    path("health/", views.health, name="health"),
    *router.urls,
]
