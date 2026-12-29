"""Small helpers used by the API views."""
import math
import secrets
from datetime import timedelta

from django.utils import timezone

from .models import StatusHistory

# Which department handles which kind of issue
CATEGORY_TO_DEPARTMENT = {
    "streetlight": "Electrical",
    "pothole": "Roads",
    "garbage": "Sanitation",
    "drainage": "Sanitation",
    "water_leakage": "Water",
}

# How long a department has to fix an issue
SLA_HOURS = 48

# An officer's resolution must be within this distance of the reported spot
VERIFICATION_RADIUS_METERS = 50

EARTH_RADIUS_METERS = 6_371_000


def distance_meters(lat1, lon1, lat2, lon2):
    """Straight-line distance between two GPS points (the haversine formula)."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    return EARTH_RADIUS_METERS * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def new_issue_code():
    """A readable, hard-to-guess code such as CIV-7F3A9C."""
    return f"CIV-{secrets.token_hex(3).upper()}"


def sla_deadline():
    return timezone.now() + timedelta(hours=SLA_HOURS)


def record_history(issue, old_status, new_status, changed_by, remarks):
    StatusHistory.objects.create(
        issue=issue,
        old_status=old_status,
        new_status=new_status,
        changed_by=changed_by,
        remarks=remarks,
    )


def move_issue(issue, new_status, changed_by, remarks, **extra_fields):
    """Change an issue's status and write the audit trail entry for it."""
    old_status = issue.status
    issue.status = new_status
    issue.updated_at = timezone.now()
    for field, value in extra_fields.items():
        setattr(issue, field, value)
    issue.save(update_fields=["status", "updated_at", *extra_fields.keys()])
    record_history(issue, old_status, new_status, changed_by, remarks)
    return issue
