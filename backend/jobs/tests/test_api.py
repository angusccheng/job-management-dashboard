import base64
import json
import threading
import time
from datetime import timedelta
from typing import Any
from unittest import mock
from urllib.parse import urlsplit

from django.db import connection, transaction
from django.test import TransactionTestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.test import APIClient, APITestCase

from jobs import services
from jobs.models import Job, JobStatus, StatusType

from .helpers import JobAssertions, make_jobs

LIST_URL = reverse("job-list")
JOB_FIELDS = {"id", "name", "current_status", "created_at", "updated_at"}


def detail_url(job_id: int) -> str:
    return reverse("job-detail", args=[job_id])


def statuses_url(job_id: int) -> str:
    return reverse("job-statuses", args=[job_id])


class CreateJobApiTests(JobAssertions, APITestCase):
    def test_create_returns_201_with_pending_job_and_status_row(self) -> None:
        response = self.client.post(LIST_URL, {"name": "Fluid Dynamics Simulation"}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        body = response.json()
        self.assertEqual(set(body), JOB_FIELDS)
        self.assertEqual(body["name"], "Fluid Dynamics Simulation")
        self.assertEqual(body["current_status"], "PENDING")
        self.assertTrue(body["created_at"].endswith("Z"), body["created_at"])  # ISO-8601 UTC
        job = Job.objects.get(pk=body["id"])
        self.assertEqual(list(job.statuses.values_list("status_type", flat=True)), ["PENDING"])
        self.assertCurrentStatusMatchesLatest(job)

    def test_name_is_trimmed(self) -> None:
        response = self.client.post(LIST_URL, {"name": "  Padded  "}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json()["name"], "Padded")

    def test_invalid_names_are_rejected_with_a_name_error(self) -> None:
        cases: dict[str, dict[str, Any]] = {
            "empty": {"name": ""},
            "whitespace": {"name": "   \t "},
            "missing": {},
            "null": {"name": None},
            "too long": {"name": "x" * 256},
        }
        for label, payload in cases.items():
            with self.subTest(label):
                response = self.client.post(LIST_URL, payload, format="json")
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("name", response.json())
        self.assertFalse(Job.objects.exists())

    def test_max_length_applies_to_the_trimmed_name(self) -> None:
        response = self.client.post(LIST_URL, {"name": f"  {'x' * 255}  "}, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(response.json()["name"]), 255)


class RetrieveJobApiTests(APITestCase):
    def test_retrieve_returns_the_job(self) -> None:
        job = services.create_job("Genome Alignment")

        response = self.client.get(detail_url(job.pk))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["id"], job.pk)
        self.assertEqual(set(response.json()), JOB_FIELDS)

    def test_missing_job_is_404(self) -> None:
        self.assertEqual(self.client.get(detail_url(999_999)).status_code, status.HTTP_404_NOT_FOUND)


