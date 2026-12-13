"""Write operations for jobs.

All writes to Job and JobStatus go through this module, so that `Job.current_status` (a
denormalized cache) always equals the `status_type` of the job's latest JobStatus row.
"""

from django.db import transaction

from .models import Job, JobStatus, StatusType


def create_job(name: str) -> Job:
    """Create a job together with its initial PENDING status entry."""
    with transaction.atomic():
        job = Job.objects.create(name=name, current_status=StatusType.PENDING)
        JobStatus.objects.create(job=job, status_type=StatusType.PENDING)
    return job


def set_job_status(job: Job, status_type: str) -> Job:
    """Record a new status entry and update the cached `current_status`.

    A new JobStatus row is created even if `status_type` equals the current status: every
    update is part of the history.
    """
    with transaction.atomic():
        # Lock the job row *before* creating the status row. Concurrent updates of the same
        # job therefore run one after another, and each new row's timestamp is taken after
        # the previous update committed, so the latest (timestamp, id) is also the last write.
        locked = Job.objects.select_for_update().get(pk=job.pk)
        JobStatus.objects.create(job=locked, status_type=status_type)
        locked.current_status = status_type
        # updated_at must be listed: auto_now only applies to fields being saved.
        locked.save(update_fields=["current_status", "updated_at"])
    return locked


def update_job(job: Job, *, name: str | None = None, status_type: str | None = None) -> Job:
    """Apply a partial update (rename and/or status change) atomically."""
    with transaction.atomic():
        locked = Job.objects.select_for_update().get(pk=job.pk)
        if name is not None:
            locked.name = name
            locked.save(update_fields=["name", "updated_at"])
        if status_type is not None:
            locked = set_job_status(locked, status_type)
    return locked


def delete_job(job: Job) -> None:
    """Delete a job and its whole status history.

    The job row is locked first, like a status change does. A status change in progress
    therefore commits before the history is deleted, and its new row is deleted too. Without
    the lock that row would be missed, and the foreign key check would fail at commit.
    """
    with transaction.atomic():
        Job.objects.select_for_update().get(pk=job.pk).delete()
