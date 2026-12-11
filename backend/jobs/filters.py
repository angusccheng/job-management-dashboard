import django_filters

from .models import Job, StatusType


class JobFilter(django_filters.FilterSet):
    # An unknown status is a 400, not an empty list: DjangoFilterBackend raises on invalid input.
    status = django_filters.ChoiceFilter(field_name="current_status", choices=StatusType.choices)
    # Substring match. A leading-wildcard ILIKE cannot use a B-tree index, so at large scale
    # this scans; a trigram index would fix that if search became important.
    search = django_filters.CharFilter(field_name="name", lookup_expr="icontains")

    class Meta:
        model = Job
        fields = ["status", "search"]
