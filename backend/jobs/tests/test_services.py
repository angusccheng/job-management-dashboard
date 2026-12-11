import random
from datetime import timedelta
from unittest import mock

from django.db import DatabaseError, connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from jobs import services
from jobs.models import Job, JobStatus, StatusType

from .helpers import JobAssertions


class CreateJobTests(JobAssertions, TestCase):
    def test_creates_job_with_one_pending_status(self) -> None:
        job = services.create_job("Fluid Dynamics Simulation")

        self.assertEqual(job.current_status, StatusType.PENDING)
        self.assertEqual(
            list(job.statuses.values_list("status_type", flat=True)), [StatusType.PENDING]
        )
        self.assertCurrentStatusMatchesLatest(job)

    def test_rolls_back_the_job_if_the_status_row_fails(self) -> None:
        with mock.patch.object(JobStatus.objects, "create", side_effect=DatabaseError("boom")):
            with self.assertRaises(DatabaseError):
                services.create_job("Orphan?")

        self.assertFalse(Job.objects.exists())


class SetJobStatusTests(JobAssertions, TestCase):
    def setUp(self) -> None:
        self.job = services.create_job("Protein Folding")

    def test_adds_a_status_row_and_updates_current_status(self) -> None:
        past = timezone.now() - timedelta(hours=1)
        Job.objects.filter(pk=self.job.pk).update(updated_at=past)

        updated = services.set_job_status(self.job, StatusType.RUNNING)

        self.assertEqual(updated.current_status, StatusType.RUNNING)
        self.assertEqual(self.job.statuses.count(), 2)
        self.assertGreater(updated.updated_at, past)
        self.job.refresh_from_db()
        self.assertGreater(self.job.updated_at, past)  # persisted, not just on the instance
        self.assertCurrentStatusMatchesLatest(self.job)

    def test_same_status_still_records_a_new_entry(self) -> None:
        services.set_job_status(self.job, StatusType.PENDING)

        self.assertEqual(self.job.statuses.count(), 2)
        self.assertCurrentStatusMatchesLatest(self.job)

    def test_rolls_back_if_the_status_row_fails(self) -> None:
        with mock.patch.object(JobStatus.objects, "create", side_effect=DatabaseError("boom")):
            with self.assertRaises(DatabaseError):
                services.set_job_status(self.job, StatusType.FAILED)

        self.job.refresh_from_db()
        self.assertEqual(self.job.current_status, StatusType.PENDING)
        self.assertEqual(self.job.statuses.count(), 1)

    def test_locks_the_job_row(self) -> None:
        with CaptureQueriesContext(connection) as ctx:
            services.set_job_status(self.job, StatusType.RUNNING)

        self.assertTrue(
            any("FOR UPDATE" in query["sql"] for query in ctx.captured_queries),
            "set_job_status must SELECT ... FOR UPDATE the job row",
        )

    def test_current_status_always_equals_latest_status(self) -> None:
        rng = random.Random(1234)
        for _ in range(20):
            services.set_job_status(self.job, rng.choice(StatusType.values))
            self.assertCurrentStatusMatchesLatest(self.job)
        self.assertEqual(self.job.statuses.count(), 21)

    def test_latest_status_uses_id_when_timestamps_tie(self) -> None:
        services.set_job_status(self.job, StatusType.RUNNING)
        services.set_job_status(self.job, StatusType.COMPLETED)
        # Force identical timestamps on every row: only the id can decide which is latest.
        self.job.statuses.update(timestamp=timezone.now())

        self.assertEqual(self.job.statuses.first().status_type, StatusType.COMPLETED)
        self.assertCurrentStatusMatchesLatest(self.job)


class UpdateJobTests(JobAssertions, TestCase):
    def test_rename_only_adds_no_status_row(self) -> None:
        job = services.create_job("Old name")

        updated = services.update_job(job, name="New name")

        self.assertEqual(updated.name, "New name")
        self.assertEqual(job.statuses.count(), 1)

    def test_rename_and_status_together(self) -> None:
        job = services.create_job("Old name")

        updated = services.update_job(job, name="New name", status_type=StatusType.RUNNING)

        self.assertEqual((updated.name, updated.current_status), ("New name", StatusType.RUNNING))
        self.assertEqual(job.statuses.count(), 2)
        self.assertCurrentStatusMatchesLatest(job)
