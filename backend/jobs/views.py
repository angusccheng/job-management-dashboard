import logging
from typing import Any

from django.db import DatabaseError, connection
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response

from . import services
from .filters import JobFilter, id_in_search
from .models import Job
from .pagination import JobKeysetPagination
from .serializers import (
    JobCreateSerializer,
    JobSerializer,
    JobStatusSerializer,
    JobUpdateSerializer,
)

logger = logging.getLogger(__name__)


@api_view(["GET"])
@permission_classes([AllowAny])
def health(request: Request) -> Response:
    """Liveness + DB check used by the Docker healthcheck. 503 if Postgres is unreachable."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError as exc:
        logger.warning("Health check: database unavailable: %s", exc)
        return Response({"status": "unavailable"}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
    return Response({"status": "ok"})


class JobViewSet(viewsets.ModelViewSet):
    """List, create, retrieve, partially update and delete jobs.

    Input is validated by dedicated serializers; all writes go through `jobs.services`.
    Ordering is handled by the pagination class, because the cursor depends on it.
    """

    queryset = Job.objects.all()
    serializer_class = JobSerializer
    filter_backends = [DjangoFilterBackend]
    filterset_class = JobFilter
    pagination_class = JobKeysetPagination
    # No PUT: the contract only allows partial updates.
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def list(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """The paginated list. With `search`, the response also has `id_match`.

        A search that looks like an id ("59", "#59", "ID 59") finds that job too, GitHub-style:
        it is the `id_match` on the first page, and never also one of the name matches in
        `results`. Otherwise `id_match` is null. One query per page, after the id lookup.
        """
        queryset = self.filter_queryset(self.get_queryset())  # checks the filters; no query yet
        job_id = id_in_search(request.query_params.get("search", ""))
        id_match = self._id_match(request, job_id)
        if job_id is not None:
            queryset = queryset.exclude(pk=job_id)
        page = self.paginate_queryset(queryset)
        response = self.get_paginated_response(self.get_serializer(page, many=True).data)
        if "search" in request.query_params:
            response.data["id_match"] = id_match
        return response

    def _id_match(self, request: Request, job_id: int | None) -> dict[str, Any] | None:
        # Later pages continue the name matches; the id match came with the first.
        if job_id is None or request.query_params.get("cursor"):
            return None
        # The list's other filters (a status, say) still apply, but not the name search.
        params = request.query_params.copy()
        params.pop("search")
        job = JobFilter(params, queryset=Job.objects.filter(pk=job_id)).qs.first()
        return JobSerializer(job).data if job is not None else None

    def create(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        payload = JobCreateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        job = services.create_job(payload.validated_data["name"])
        return Response(JobSerializer(job).data, status=status.HTTP_201_CREATED)

    def partial_update(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        job = self.get_object()
        payload = JobUpdateSerializer(data=request.data)
        payload.is_valid(raise_exception=True)
        try:
            job = services.update_job(job, **payload.validated_data)
        except Job.DoesNotExist:
            # Deleted between get_object() and the locked re-read in the service.
            raise NotFound() from None
        return Response(JobSerializer(job).data)

    def perform_destroy(self, instance: Job) -> None:
        try:
            services.delete_job(instance)
        except Job.DoesNotExist:
            # Deleted by another request since get_object().
            raise NotFound() from None

    @action(detail=True, methods=["get"])
    def statuses(self, request: Request, *args: Any, **kwargs: Any) -> Response:
        """The job's status history, newest first (JobStatus's default ordering)."""
        history = self.get_object().statuses.all()
        return Response(JobStatusSerializer(history, many=True).data)
