import re
from collections import defaultdict
from datetime import datetime, timedelta
from io import StringIO

from django.core.management import CommandError, call_command
from django.test import TestCase
from django.utils import timezone

from jobs.management.commands.seed_jobs import JOB_TYPES
from jobs.models import Job, JobStatus

from .helpers import JobAssertions

# What each status can lead to in a seeded history. COMPLETED and CANCELLED are always last.
ALLOWED_NEXT = {
    "PENDING": {"RUNNING", "CANCELLED"},
    "RUNNING": {"COMPLETED", "FAILED", "CANCELLED"},
    "FAILED": {"RUNNING"},  # a retry
}


def seeded_histories() -> dict[int, list[tuple[str, datetime]]]:
    """Every job's (status, timestamp) history, oldest first, in one query."""
    histories: dict[int, list[tuple[str, datetime]]] = defaultdict(list)
    rows = JobStatus.objects.order_by("job_id", "timestamp", "id").values_list(
        "job_id", "status_type", "timestamp"
    )
    for job_id, status_type, timestamp in rows:
        histories[job_id].append((status_type, timestamp))
    return histories


def is_retried(history: list[tuple[str, datetime]]) -> bool:
    statuses = [status for status, _ in history]
    return any(pair == ("FAILED", "RUNNING") for pair in zip(statuses, statuses[1:]))


class SeedJobsCommandTests(JobAssertions, TestCase):
    def test_seeds_consistent_jobs_with_realistic_timestamps(self) -> None:
        out = StringIO()

        call_command("seed_jobs", count=200, batch_size=64, seed=7, stdout=out)

        self.assertEqual(Job.objects.count(), 200)
        self.assertIn("Seeded 200/200 jobs", out.getvalue())
        for job in Job.objects.all():
            self.assertCurrentStatusMatchesLatest(job)
            statuses = list(job.statuses.all())
            self.assertEqual(statuses[-1].status_type, "PENDING")  # oldest entry
            self.assertEqual(statuses[-1].timestamp, job.created_at)
            self.assertEqual(statuses[0].timestamp, job.updated_at)
        # auto_now_add did not overwrite the generated values with "now"
        self.assertGreater(Job.objects.values("created_at").distinct().count(), 190)
        self.assertGreaterEqual(Job.objects.values("current_status").distinct().count(), 4)
        self.assertGreater(JobStatus.objects.count(), 200)

    def test_retries_some_jobs_after_a_failure(self) -> None:
        call_command("seed_jobs", count=1000, seed=7, stdout=StringIO())

        jobs = Job.objects.in_bulk()
        histories = seeded_histories()
        retried = {job_id: h for job_id, h in histories.items() if is_retried(h)}

        self.assertGreaterEqual(len(retried), 50, "at least 5% of jobs")
        self.assertLessEqual(len(retried), 100, "at most 10% of jobs")
        for job_id, history in retried.items():
            statuses = [status for status, _ in history]
            self.assertEqual(statuses[:3], ["PENDING", "RUNNING", "FAILED"])
            # The invariant, for the longer histories too
            job = jobs[job_id]
            self.assertEqual(job.current_status, statuses[-1])
            self.assertEqual(job.created_at, history[0][1])
            self.assertEqual(job.updated_at, history[-1][1])
        # Retried jobs end in every way a retry can: still running, completed or cancelled,
        # and some fail a second time before completing.
        self.assertEqual(
            {history[-1][0] for history in retried.values()}, {"RUNNING", "COMPLETED", "CANCELLED"}
        )
        self.assertTrue(any(len(history) == 7 for history in retried.values()))
        for history in histories.values():
            statuses = [status for status, _ in history]
            for status, following in zip(statuses, statuses[1:]):
                self.assertIn(following, ALLOWED_NEXT.get(status, set()), statuses)

    def test_each_status_lasts_minutes_to_hours(self) -> None:
        call_command("seed_jobs", count=500, seed=3, stdout=StringIO())

        now = timezone.now()
        steps: list[timedelta] = []
        for history in seeded_histories().values():
            times = [timestamp for _, timestamp in history]
            self.assertLessEqual(times[-1], now)
            steps += [later - earlier for earlier, later in zip(times, times[1:])]

        self.assertGreaterEqual(min(steps), timedelta(minutes=1))
        self.assertLessEqual(max(steps), timedelta(hours=10))
        # Both ends of the range occur: a few minutes in the queue, many hours running
        self.assertLess(min(steps), timedelta(minutes=5))
        self.assertGreater(max(steps), timedelta(hours=5))

    def test_names_are_a_job_type_and_a_parameter_and_repeat(self) -> None:
        call_command("seed_jobs", count=200, seed=7, stdout=StringIO())

        names = list(Job.objects.values_list("name", flat=True))
        for name in names:
            job_type, _, parameter = name.partition(" · ")
            self.assertIn(parameter, JOB_TYPES.get(job_type, []), name)
            self.assertIsNone(re.search(r"#\d{5}$", name), name)  # no random serial numbers
        # Duplicate names occur, as they do for real jobs: search and sorting must cope.
        self.assertLess(len(set(names)), len(names) - 20)
        self.assertGreaterEqual(len({name.partition(" · ")[0] for name in names}), 12)

    def test_restores_auto_timestamps_afterwards(self) -> None:
        call_command("seed_jobs", count=1, stdout=StringIO())

        self.assertTrue(Job._meta.get_field("created_at").auto_now_add)
        self.assertTrue(Job._meta.get_field("updated_at").auto_now)

    def test_rejects_non_positive_count(self) -> None:
        with self.assertRaises(CommandError):
            call_command("seed_jobs", count=0, stdout=StringIO())