class UpdateJobApiTests(JobAssertions, APITestCase):
    def setUp(self) -> None:
        self.job = services.create_job("Climate Model Ensemble")

    def patch(self, payload: dict[str, Any], job_id: int | None = None) -> Response:
        return self.client.patch(detail_url(job_id or self.job.pk), payload, format="json")

    def test_status_change_records_history_and_updates_current_status(self) -> None:
        past = timezone.now() - timedelta(hours=1)
        Job.objects.filter(pk=self.job.pk).update(updated_at=past)

        response = self.patch({"status_type": "RUNNING"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["current_status"], "RUNNING")
        self.assertEqual(
            list(self.job.statuses.values_list("status_type", flat=True)), ["RUNNING", "PENDING"]
        )
        self.job.refresh_from_db()
        self.assertGreater(self.job.updated_at, past)
        self.assertCurrentStatusMatchesLatest(self.job)

    def test_same_status_still_records_a_new_entry(self) -> None:
        response = self.patch({"status_type": "PENDING"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(self.job.statuses.count(), 2)
        self.assertCurrentStatusMatchesLatest(self.job)

    def test_invalid_status_is_400_and_records_nothing(self) -> None:
        for value in ["DONE", "pending", "", None]:
            with self.subTest(value=value):
                response = self.patch({"status_type": value})
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("status_type", response.json())
        self.assertEqual(self.job.statuses.count(), 1)
        self.job.refresh_from_db()
        self.assertEqual(self.job.current_status, StatusType.PENDING)

    def test_rename_only_records_no_status(self) -> None:
        response = self.patch({"name": "  Renamed  "})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json()["name"], "Renamed")
        self.assertEqual(self.job.statuses.count(), 1)

    def test_blank_rename_is_400(self) -> None:
        response = self.patch({"name": "  "})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("name", response.json())

    def test_empty_body_is_400(self) -> None:
        response = self.patch({})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("non_field_errors", response.json())

    def test_missing_job_is_404(self) -> None:
        response = self.patch({"status_type": "RUNNING"}, job_id=999_999)

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_put_is_not_allowed(self) -> None:
        response = self.client.put(
            detail_url(self.job.pk), {"name": "x", "status_type": "RUNNING"}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


class DeleteJobApiTests(APITestCase):
    def test_delete_returns_204_and_cascades_statuses(self) -> None:
        job = services.create_job("Seismic Inversion")
        services.set_job_status(job, StatusType.RUNNING)

        response = self.client.delete(detail_url(job.pk))

        self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Job.objects.filter(pk=job.pk).exists())
        self.assertFalse(JobStatus.objects.filter(job_id=job.pk).exists())

    def test_delete_missing_job_is_404(self) -> None:
        self.assertEqual(
            self.client.delete(detail_url(999_999)).status_code, status.HTTP_404_NOT_FOUND
        )

    def test_delete_of_a_job_deleted_meanwhile_is_404(self) -> None:
        job = services.create_job("Gone in between")

        # Another request deletes the job after this one has looked it up.
        with mock.patch.object(services, "delete_job", side_effect=Job.DoesNotExist):
            response = self.client.delete(detail_url(job.pk))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)


class DeleteDuringStatusChangeTests(TransactionTestCase):
    """A delete that arrives while a status change holds the job's lock.

    Real transactions in two threads, because the bug only shows at commit: without the lock,
    the delete misses the status row the other transaction is adding, then the foreign key
    check fails when it commits.
    """

    def test_waits_for_the_status_change_and_deletes_its_row_too(self) -> None:
        job = services.create_job("Raced")
        status_added = threading.Event()
        finish_status_change = threading.Event()
        responses: list[int] = []
        errors: list[BaseException] = []

        def change_status() -> None:
            # What services.set_job_status does, held open until the delete is waiting.
            try:
                with transaction.atomic():
                    locked = Job.objects.select_for_update().get(pk=job.pk)
                    JobStatus.objects.create(job=locked, status_type=StatusType.RUNNING)
                    status_added.set()
                    finish_status_change.wait(timeout=10)
            finally:
                connection.close()

        def delete() -> None:
            try:
                responses.append(APIClient().delete(detail_url(job.pk)).status_code)
            except BaseException as exc:  # noqa: BLE001 - reported by the assertion below
                errors.append(exc)
            finally:
                connection.close()

        changer = threading.Thread(target=change_status)
        changer.start()
        self.assertTrue(status_added.wait(timeout=10))
        deleter = threading.Thread(target=delete)
        deleter.start()
        self.wait_for_a_blocked_query()
        finish_status_change.set()
        changer.join(timeout=10)
        deleter.join(timeout=10)

        self.assertEqual(errors, [])
        self.assertEqual(responses, [status.HTTP_204_NO_CONTENT])
        self.assertFalse(Job.objects.filter(pk=job.pk).exists())
        self.assertFalse(JobStatus.objects.filter(job_id=job.pk).exists())

    def wait_for_a_blocked_query(self) -> None:
        """Until another connection waits for a row lock, so the order of events is fixed."""
        deadline = time.monotonic() + 10
        with connection.cursor() as cursor:
            while time.monotonic() < deadline:
                cursor.execute(
                    "SELECT count(*) FROM pg_stat_activity"
                    " WHERE datname = current_database() AND wait_event_type = 'Lock'"
                )
                row = cursor.fetchone()
                if row and row[0] > 0:
                    return
                time.sleep(0.01)
        self.fail("the delete never waited for the status change")


class JobStatusesApiTests(APITestCase):
    def setUp(self) -> None:
        self.job = services.create_job("Protein Folding")

    def test_history_is_newest_first(self) -> None:
        services.set_job_status(self.job, StatusType.RUNNING)
        services.set_job_status(self.job, StatusType.FAILED)
        other_job = services.create_job("Other job")
        services.set_job_status(other_job, StatusType.CANCELLED)

        response = self.client.get(statuses_url(self.job.pk))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.json()
        self.assertEqual([e["status_type"] for e in body], ["FAILED", "RUNNING", "PENDING"])
        self.assertEqual(set(body[0]), {"id", "status_type", "timestamp"})
        self.assertTrue(body[0]["timestamp"].endswith("Z"), body[0]["timestamp"])  # ISO-8601 UTC

    def test_order_follows_the_timestamp_and_id_breaks_ties(self) -> None:
        now = timezone.now()
        # Created in this order, so ids and timestamps disagree about which is newest.
        newest, older, tied_with_older = [
            JobStatus.objects.create(job=self.job, status_type=StatusType.RUNNING, timestamp=when)
            for when in (
                now + timedelta(hours=2),
                now + timedelta(hours=1),
                now + timedelta(hours=1),
            )
        ]
        initial = self.job.statuses.get(status_type=StatusType.PENDING)

        body = self.client.get(statuses_url(self.job.pk)).json()

        self.assertEqual(
            [e["id"] for e in body], [newest.pk, tied_with_older.pk, older.pk, initial.pk]
        )

    def test_missing_job_is_404(self) -> None:
        response = self.client.get(statuses_url(999_999))

        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_history_is_read_only(self) -> None:
        response = self.client.post(
            statuses_url(self.job.pk), {"status_type": "RUNNING"}, format="json"
        )

        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)
        self.assertEqual(self.job.statuses.count(), 1)

    def test_query_count_does_not_grow_with_the_history(self) -> None:
        for changes, entries in ((0, 1), (30, 31)):
            with self.subTest(entries=entries):
                for _ in range(changes):
                    services.set_job_status(self.job, StatusType.RUNNING)

                with self.assertNumQueries(2):  # the job (for the 404), then its history
                    response = self.client.get(statuses_url(self.job.pk))
                self.assertEqual(len(response.json()), entries)


