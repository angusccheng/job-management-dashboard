from datetime import datetime, timedelta
from unittest import TestCase

from django.utils import timezone

from jobs import services
from jobs.models import Job


class JobAssertions(TestCase):
    """Mixin with the core invariant of the denormalized design."""

    def assertCurrentStatusMatchesLatest(self, job: Job) -> None:
        """Job.current_status must equal the status_type of its latest JobStatus row."""
        job.refresh_from_db()
        latest = job.statuses.first()  # Meta.ordering: newest timestamp, then highest id
        self.assertIsNotNone(latest, f"job {job.pk} has no status history")
        assert latest is not None  # narrows the type for the line below
        self.assertEqual(job.current_status, latest.status_type, f"job {job.pk} out of sync")


def make_jobs(names: list[str], *, start: datetime | None = None) -> list[Job]:
    """Create jobs through the service layer, one second apart in created_at (oldest first)."""
    start = start or timezone.now() - timedelta(days=1)
    jobs = []
    for offset, name in enumerate(names):
        job = services.create_job(name)
        created_at = start + timedelta(seconds=offset)
        # .update() bypasses auto_now_add, which would otherwise ignore an explicit value.
        Job.objects.filter(pk=job.pk).update(created_at=created_at)
        job.created_at = created_at
        jobs.append(job)
    return jobs
