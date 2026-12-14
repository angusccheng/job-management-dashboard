"""Bulk-seed jobs with realistic names, status histories and timestamps.

    python manage.py seed_jobs --count 1000000   # performance work (perf/README.md)
    make seed COUNT=200                           # something to explore in the running app

About 7% of the jobs fail and are retried, so their pages show a longer timeline.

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

# Names are a job type and a parameter: "Protein folding · lysozyme 300K". There are 262 of them,
# so names repeat, as they do for real jobs (search and sorting must cope with that).
JOB_TYPES: dict[str, list[str]] = {
    "Protein folding": [
        f"{protein} {kelvin}K"
        for protein in ("lysozyme", "ubiquitin", "villin", "BPTI", "insulin", "myoglobin")
        for kelvin in (280, 300, 310, 330)
    ],
    "CFD wing sweep": [f"α={angle}°" for angle in range(-4, 16, 2)],
    "Monte Carlo VaR": ["10k paths", "50k paths", "100k paths", "1M paths"],
    "Climate ensemble": [f"member {member}" for member in range(1, 33)],
    "Genome alignment": [f"chr{chromosome}" for chromosome in [*range(1, 23), "X", "Y"]],
    "Molecular dynamics": [
        f"{system} {ns} ns"
        for system in ("water box", "lipid bilayer", "KcsA channel")
        for ns in (10, 50, 100)
    ],
    "Seismic inversion": [f"line {line}" for line in range(1, 21)],
    "Model training": [f"ResNet-50 lr={lr}" for lr in ("1e-3", "3e-4", "1e-4")]
    + [f"BERT-base seed {seed}" for seed in range(1, 6)],
    "FEA bracket": [f"{kn} kN load" for kn in (5, 10, 20, 50, 100)],
    "Detector reconstruction": [f"run {run}" for run in range(1, 41)],
    "Weather forecast": [
        f"{region} {hour:02d}Z"
        for region in ("Europe", "N. America", "Pacific")
        for hour in (0, 6, 12, 18)
    ],
    "Image segmentation": [f"batch {batch}" for batch in range(1, 31)],
    "Nightly ETL": [f"run #{run}" for run in range(1, 31)],
    "Graph partitioning": [f"{parts} parts" for parts in (8, 16, 32, 64, 128)],
    "Quantum chemistry SCF": [
        f"{molecule} / {basis}"
        for molecule in ("benzene", "water", "caffeine")
        for basis in ("STO-3G", "6-31G*", "cc-pVDZ")
    ],
}
_TYPE_NAMES = list(JOB_TYPES)

PEN, RUN, FAIL = StatusType.PENDING, StatusType.RUNNING, StatusType.FAILED
DONE, CANCEL = StatusType.COMPLETED, StatusType.CANCELLED
# (status path, weight). Each path starts with PENDING, like a job created through the API.
STATUS_PATHS: list[tuple[list[StatusType], int]] = [
    ([PEN], 15),
    ([PEN, RUN], 15),
    ([PEN, RUN, DONE], 50),
    ([PEN, RUN, FAIL], 12),
    ([PEN, CANCEL], 4),
    ([PEN, RUN, CANCEL], 4),
    # Retried after a failure: 8 in 108, about 7% of jobs
    ([PEN, RUN, FAIL, RUN], 2),
    ([PEN, RUN, FAIL, RUN, DONE], 4),
    ([PEN, RUN, FAIL, RUN, CANCEL], 1),
    ([PEN, RUN, FAIL, RUN, FAIL, RUN, DONE], 1),
]
# How long a job stays in a status before the next one, drawn log-uniformly between these, so
# minutes are as likely as hours. Only these statuses are ever followed by another.
STEP_DURATIONS: dict[StatusType, tuple[timedelta, timedelta]] = {
    PEN: (timedelta(minutes=1), timedelta(hours=2)),  # waiting to start
    RUN: (timedelta(minutes=5), timedelta(hours=10)),  # the run itself
    FAIL: (timedelta(minutes=2), timedelta(hours=3)),  # until someone retries it
}
MAX_AGE = timedelta(days=90)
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
                    name=_random_name(rng),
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


def _random_name(rng: random.Random) -> str:
    job_type = rng.choice(_TYPE_NAMES)
    return f"{job_type} · {rng.choice(JOB_TYPES[job_type])}"


def _random_history(
    rng: random.Random, path: list[StatusType], now: datetime
) -> list[tuple[StatusType, datetime]]:
    """Timestamps for each status in `path`: created up to MAX_AGE ago, then each status
    lasting a STEP_DURATIONS time. Strictly increasing, so the latest row is unambiguous even
    without the id tie-breaker, and never in the future."""
    steps = [_step_duration(rng, status) for status in path[:-1]]
    # A job created too recently for its whole history starts earlier instead.
    created_at = min(now - rng.random() * MAX_AGE, now - sum(steps, timedelta()))
    times = [created_at]
    for step in steps:
        times.append(times[-1] + step)
    return list(zip(path, times, strict=True))


def _step_duration(rng: random.Random, status: StatusType) -> timedelta:
    shortest, longest = STEP_DURATIONS[status]
    return shortest * (longest / shortest) ** rng.random()