class ListJobsApiTests(JobAssertions, APITestCase):
    def get_list(self, url: str = LIST_URL, **params: Any) -> dict[str, Any]:
        response = self.client.get(url, params)
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
        body: dict[str, Any] = response.json()
        return body

    def test_list_shape_and_newest_first_default(self) -> None:
        jobs = make_jobs(["first", "second", "third"])

        body = self.get_list()

        self.assertEqual(set(body), {"next", "previous", "results"})
        self.assertIsNone(body["next"])
        self.assertIsNone(body["previous"])
        self.assertEqual([j["id"] for j in body["results"]], [j.pk for j in reversed(jobs)])
        self.assertEqual(set(body["results"][0]), JOB_FIELDS)

    def test_list_returns_the_latest_status(self) -> None:
        running, failed = make_jobs(["running", "failed"])
        services.set_job_status(running, StatusType.RUNNING)
        services.set_job_status(failed, StatusType.RUNNING)
        services.set_job_status(failed, StatusType.FAILED)

        statuses = {j["id"]: j["current_status"] for j in self.get_list()["results"]}

        self.assertEqual(statuses, {running.pk: "RUNNING", failed.pk: "FAILED"})
        self.assertCurrentStatusMatchesLatest(running)
        self.assertCurrentStatusMatchesLatest(failed)

    def test_empty_list(self) -> None:
        self.assertEqual(self.get_list(), {"next": None, "previous": None, "results": []})


