from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from jobs import services
from jobs.models import Job, JobStatus, StatusType


class JobModelTests(TestCase):
    def test_default_current_status_is_pending(self) -> None:
        job = Job.objects.create(name="Defaults")

        self.assertEqual(job.current_status, StatusType.PENDING)

    def test_status_history_is_newest_first_with_id_as_tie_breaker(self) -> None:
        job = Job.objects.create(name="History")
        now = timezone.now()
        older = JobStatus.objects.create(job=job, status_type="PENDING", timestamp=now - timedelta(hours=1))
        tie_first = JobStatus.objects.create(job=job, status_type="RUNNING", timestamp=now)
        tie_second = JobStatus.objects.create(job=job, status_type="COMPLETED", timestamp=now)

        self.assertEqual(list(job.statuses.all()), [tie_second, tie_first, older])
        self.assertEqual(job.statuses.first(), tie_second)

    def test_deleting_a_job_cascades_to_its_statuses_only(self) -> None:
        doomed = services.create_job("Doomed")
        services.set_job_status(doomed, StatusType.RUNNING)
        survivor = services.create_job("Survivor")

        doomed.delete()

        self.assertFalse(JobStatus.objects.filter(job_id=doomed.pk).exists())
        self.assertEqual(survivor.statuses.count(), 1)
