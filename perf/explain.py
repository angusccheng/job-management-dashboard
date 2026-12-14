"""EXPLAIN (ANALYZE, BUFFERS) for the SQL the job list API really runs. See README.md.

Each URL goes through the whole view, the SQL it runs is captured, and that SQL is explained.
Nothing is written by hand, so the measured queries cannot drift from the app's.

    python -m perf.explain                 # summary table
    python -m perf.explain --plans         # also print every query plan
    python -m perf.explain --rare-status   # status filter + name ordering, with a rare status

Times are for cached data: capturing the SQL has already run each query once.
"""

import argparse
import json
from collections.abc import Callable, Iterator
from statistics import median
from typing import Any

from .common import deep_url, list_url, statuses_url  # first: it sets Django up

from django.db import connection, transaction
from django.db.models import F, OuterRef, Subquery
from django.test import Client
from django.test.utils import CaptureQueriesContext

from jobs.models import Job, JobStatus

RUNS = 5
PAGE = 51  # what the API fetches: a page of 50, plus one row to see if there is more


def capture_sql(run: Callable[[], object], expected: int = 1) -> str:
    """The SQL of the last of the `expected` queries."""
    with CaptureQueriesContext(connection) as queries:
        run()
    assert len(queries) == expected, f"expected {expected} queries, got {len(queries)}"
    return queries[-1]["sql"]


def api_sql(url: str, expected: int = 1) -> str:
    def get() -> None:
        # DEBUG is off, so the host must be in ALLOWED_HOSTS ("testserver" is not).
        response = Client(HTTP_HOST="localhost").get(url)
        assert response.status_code == 200, response.content

    return capture_sql(get, expected)


def explain(sql: str) -> dict[str, Any]:
    with connection.cursor() as cursor:
        cursor.execute(f"EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) {sql}")
        result = cursor.fetchone()[0]
    return (json.loads(result) if isinstance(result, str) else result)[0]


def nodes(plan: dict[str, Any]) -> Iterator[dict[str, Any]]:
    yield plan
    for child in plan.get("Plans", []):
        yield from nodes(child)


def rows_read(node: dict[str, Any]) -> float:
    """Rows a scan looked at, including those it threw away. Per-loop averages, so multiply."""
    discarded = node.get("Rows Removed by Filter", 0) + node.get("Rows Removed by Index Recheck", 0)
    return (node["Actual Rows"] + discarded) * node["Actual Loops"]


def report(label: str, sql: str, *, plans: bool) -> None:
    results = [explain(sql) for _ in range(RUNS)]
    times = [result["Execution Time"] for result in results]
    plan = results[-1]["Plan"]
    scans = [node for node in nodes(plan) if "Scan" in node["Node Type"]]
    read = sum(rows_read(node) for node in scans if node["Node Type"] != "Bitmap Index Scan")
    access = {node.get("Index Name") or node["Node Type"] for node in scans}
    if any("Sort" in node["Node Type"] for node in nodes(plan)):
        access.add("SORT")
    buffers = plan["Shared Hit Blocks"] + plan["Shared Read Blocks"]
    print(
        f"{label:<46}{median(times):>10.2f}{max(times):>10.2f}{read:>12,.0f}{buffers:>10,}"
        f"  {', '.join(sorted(access))}",
        flush=True,
    )
    if plans:
        with connection.cursor() as cursor:
            cursor.execute(f"EXPLAIN (ANALYZE, BUFFERS) {sql}")
            lines = [row[0] for row in cursor.fetchall()]
        print(f"\n    {sql}\n")
        print("\n".join(f"    {line}" for line in lines), end="\n\n")


def print_header() -> None:
    print(f"{'query':<46}{'median ms':>10}{'max ms':>10}{'rows read':>12}{'buffers':>10}  access")


def latest_status_sql(status: str) -> str:
    """The alternative to the denormalized current_status: look up each job's latest JobStatus."""
    latest = JobStatus.objects.filter(job=OuterRef("pk")).values("status_type")[:1]
    jobs = Job.objects.annotate(latest=Subquery(latest)).filter(latest=status)
    return capture_sql(lambda: list(jobs[:PAGE]))


def explain_api(plans: bool) -> None:
    newest_first = Job.objects.all()
    cases = [
        ("default, first page", api_sql(list_url())),
        ("default, row 500,000", api_sql(deep_url(500_000))),
        ("status=FAILED, first page", api_sql(list_url(status="FAILED"))),
        ("status=FAILED, row 60,000", api_sql(deep_url(60_000, status="FAILED"))),
        ("ordering=name, first page", api_sql(list_url(ordering="name"))),
        ("ordering=name, row 500,000", api_sql(deep_url(500_000, ordering="name"))),
        ("ordering=-name, first page", api_sql(list_url(ordering="-name"))),
        ("ordering=-name, row 500,000", api_sql(deep_url(500_000, ordering="-name"))),
        ("FAILED + ordering=name, first page", api_sql(list_url(status="FAILED", ordering="name"))),
        ("FAILED + ordering=name, row 60,000",
         api_sql(deep_url(60_000, status="FAILED", ordering="name"))),
        ("search=protein (about 1 job in 15)", api_sql(list_url(search="protein"))),
        # An id search: the id lookup, then this scan (no name contains "#12345")
        ("search=#12345 (an id, no name match)", api_sql(list_url(search="#12345"), expected=2)),
        ("search=zzz (no match)", api_sql(list_url(search="zzz"))),
        # Two queries: the job (for the 404), then its history, which is the one explained here.
        ("one job's status history", api_sql(statuses_url(), expected=2)),
    ]  # fmt: skip
    contrast = [
        ("OFFSET 500,000", capture_sql(lambda: list(newest_first[500_000 : 500_000 + PAGE]))),
        ("COUNT(*)", capture_sql(Job.objects.count)),
        ("latest-status subquery = FAILED", latest_status_sql("FAILED")),
        ("latest-status subquery, no match", latest_status_sql("NONE")),
        ("current_status, no match",
         capture_sql(lambda: list(newest_first.filter(current_status="NONE")[:PAGE]))),
    ]  # fmt: skip

    print_header()
    for label, sql in cases:
        report(label, sql, plans=plans)
    print("\nFor contrast (the app does not run these):")
    for label, sql in contrast:
        report(label, sql, plans=plans)


def explain_rare_status(plans: bool) -> None:
    """status + ordering=name when the status is rarer than any seeded one (all are 8% or more).

    Most CANCELLED jobs become COMPLETED inside a transaction that is rolled back.
    """
    print_header()
    for keep_one_in in (10, 100, 1000):
        with transaction.atomic():
            cancelled = Job.objects.filter(current_status="CANCELLED")
            cancelled.alias(rest=F("id") % keep_one_in).exclude(rest=0).update(
                current_status="COMPLETED"
            )
            with connection.cursor() as cursor:
                cursor.execute("ANALYZE jobs_job")
            label = f"{cancelled.count():,} CANCELLED + ordering=name"
            report(label, api_sql(list_url(status="CANCELLED", ordering="name")), plans=plans)
            transaction.set_rollback(True)
    with connection.cursor() as cursor:
        cursor.execute("VACUUM ANALYZE jobs_job")  # clean up the rolled-back row versions


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--plans", action="store_true")
    parser.add_argument("--rare-status", action="store_true")
    args = parser.parse_args()
    if args.rare_status:
        explain_rare_status(args.plans)
    else:
        explain_api(args.plans)