class PaginationApiTests(APITestCase):
    def walk_forward(self, **params: Any) -> list[list[int]]:
        """Follow `next` links from the first page; return the ids of every page."""
        pages: list[list[int]] = []
        response = self.client.get(LIST_URL, params)
        while True:
            self.assertEqual(response.status_code, status.HTTP_200_OK, response.content)
            body = response.json()
            pages.append([j["id"] for j in body["results"]])
            if body["next"] is None:
                return pages
            self.assertLess(len(pages), 100, "pagination does not terminate")
            response = self.client.get(body["next"])

    def walk_backward_from_last_page(self, **params: Any) -> list[list[int]]:
        """Go to the last page via `next`, then follow `previous` back to the first page."""
        body = self.client.get(LIST_URL, params).json()
        while body["next"]:
            body = self.client.get(body["next"]).json()
        pages = [[j["id"] for j in body["results"]]]
        while body["previous"]:
            self.assertLess(len(pages), 100, "pagination does not terminate")
            body = self.client.get(body["previous"]).json()
            pages.append([j["id"] for j in body["results"]])
        return list(reversed(pages))

    def expected_ids(self, *order_by: str) -> list[int]:
        return list(Job.objects.order_by(*order_by).values_list("id", flat=True))

    def assert_pages(self, pages: list[list[int]], expected: list[int], page_size: int) -> None:
        flat = [job_id for page in pages for job_id in page]
        self.assertEqual(flat, expected, "every job exactly once, in order")
        self.assertTrue(all(len(page) == page_size for page in pages[:-1]))

    def test_next_links_visit_every_job_once_in_order(self) -> None:
        make_jobs([f"job {i}" for i in range(7)])

        pages = self.walk_forward(page_size=2)

        self.assertEqual(len(pages), 4)
        self.assert_pages(pages, self.expected_ids("-created_at", "-id"), page_size=2)

    def test_previous_links_return_the_same_pages(self) -> None:
        make_jobs([f"job {i}" for i in range(7)])

        self.assertEqual(self.walk_backward_from_last_page(page_size=2), self.walk_forward(page_size=2))

    def test_ties_on_created_at_span_pages_without_gaps_or_repeats(self) -> None:
        make_jobs([f"job {i}" for i in range(10)])
        tied = Job.objects.order_by("id")[2:9]  # 7 jobs share one created_at value
        Job.objects.filter(pk__in=[j.pk for j in tied]).update(created_at=timezone.now())

        for ordering, order_by in [("-created_at", ("-created_at", "-id")), ("created_at", ("created_at", "id"))]:
            with self.subTest(ordering=ordering):
                pages = self.walk_forward(page_size=2, ordering=ordering)
                self.assert_pages(pages, self.expected_ids(*order_by), page_size=2)
                self.assertEqual(
                    self.walk_backward_from_last_page(page_size=2, ordering=ordering), pages
                )

    def test_ties_on_name_span_pages_without_gaps_or_repeats(self) -> None:
        make_jobs(["beta"] * 7 + ["alpha", "gamma", "alpha"])

        for ordering, order_by in [("name", ("name", "id")), ("-name", ("-name", "-id"))]:
            with self.subTest(ordering=ordering):
                pages = self.walk_forward(page_size=3, ordering=ordering)
                self.assert_pages(pages, self.expected_ids(*order_by), page_size=3)
                self.assertEqual(
                    self.walk_backward_from_last_page(page_size=3, ordering=ordering), pages
                )

    def test_name_ordering_is_alphabetical(self) -> None:
        make_jobs(["cherry", "apple", "banana"])

        names = [j["name"] for j in self.client.get(LIST_URL, {"ordering": "name"}).json()["results"]]

        self.assertEqual(names, ["apple", "banana", "cherry"])

    def test_name_ordering_ignores_case_across_pages(self) -> None:
        names = ["Zebra", "apple", "cherry", "Banana", "Apple", "apple", "banana"]
        make_jobs(names)
        by_id = dict(Job.objects.values_list("id", "name"))

        for ordering in ("name", "-name"):
            with self.subTest(ordering=ordering):
                pages = self.walk_forward(page_size=2, ordering=ordering)

                self.assert_pages(pages, self.expected_ids(ordering, f"{ordering[:-4]}id"), page_size=2)
                found = [by_id[job_id].lower() for page in pages for job_id in page]
                self.assertEqual(
                    found, sorted((n.lower() for n in names), reverse=ordering == "-name")
                )

    def test_page_size_default_and_cap(self) -> None:
        Job.objects.bulk_create(Job(name=f"bulk {i}") for i in range(201))

        def page_len(**params: Any) -> int:
            return len(self.client.get(LIST_URL, params).json()["results"])

        self.assertEqual(page_len(), 50)
        self.assertEqual(page_len(page_size=500), 200)
        self.assertEqual(page_len(page_size=10), 10)
        self.assertEqual(page_len(page_size="abc"), 50)
        self.assertEqual(page_len(page_size=0), 50)

    def test_links_are_relative_and_keep_query_params(self) -> None:
        make_jobs([f"job {i}" for i in range(3)])

        body = self.client.get(LIST_URL, {"page_size": 1, "status": "PENDING"}).json()
        next_url = urlsplit(body["next"])

        self.assertEqual((next_url.scheme, next_url.netloc), ("", ""))
        self.assertEqual(next_url.path, LIST_URL)
        self.assertIn("page_size=1", next_url.query)
        self.assertIn("status=PENDING", next_url.query)
        second = self.client.get(body["next"]).json()
        self.assertEqual(urlsplit(second["previous"]).netloc, "")

    def test_invalid_cursors_are_404(self) -> None:
        make_jobs(["a", "b", "c"])
        name_cursor = self.client.get(LIST_URL, {"page_size": 1, "ordering": "name"}).json()["next"]
        wrong_types = base64.urlsafe_b64encode(
            json.dumps({"o": "-created_at", "v": 5, "id": "x", "r": 0}).encode()
        ).decode()
        naive_time = base64.urlsafe_b64encode(
            json.dumps({"o": "-created_at", "v": "2026-01-01T00:00:00", "id": 1, "r": 0}).encode()
        ).decode()

        for label, cursor in [
            ("garbage", "not-a-cursor!"),
            ("wrong types", wrong_types),
            ("naive datetime", naive_time),
        ]:
            with self.subTest(label):
                response = self.client.get(LIST_URL, {"cursor": cursor})
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        with self.subTest("cursor from another ordering"):
            cursor = urlsplit(name_cursor).query.split("cursor=")[1].split("&")[0]
            response = self.client.get(LIST_URL, {"cursor": cursor, "ordering": "-created_at"})
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_invalid_ordering_is_400(self) -> None:
        response = self.client.get(LIST_URL, {"ordering": "current_status"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("ordering", response.json())


class FilterApiTests(APITestCase):
    def test_filter_by_status(self) -> None:
        pending, running, other_running = make_jobs(["pending", "running", "other running"])
        services.set_job_status(running, StatusType.RUNNING)
        services.set_job_status(other_running, StatusType.RUNNING)

        response = self.client.get(LIST_URL, {"status": "RUNNING"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [j["id"] for j in response.json()["results"]], [other_running.pk, running.pk]
        )

    def test_filter_by_status_paginates_within_the_filter(self) -> None:
        jobs = make_jobs([f"job {i}" for i in range(6)])
        for job in jobs[::2]:
            services.set_job_status(job, StatusType.COMPLETED)

        first = self.client.get(LIST_URL, {"status": "COMPLETED", "page_size": 2}).json()
        second = self.client.get(first["next"]).json()

        ids = [j["id"] for j in first["results"] + second["results"]]
        self.assertEqual(ids, [jobs[4].pk, jobs[2].pk, jobs[0].pk])
        self.assertIsNone(second["next"])

    def test_invalid_status_filter_is_400(self) -> None:
        response = self.client.get(LIST_URL, {"status": "DONE"})

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("status", response.json())

    def test_search_is_case_insensitive_substring(self) -> None:
        match, _, other_match = make_jobs(["Fluid Dynamics", "Protein Folding", "fluid mixing"])

        response = self.client.get(LIST_URL, {"search": "FLUID"})

        self.assertEqual(
            [j["id"] for j in response.json()["results"]], [other_match.pk, match.pk]
        )


def rename(job: Job, name: str) -> None:
    Job.objects.filter(pk=job.pk).update(name=name)


class SearchByIdTests(APITestCase):
    """A search that looks like an id also finds that job, first, as `id_match`."""

    def search(self, text: str, **params: Any) -> dict[str, Any]:
        response = self.client.get(LIST_URL, {"search": text, **params})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return response.json()

    def test_a_number_finds_that_job_and_the_names_containing_it(self) -> None:
        target, named, _ = make_jobs(["Protein folding", "placeholder", "Climate ensemble"])
        rename(named, f"Batch {target.pk}")

        body = self.search(str(target.pk))

        self.assertEqual(body["id_match"]["id"], target.pk)
        self.assertEqual(set(body["id_match"]), JOB_FIELDS)
        self.assertEqual([j["id"] for j in body["results"]], [named.pk])

    def test_hash_and_id_prefixes_in_any_case(self) -> None:
        (target,) = make_jobs(["Protein folding"])
        pk = target.pk

        for text in (f"#{pk}", f"ID {pk}", f"id{pk}", f"Id  {pk}", f"# {pk}", f"  #{pk} "):
            with self.subTest(text=text):
                self.assertEqual(self.search(text)["id_match"]["id"], pk)

    def test_hash_also_finds_a_name_containing_it(self) -> None:
        target, run, _ = make_jobs(["Fluid dynamics", "placeholder", "Nightly ETL"])
        rename(run, f"Run #{target.pk}")

        body = self.search(f"#{target.pk}")

        self.assertEqual(body["id_match"]["id"], target.pk)
        self.assertEqual([j["id"] for j in body["results"]], [run.pk])

    def test_no_such_id_leaves_the_name_matches(self) -> None:
        (named,) = make_jobs(["placeholder"])
        missing = named.pk + 1000
        rename(named, f"Run {missing}")

        body = self.search(str(missing))

        self.assertIsNone(body["id_match"])
        self.assertEqual([j["id"] for j in body["results"]], [named.pk])

    def test_a_job_matching_both_ways_appears_once_as_the_id_match(self) -> None:
        (target,) = make_jobs(["placeholder"])
        rename(target, f"Run {target.pk}")

        body = self.search(str(target.pk))

        self.assertEqual(body["id_match"]["id"], target.pk)
        self.assertEqual(body["results"], [])

    def test_plain_text_has_no_id_match_and_other_lists_no_field(self) -> None:
        make_jobs(["Fluid dynamics"])

        self.assertIsNone(self.search("fluid")["id_match"])
        self.assertIsNone(self.search("ID")["id_match"])
        self.assertNotIn("id_match", self.client.get(LIST_URL).json())

    def test_the_other_filters_apply_to_the_id_match(self) -> None:
        (target,) = make_jobs(["Pending job"])

        self.assertIsNone(self.search(str(target.pk), status="RUNNING")["id_match"])
        self.assertEqual(self.search(str(target.pk), status="PENDING")["id_match"]["id"], target.pk)

    def test_only_the_first_page_has_it_and_no_page_repeats_it(self) -> None:
        target, *named = make_jobs(["placeholder"] * 4)
        for job in [target, *named]:
            rename(job, f"Run {target.pk}")

        first = self.search(str(target.pk), page_size=2)
        second = self.client.get(first["next"]).json()

        self.assertEqual(first["id_match"]["id"], target.pk)
        self.assertIsNone(second["id_match"])
        ids = [j["id"] for j in first["results"] + second["results"]]
        self.assertEqual(ids, [job.pk for job in reversed(named)])

    def test_a_number_too_long_for_an_id_is_only_a_name_search(self) -> None:
        body = self.search("9" * 19)

        self.assertIsNone(body["id_match"])
        self.assertEqual(body["results"], [])


class ListQueryCountTests(APITestCase):
    """The list endpoint runs one SQL query whatever the page size, cursor or filter, and one
    more on the first page of a search that looks like an id."""

    def test_a_search_by_id_adds_one_query_to_the_first_page_only(self) -> None:
        jobs = make_jobs([f"job {i}" for i in range(6)])
        text = f"#{jobs[0].pk}"
        for job in jobs:
            rename(job, f"Run {text}")

        with self.assertNumQueries(2):  # the id lookup, then the page of name matches
            first = self.client.get(LIST_URL, {"search": text, "page_size": 2})
        with self.assertNumQueries(1):
            self.client.get(first.json()["next"])
        with self.assertNumQueries(1):
            self.client.get(LIST_URL, {"search": "run", "page_size": 2})

    def test_query_count_does_not_grow_with_rows(self) -> None:
        for total in (5, 50):
            with self.subTest(total=total):
                Job.objects.all().delete()
                jobs = make_jobs([f"job {i}" for i in range(total)])
                for job in jobs[::2]:
                    services.set_job_status(job, StatusType.RUNNING)

                with self.assertNumQueries(1):
                    first = self.client.get(LIST_URL, {"page_size": 4})
                self.assertEqual(first.status_code, status.HTTP_200_OK)

                filtered = self.client.get(LIST_URL, {"page_size": 2, "status": "RUNNING"}).json()
                with self.assertNumQueries(1):
                    cursor_page = self.client.get(filtered["next"])
                self.assertEqual(cursor_page.status_code, status.HTTP_200_OK)
                running_total = len(jobs[::2])
                self.assertEqual(len(cursor_page.json()["results"]), min(2, running_total - 2))
