from typing import Any

from rest_framework import serializers

from .models import Job, JobStatus, StatusType

NAME_MAX_LENGTH = Job._meta.get_field("name").max_length


class JobSerializer(serializers.ModelSerializer):
    """Output representation of a job (see the API contract in CLAUDE.md §7)."""

    class Meta:
        model = Job
        fields = ["id", "name", "current_status", "created_at", "updated_at"]
        read_only_fields = fields


class JobStatusSerializer(serializers.ModelSerializer):
    """One entry of a job's status history."""

    class Meta:
        model = JobStatus
        fields = ["id", "status_type", "timestamp"]
        read_only_fields = fields


class JobCreateSerializer(serializers.Serializer):
    # DRF's CharField trims whitespace before the blank and max_length checks, so "   " is
    # rejected as blank and the length limit applies to the trimmed name.
    name = serializers.CharField(max_length=NAME_MAX_LENGTH)


class JobUpdateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=NAME_MAX_LENGTH, required=False)
    status_type = serializers.ChoiceField(choices=StatusType.choices, required=False)

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        if not attrs:
            raise serializers.ValidationError("Provide status_type and/or name.")
        return attrs
