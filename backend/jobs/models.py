from django.db import models
from django.utils import timezone


class StatusType(models.TextChoices):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class Job(models.Model):
    """A computational job.

    `current_status` is a denormalized cache of the latest JobStatus row, so that listing,
    filtering and sorting stay plain index scans at scale. JobStatus remains the source of
    truth; only `jobs.services` writes either of them, inside one transaction.
    """

    # The default collation of postgres:*-alpine compares bytes, which puts "Zebra" before
    # "apple". This one, the language-neutral ICU collation, sorts the way people expect.
    name = models.CharField(max_length=255, db_collation="und-x-icu")
    # No single-column db_index here: the composite indexes below lead with these columns.
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    current_status = models.CharField(
        max_length=16, choices=StatusType.choices, default=StatusType.PENDING
    )

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            # Default list: newest first. Also scanned backwards for ordering=created_at.
            models.Index(fields=["-created_at", "-id"], name="job_created_id_idx"),
            # List filtered by status, newest first.
            models.Index(
                fields=["current_status", "-created_at", "-id"], name="job_status_created_id_idx"
            ),
            # ordering=name / -name with id as the keyset tie-breaker.
            models.Index(fields=["name", "id"], name="job_name_id_idx"),
        ]

    def __str__(self) -> str:
        return f"Job {self.pk}: {self.name} ({self.current_status})"


class JobStatus(models.Model):
    """One entry in a job's status history. Newest first; `id` breaks timestamp ties."""

    # db_index=False: the composite index below leads with job_id, so the FK's own index
    # would be redundant. The foreign-key constraint itself is kept.
    job = models.ForeignKey(Job, on_delete=models.CASCADE, related_name="statuses", db_index=False)
    status_type = models.CharField(max_length=16, choices=StatusType.choices)
    timestamp = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-timestamp", "-id"]
        indexes = [
            models.Index(fields=["job", "-timestamp", "-id"], name="jobstatus_job_ts_id_idx"),
        ]
        verbose_name_plural = "job statuses"

    def __str__(self) -> str:
        return f"JobStatus {self.pk}: job {self.job_id} -> {self.status_type} at {self.timestamp}"
