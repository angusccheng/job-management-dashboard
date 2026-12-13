"""Shared by explain.py and http_bench.py. Importing it sets Django up."""

import os
from urllib.parse import urlencode

import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
django.setup()

from jobs.models import Job  # noqa: E402
from jobs.pagination import ORDERINGS, Cursor, _encode_cursor, _order_by  # noqa: E402

JOBS_URL = "/api/jobs/"


def list_url(**params: str) -> str:
    return f"{JOBS_URL}?{urlencode(params)}" if params else JOBS_URL


def deep_url(position: int, *, ordering: str = "-created_at", status: str | None = None) -> str:
    """The list URL whose page starts right after the row at `position`.

    The cursor is built by the app's own code from the real row, so it is exactly the one a
    client would hold after scrolling that far.
    """
    order = ORDERINGS[ordering]
    jobs = Job.objects.order_by(*_order_by(order.field, order.descending))
    params = {"ordering": ordering}
    if status:
        jobs = jobs.filter(current_status=status)
        params["status"] = status
    value, pk = jobs.values_list(order.field, "pk")[position - 1]
    params["cursor"] = _encode_cursor(Cursor(ordering, value, pk, reverse=False))
    return list_url(**params)


def statuses_url() -> str:
    """The history of a job that failed, so one with several entries."""
    job_id = Job.objects.filter(current_status="FAILED").values_list("pk", flat=True)[0]
    return f"{JOBS_URL}{job_id}/statuses/"
