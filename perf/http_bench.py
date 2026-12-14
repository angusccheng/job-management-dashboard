"""Response times of the job API through nginx, one request at a time. See README.md.

    python -m perf.http_bench

Runs inside the Compose network, so it measures nginx, gunicorn, Django and Postgres, but not
Docker's port forwarding or a browser. It creates, updates and deletes jobs: only run it against
the throwaway jobdash-perf stack.
"""

import json
import math
import random
import time
from collections.abc import Callable
from http.client import HTTPConnection
from statistics import median
from typing import Any

from .common import JOBS_URL, deep_url, list_url, statuses_url  # first: it sets Django up

from jobs.models import Job

HOST = "frontend"  # nginx
WARM_UP = 5
SAMPLES = 50
SLOW_SAMPLES = 20

connection = HTTPConnection(HOST, timeout=60)


def send(method: str, url: str, body: dict[str, str] | None, expected: int) -> tuple[float, Any]:
    """Returns the time until the whole response has arrived, in ms, and the parsed body."""
    payload = None if body is None else json.dumps(body)
    headers = {"Content-Type": "application/json"} if body else {}
    start = time.perf_counter()
    connection.request(method, url, payload, headers)
    response = connection.getresponse()
    content = response.read()
    elapsed_ms = (time.perf_counter() - start) * 1000
    assert response.status == expected, f"{method} {url}: {response.status} {content[:200]!r}"
    return elapsed_ms, json.loads(content) if content else None


def report(label: str, times: list[float]) -> None:
    ordered = sorted(times)
    p95 = ordered[math.ceil(0.95 * len(ordered)) - 1]  # nearest rank
    print(
        f"{label:<46}{len(times):>5}{median(times):>10.1f}{p95:>10.1f}{ordered[-1]:>10.1f}",
        flush=True,
    )


def measure(label: str, request: Callable[[], float], samples: int = SAMPLES) -> None:
    for _ in range(WARM_UP):
        request()
    report(label, [request() for _ in range(samples)])


def same_page(url: str) -> Callable[[], float]:
    return lambda: send("GET", url, None, 200)[0]


def following_pages(url: str) -> Callable[[], float]:
    """Each request loads the next page, as scrolling does, so no page is measured twice."""
    next_url = url

    def request() -> float:
        nonlocal next_url
        elapsed_ms, page = send("GET", next_url, None, 200)
        next_url = page["next"]
        return elapsed_ms

    return request


def reads() -> None:
    measure("default, first page", same_page(list_url()))
    measure("default, from row 500,000", following_pages(deep_url(500_000)))
    measure("status=FAILED, first page", same_page(list_url(status="FAILED")))
    measure("status=FAILED, from row 60,000", following_pages(deep_url(60_000, status="FAILED")))
    measure("ordering=name, first page", same_page(list_url(ordering="name")))
    measure("ordering=name, from row 500,000", following_pages(deep_url(500_000, ordering="name")))
    measure("ordering=-name, first page", same_page(list_url(ordering="-name")))
    measure(
        "ordering=-name, from row 500,000", following_pages(deep_url(500_000, ordering="-name"))
    )
    measure("FAILED + ordering=name, first page",
            same_page(list_url(status="FAILED", ordering="name")))  # fmt: skip
    measure("FAILED + ordering=name, from row 60,000",
            following_pages(deep_url(60_000, status="FAILED", ordering="name")))  # fmt: skip
    measure("search=protein (about 1 job in 15)", same_page(list_url(search="protein")))
    measure("search=#12345 (an id, no name match)",
            same_page(list_url(search="#12345")), SLOW_SAMPLES)  # fmt: skip
    measure("search=zzz (no match)", same_page(list_url(search="zzz")), SLOW_SAMPLES)
    measure("one job's status history", same_page(statuses_url()))


def writes() -> None:
    highest_id = Job.objects.order_by("-pk").values_list("pk", flat=True)[0]
    candidates = random.Random(42).sample(range(1, highest_id + 1), 1000)
    existing = list(Job.objects.filter(pk__in=candidates).values_list("pk", flat=True))
    random.Random(42).shuffle(existing)
    job_ids = iter(existing)  # a different job for every request

    def update() -> float:
        return send("PATCH", f"{JOBS_URL}{next(job_ids)}/", {"status_type": "RUNNING"}, 200)[0]

    def delete() -> float:
        return send("DELETE", f"{JOBS_URL}{next(job_ids)}/", None, 204)[0]

    measure("create", lambda: send("POST", JOBS_URL, {"name": "Perf benchmark"}, 201)[0])
    measure("change status", update)
    measure("delete", delete)


if __name__ == "__main__":
    print(f"{'request':<46}{'n':>5}{'median ms':>10}{'p95 ms':>10}{'max ms':>10}")
    reads()
    writes()
