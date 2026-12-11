from io import StringIO

from django.core.management import CommandError, call_command
from django.test import TestCase

from jobs.models import Job, JobStatus

from .helpers import JobAssertions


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

    def test_restores_auto_timestamps_afterwards(self) -> None:
        call_command("seed_jobs", count=1, stdout=StringIO())

        self.assertTrue(Job._meta.get_field("created_at").auto_now_add)
        self.assertTrue(Job._meta.get_field("updated_at").auto_now)

    def test_rejects_non_positive_count(self) -> None:
        with self.assertRaises(CommandError):
            call_command("seed_jobs", count=0, stdout=StringIO())
