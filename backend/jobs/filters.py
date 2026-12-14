import re

import django_filters

from .models import Job, StatusType

# A search for "59", "#59" or "ID 59" (any case, optional space) also names a job by its id.
# ASCII digits only, at most 18 of them, so the number always fits the id column (a bigint).
ID_SEARCH = re.compile(r"(?:#|id)?\s*([0-9]{1,18})", re.IGNORECASE)


def id_in_search(text: str) -> int | None:
    """The job id a search names, if the text looks like one."""
    match = ID_SEARCH.fullmatch(text.strip())
    return int(match.group(1)) if match else None


class JobFilter(django_filters.FilterSet):
    # An unknown status is a 400, not an empty list: DjangoFilterBackend raises on invalid input.
    status = django_filters.ChoiceFilter(field_name="current_status", choices=StatusType.choices)
    # Substring match on the text as typed. A leading-wildcard ILIKE cannot use a B-tree index,
    # so at large scale this scans; a trigram index would fix that if search became important.
    # A search that looks like an id also finds that job: see JobViewSet.list.
    search = django_filters.CharFilter(field_name="name", lookup_expr="icontains")

    class Meta:
        model = Job
        fields = ["status", "search"]
