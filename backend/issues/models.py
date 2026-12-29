"""
Django models for the tables that already exist in the CivicPulse Supabase database.

`managed = False` tells Django: "these tables already exist, never create,
change or delete them". So running `migrate` will not touch your data.
"""
import uuid

from django.db import models
from django.utils import timezone

ROLE_CITIZEN = "citizen"
ROLE_OFFICER = "officer"
ROLE_ADMIN = "admin"

STATUS_REPORTED = "REPORTED"
STATUS_ROUTED = "ROUTED"
STATUS_ASSIGNED = "ASSIGNED"
STATUS_IN_PROGRESS = "IN_PROGRESS"
STATUS_RESOLUTION_SUBMITTED = "RESOLUTION_SUBMITTED"
STATUS_LOCATION_VERIFIED = "LOCATION_VERIFIED"
STATUS_CITIZEN_CONFIRMED = "CITIZEN_CONFIRMED"
STATUS_CLOSED = "CLOSED"
STATUS_REOPENED = "REOPENED"


class Department(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField(unique=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "departments"


class Profile(models.Model):
    """A row in the `users` table: the CivicPulse profile linked to a Supabase login."""

    ROLE_CHOICES = [(ROLE_CITIZEN, "Citizen"), (ROLE_OFFICER, "Officer"), (ROLE_ADMIN, "Admin")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.TextField()
    email = models.TextField(unique=True, null=True)
    role = models.TextField(choices=ROLE_CHOICES)
    department = models.ForeignKey(Department, null=True, on_delete=models.DO_NOTHING, db_column="department_id")
    created_at = models.DateTimeField(default=timezone.now)
    auth_user_id = models.UUIDField(unique=True, null=True)

    class Meta:
        managed = False
        db_table = "users"


class Issue(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    issue_code = models.TextField(unique=True)
    citizen = models.ForeignKey(Profile, null=True, related_name="reported_issues", on_delete=models.DO_NOTHING, db_column="citizen_id")
    category = models.TextField()
    description = models.TextField(null=True)
    latitude = models.FloatField(null=True)
    longitude = models.FloatField(null=True)
    ward = models.TextField(null=True)
    department = models.ForeignKey(Department, null=True, on_delete=models.DO_NOTHING, db_column="department_id")
    officer = models.ForeignKey(Profile, null=True, related_name="assigned_issues", on_delete=models.DO_NOTHING, db_column="officer_id")
    priority = models.TextField(default="MEDIUM")
    status = models.TextField(default=STATUS_REPORTED)
    photo_url = models.TextField(null=True)
    sla_deadline = models.DateTimeField(null=True)
    created_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "issues"


class Assignment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    issue = models.ForeignKey(Issue, on_delete=models.DO_NOTHING, db_column="issue_id")
    officer = models.ForeignKey(Profile, on_delete=models.DO_NOTHING, db_column="officer_id")
    assigned_at = models.DateTimeField(default=timezone.now)
    unassigned_at = models.DateTimeField(null=True)

    class Meta:
        managed = False
        db_table = "assignments"


class StatusHistory(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    issue = models.ForeignKey(Issue, on_delete=models.DO_NOTHING, db_column="issue_id")
    old_status = models.TextField(null=True)
    new_status = models.TextField()
    changed_by = models.ForeignKey(Profile, null=True, on_delete=models.DO_NOTHING, db_column="changed_by")
    remarks = models.TextField(null=True)
    changed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "status_history"


class Resolution(models.Model):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    FLAGGED = "FLAGGED"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    issue = models.ForeignKey(Issue, on_delete=models.DO_NOTHING, db_column="issue_id")
    officer = models.ForeignKey(Profile, null=True, on_delete=models.DO_NOTHING, db_column="officer_id")
    latitude = models.FloatField(null=True)
    longitude = models.FloatField(null=True)
    photo_url = models.TextField(null=True)
    distance_from_report_meters = models.FloatField(null=True)
    location_status = models.TextField(default=PENDING)
    submitted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "resolutions"


class Feedback(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    issue = models.ForeignKey(Issue, on_delete=models.DO_NOTHING, db_column="issue_id")
    citizen = models.ForeignKey(Profile, null=True, on_delete=models.DO_NOTHING, db_column="citizen_id")
    verified = models.BooleanField()
    comment = models.TextField(null=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "feedback"
