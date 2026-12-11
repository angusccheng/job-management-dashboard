"""Bulk-seed jobs with realistic names, status histories and timestamps (for performance work).

    python manage.py seed_jobs --count 1000000

Writes go straight to the tables with bulk_create, bypassing jobs.services for speed. The
command keeps the same invariant the services do: each job's current_status equals the
status_type of its latest JobStatus row, and updated_at equals that row's timestamp.
"""

import random
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime, timedelta
from typing import Any

from django.core.management.base import BaseCommand, CommandError, CommandParser
from django.db import transaction
from django.utils import timezone

from jobs.models import Job, JobStatus, StatusType

JOB_KINDS = [
    "Fluid Dynamics Simulation",
    "Protein Folding",
    "Climate Model Ensemble",
    "Genome Alignment",
    "Monte Carlo Risk Analysis",
    "Molecular Dynamics",
    "Seismic Inversion",
    "Neural Network Training",
    "Finite Element Analysis",
    "Particle Physics Reconstruction",
    "Weather Forecast",
    "Image Segmentation Batch",
    "Nightly ETL",
    "Graph Partitioning",
    "Quantum Chemistry SCF",
]

PEN, RUN = StatusType.PENDING, StatusType.RUNNING
# (status path, weight). Each path starts with PENDING, like a job created through the API.
STATUS_PATHS: list[tuple[list[StatusType], int]] = [
    ([PEN], 15),
    ([PEN, RUN], 15),
    ([PEN, RUN, StatusType.COMPLETED], 50),
    ([PEN, RUN, StatusType.FAILED], 12),
    ([PEN, StatusType.CANCELLED], 4),
    ([PEN, RUN, StatusType.CANCELLED], 4),
]
MAX_AGE = timedelta(days=90)
MAX_RUN_TIME = timedelta(hours=12)
STATUS_INSERT_BATCH = 10_000  # rows per INSERT statement for the status history


@contextmanager
def explicit_job_timestamps() -> Iterator[None]:
    """Let bulk_create keep the created_at/updated_at values we set.

    auto_now_add/auto_now would otherwise overwrite every row's timestamps with "now".
    """
    created_at = Job._meta.get_field("created_at")
    updated_at = Job._meta.get_field("updated_at")
    saved = (created_at.auto_now_add, updated_at.auto_now)
    created_at.auto_now_add = False
    updated_at.auto_now = False
    try:
        yield
    finally:
        created_at.auto_now_add, updated_at.auto_now = saved


class Command(BaseCommand):
    help = "Bulk-create jobs with realistic random status histories."

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("--count", type=int, default=10_000, help="Jobs to create.")
        parser.add_argument("--batch-size", type=int, default=10_000, help="Jobs per batch.")
        parser.add_argument("--seed", type=int, default=None, help="Random seed (repeatable).")

    def handle(self, *args: Any, **options: Any) -> None:
        count: int = options["count"]
        batch_size: int = options["batch_size"]
        if count <= 0 or batch_size <= 0:
            raise CommandError("--count and --batch-size must be positive.")

        rng = random.Random(options["seed"])
        paths = [path for path, _ in STATUS_PATHS]
        weights = [weight for _, weight in STATUS_PATHS]
        now = timezone.now()

        created = 0
        with explicit_job_timestamps():
            while created < count:
                size = min(batch_size, count - created)
                self._seed_batch(size, rng, paths, weights, now)
                created += size
                self.stdout.write(f"Seeded {created}/{count} jobs")
        self.stdout.write(self.style.SUCCESS(f"Done: {count} jobs created."))

    def _seed_batch(
        self,
        size: int,
        rng: random.Random,
        paths: list[list[StatusType]],
        weights: list[int],
        now: datetime,
    ) -> None:
        jobs: list[Job] = []
        histories: list[list[tuple[StatusType, datetime]]] = []
        for _ in range(size):
            history = _random_history(rng, rng.choices(paths, weights)[0], now)
            final_status, final_time = history[-1]
            jobs.append(
                Job(
                    name=f"{rng.choice(JOB_KINDS)} #{rng.randint(1, 99_999):05d}",
                    created_at=history[0][1],
                    updated_at=final_time,
                    current_status=final_status,
                )
            )
            histories.append(history)

        with transaction.atomic():
            Job.objects.bulk_create(jobs)  # Postgres returns the new ids
            statuses = [
                JobStatus(job=job, status_type=status_type, timestamp=timestamp)
                for job, history in zip(jobs, histories, strict=True)
                for status_type, timestamp in history
            ]
            JobStatus.objects.bulk_create(statuses, batch_size=STATUS_INSERT_BATCH)


def _random_history(
    rng: random.Random, path: list[StatusType], now: datetime
) -> list[tuple[StatusType, datetime]]:
    """Timestamps for each status in `path`, strictly increasing and not in the future."""
    created_at = now - rng.random() * MAX_AGE
    window = min(MAX_RUN_TIME, now - created_at)
    offsets = sorted(rng.random() for _ in range(len(path) - 1))
    times = [created_at] + [created_at + offset * window for offset in offsets]
    # Guarantee strictly increasing timestamps (microsecond resolution), so the latest row
    # is unambiguous even without the id tie-breaker.
    for i in range(1, len(times)):
        if times[i] <= times[i - 1]:
            times[i] = times[i - 1] + timedelta(microseconds=1)
    return list(zip(path, times, strict=True))
