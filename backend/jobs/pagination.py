"""Keyset (cursor) pagination for the job list.

Why not DRF's CursorPagination: it positions the cursor on the first ordering field only and
skips rows that share that value with an offset, which it caps at 1000. With `ordering=name`
and many jobs sharing a name, pages would repeat or stall. Here the cursor holds the full
sort key `(field value, id)`, so ties are exact and every page is a bounded index range scan.

This class owns ordering as well as paging, because the cursor is only meaningful for the
ordering it was created with.
"""

import base64
import binascii
import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any

from django.db.models import Model, Q, QuerySet
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.pagination import BasePagination
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.utils.urls import remove_query_param, replace_query_param
from rest_framework.views import APIView


@dataclass(frozen=True)
class Ordering:
    field: str
    descending: bool


ORDERINGS: dict[str, Ordering] = {
    "-created_at": Ordering("created_at", descending=True),
    "created_at": Ordering("created_at", descending=False),
    "-name": Ordering("name", descending=True),
    "name": Ordering("name", descending=False),
}
DEFAULT_ORDERING = "-created_at"


@dataclass(frozen=True)
class Cursor:
    ordering: str  # key into ORDERINGS
    value: Any  # value of the ordering field at the boundary row
    pk: int  # id of the boundary row (tie-breaker)
    reverse: bool  # True for a "previous" cursor: rows *before* the boundary


class JobKeysetPagination(BasePagination):
    default_page_size = 50
    max_page_size = 200
    cursor_query_param = "cursor"
    page_size_query_param = "page_size"
    ordering_query_param = "ordering"
    invalid_cursor_message = "Invalid cursor"

    def paginate_queryset(
        self, queryset: QuerySet[Any], request: Request, view: APIView | None = None
    ) -> list[Any]:
        self.request = request
        self.ordering_key = self._get_ordering_key(request)
        ordering = ORDERINGS[self.ordering_key]
        page_size = self._get_page_size(request)
        self.cursor = self._decode_cursor(request)
        reverse = self.cursor.reverse if self.cursor else False

        # A "previous" page is read by scanning the opposite way from the cursor, then flipped.
        scan_descending = ordering.descending != reverse
        queryset = queryset.order_by(*_order_by(ordering.field, scan_descending))
        if self.cursor is not None:
            queryset = queryset.filter(
                _after(ordering.field, self.cursor.value, self.cursor.pk, scan_descending)
            )

        # One extra row tells us whether there is more in the scan direction, without COUNT(*).
        rows = list(queryset[: page_size + 1])
        has_more = len(rows) > page_size
        rows = rows[:page_size]
        if reverse:
            rows.reverse()

        if reverse:
            self.has_previous, self.has_next = has_more, True
        else:
            # Approximation shared with DRF: any page reached through a cursor has a previous page.
            self.has_previous, self.has_next = self.cursor is not None, has_more
        self.page = rows
        return rows

    def get_paginated_response(self, data: Any) -> Response:
        return Response(
            {"next": self.get_next_link(), "previous": self.get_previous_link(), "results": data}
        )

    def get_next_link(self) -> str | None:
        if not self.has_next:
            return None
        boundary = self._boundary(self.page[-1] if self.page else None, reverse=False)
        return self._link(boundary)

    def get_previous_link(self) -> str | None:
        if not self.has_previous:
            return None
        boundary = self._boundary(self.page[0] if self.page else None, reverse=True)
        return self._link(boundary)

    # --- helpers -------------------------------------------------------------------------

    def _get_ordering_key(self, request: Request) -> str:
        key = request.query_params.get(self.ordering_query_param) or DEFAULT_ORDERING
        if key not in ORDERINGS:
            choices = ", ".join(ORDERINGS)
            raise ValidationError({self.ordering_query_param: [f"Must be one of: {choices}."]})
        return key

    def _get_page_size(self, request: Request) -> int:
        # Same leniency as DRF: an unusable value falls back to the default; large ones are capped.
        try:
            size = int(request.query_params[self.page_size_query_param])
        except (KeyError, ValueError):
            return self.default_page_size
        if size <= 0:
            return self.default_page_size
        return min(size, self.max_page_size)

    def _boundary(self, row: Model | None, *, reverse: bool) -> Cursor:
        if row is None:
            # Empty page reached through a cursor (e.g. rows were deleted): reuse its position.
            assert self.cursor is not None  # a cursorless empty page has no links at all
            return Cursor(self.ordering_key, self.cursor.value, self.cursor.pk, reverse)
        field = ORDERINGS[self.ordering_key].field
        return Cursor(self.ordering_key, getattr(row, field), row.pk, reverse)

    def _link(self, cursor: Cursor) -> str:
        # Relative URL (path + query). nginx forwards `Host` without the port, so an absolute
        # URL would point at the wrong place; the frontend only ever uses relative API URLs.
        url = remove_query_param(self.request.get_full_path(), self.cursor_query_param)
        return replace_query_param(url, self.cursor_query_param, _encode_cursor(cursor))

    def _decode_cursor(self, request: Request) -> Cursor | None:
        encoded = request.query_params.get(self.cursor_query_param)
        if not encoded:
            return None
        try:
            padded = encoded + "=" * (-len(encoded) % 4)
            payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")))
            cursor = Cursor(
                ordering=payload["o"],
                value=payload["v"],
                pk=payload["id"],
                reverse=bool(payload["r"]),
            )
        except (binascii.Error, ValueError, UnicodeError, KeyError, TypeError):
            raise NotFound(self.invalid_cursor_message) from None

        # The cursor must belong to the ordering being requested, with well-typed values.
        if cursor.ordering != self.ordering_key:
            raise NotFound(self.invalid_cursor_message)
        if not isinstance(cursor.pk, int) or isinstance(cursor.pk, bool):
            raise NotFound(self.invalid_cursor_message)
        if not isinstance(cursor.value, str):
            raise NotFound(self.invalid_cursor_message)
        if ORDERINGS[cursor.ordering].field == "created_at":
            try:
                value = datetime.fromisoformat(cursor.value)
            except ValueError:
                raise NotFound(self.invalid_cursor_message) from None
            if value.tzinfo is None:
                raise NotFound(self.invalid_cursor_message)
            cursor = Cursor(cursor.ordering, value, cursor.pk, cursor.reverse)
        return cursor


def _order_by(field: str, descending: bool) -> list[str]:
    # The id tie-breaker always runs in the same direction as the field, so a composite
    # (field, id) index can serve the scan either forwards or backwards.
    return [f"-{field}", "-id"] if descending else [field, "id"]


def _after(field: str, value: Any, pk: int, descending: bool) -> Q:
    """Rows strictly after (value, pk) in scan order.

    Logically `(field, id) < (value, pk)` for a descending scan. The redundant `field <= value`
    bound gives Postgres an index condition to start the scan at the cursor, rather than
    filtering from the top of the index.
    """
    if descending:
        return Q(**{f"{field}__lte": value}) & (Q(**{f"{field}__lt": value}) | Q(pk__lt=pk))
    return Q(**{f"{field}__gte": value}) & (Q(**{f"{field}__gt": value}) | Q(pk__gt=pk))


def _encode_cursor(cursor: Cursor) -> str:
    value = cursor.value.isoformat() if isinstance(cursor.value, datetime) else cursor.value
    payload = {"o": cursor.ordering, "v": value, "id": cursor.pk, "r": int(cursor.reverse)}
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
