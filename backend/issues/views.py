"""
The CivicPulse API.

The URLs and the JSON they return match the old Express server, so the React
screens work the same way. What's new: every request must come from a
logged-in person, each role can only do its own steps, and all input is checked.
"""
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from . import services
from .errors import InvalidStatus
from .models import (
    ROLE_ADMIN,
    ROLE_CITIZEN,
    ROLE_OFFICER,
    STATUS_ASSIGNED,
    STATUS_CITIZEN_CONFIRMED,
    STATUS_CLOSED,
    STATUS_IN_PROGRESS,
    STATUS_LOCATION_VERIFIED,
    STATUS_REOPENED,
    STATUS_REPORTED,
    STATUS_RESOLUTION_SUBMITTED,
    STATUS_ROUTED,
    Assignment,
    Department,
    Feedback,
    Issue,
    Profile,
    Resolution,
)
from .permissions import HasProfile, IsAdmin, IsCitizen, IsOfficer
from .serializers import ConfirmSerializer, IssueCreateSerializer, ProfileSetupSerializer, ResolutionSerializer

ISSUE_FIELDS = [
    "id", "issue_code", "category", "description", "latitude", "longitude", "ward",
    "priority", "status", "photo_url", "sla_deadline", "officer_id", "created_at", "updated_at",
]
RESOLUTION_FIELDS = [
    "id", "issue_id", "officer_id", "latitude", "longitude", "photo_url",
    "distance_from_report_meters", "location_status", "submitted_at",
]


def as_dict(obj, fields):
    return {field: getattr(obj, field) for field in fields}


def issue_dict(issue):
    return as_dict(issue, ISSUE_FIELDS)


def resolution_dict(resolution):
    return as_dict(resolution, RESOLUTION_FIELDS)


def profile_dict(profile):
    return {
        "id": profile.id,
        "name": profile.name,
        "email": profile.email,
        "role": profile.role,
        "department": profile.department.name if profile.department_id else None,
    }


def ok(status_code=status.HTTP_200_OK, **data):
    return Response({"status": "ok", **data}, status=status_code)


def require_status(issue, *allowed, action):
    if issue.status not in allowed:
        raise InvalidStatus(f"{action} isn't possible because the issue's current status is {issue.status}")


def locked_issue(issue_id):
    """Load an issue and lock its row so two people can't change it at the same moment."""
    return get_object_or_404(Issue.objects.select_for_update(), id=issue_id)


# ---------------------------------------------------------------- general


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def root(request):
    return Response({"message": "CivicPulse API is running"})


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health(request):
    return Response({"status": "ok", "service": "CivicPulse API"})


# ---------------------------------------------------------------- accounts


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def me(request):
    profile = request.user.profile
    if profile is None:
        return Response(
            {"status": "error", "message": "Account setup isn't finished", "needs_profile": True},
            status=status.HTTP_404_NOT_FOUND,
        )
    return ok(profile=profile_dict(profile))


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_profile(request):
    """
    Runs once, the first time someone logs in.
    New accounts are always citizens. Officers and admins are set by an admin
    in the database, so nobody can make themselves an officer.
    """
    user = request.user
    if user.profile is not None:
        return ok(profile=profile_dict(user.profile))

    serializer = ProfileSetupSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)

    with transaction.atomic():
        profile = None
        if user.email and user.email_verified:
            # An admin may already have added this person (for example an officer)
            # by email. Link that row to the login, but only for a confirmed email.
            profile = (
                Profile.objects.select_for_update()
                .filter(email__iexact=user.email, auth_user_id__isnull=True)
                .first()
            )
            if profile:
                profile.auth_user_id = user.auth_id
                profile.save(update_fields=["auth_user_id"])

        if profile is None:
            if user.email and Profile.objects.filter(email__iexact=user.email).exists():
                raise PermissionDenied(
                    "An account with this email already exists. Confirm your email address, then sign in again."
                )
            try:
                profile = Profile.objects.create(
                    name=serializer.validated_data["name"],
                    email=user.email,
                    role=ROLE_CITIZEN,
                    auth_user_id=user.auth_id,
                )
            except IntegrityError:
                raise PermissionDenied("This account is already set up. Please sign in again.")

    user.set_profile(profile)
    return ok(status.HTTP_201_CREATED, profile=profile_dict(profile))


# ---------------------------------------------------------------- citizens


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCitizen])
def create_issue(request):
    serializer = IssueCreateSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    citizen = request.user.profile

    department = Department.objects.filter(name=services.CATEGORY_TO_DEPARTMENT[data["category"]]).first()
    if department is None:
        raise NotFound("No department handles this kind of issue yet")

    with transaction.atomic():
        for _attempt in range(5):
            code = services.new_issue_code()
            if not Issue.objects.filter(issue_code=code).exists():
                break

        issue = Issue.objects.create(
            issue_code=code,
            citizen=citizen,
            category=data["category"],
            description=data["description"],
            latitude=data["latitude"],
            longitude=data["longitude"],
            ward=data.get("ward") or None,
            department=department,
            priority="MEDIUM",
            status=STATUS_ROUTED,
            photo_url=data.get("photo_url"),
            sla_deadline=services.sla_deadline(),
        )
        services.record_history(
            issue, STATUS_REPORTED, STATUS_ROUTED, citizen, f"Automatically routed to {department.name}"
        )

    return ok(
        status.HTTP_201_CREATED,
        message="Issue reported successfully",
        issue={
            "id": issue.id,
            "issue_code": issue.issue_code,
            "category": issue.category,
            "department": department.name,
            "status": issue.status,
            "sla_deadline": issue.sla_deadline,
        },
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsCitizen])
def my_issues(request):
    issues = Issue.objects.filter(citizen=request.user.profile).order_by("-created_at")
    return ok(issues=[issue_dict(issue) for issue in issues])


@api_view(["GET"])
@permission_classes([IsAuthenticated, HasProfile])
def issue_detail(request, issue_id):
    profile = request.user.profile
    issue = get_object_or_404(Issue, id=issue_id)

    allowed = (
        profile.role == ROLE_ADMIN
        or (profile.role == ROLE_CITIZEN and issue.citizen_id == profile.id)
        or (profile.role == ROLE_OFFICER and issue.officer_id == profile.id)
    )
    if not allowed:
        # Answer "not found" so people can't discover other people's issues.
        raise NotFound("Issue not found")

    resolution = Resolution.objects.filter(issue=issue).order_by("-submitted_at").first()
    return ok(issue=issue_dict(issue), resolution=resolution_dict(resolution) if resolution else None)


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCitizen])
def confirm_resolution(request, issue_id):
    serializer = ConfirmSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    citizen = request.user.profile

    with transaction.atomic():
        issue = locked_issue(issue_id)
        if issue.citizen_id != citizen.id:
            raise NotFound("Issue not found")
        require_status(issue, STATUS_LOCATION_VERIFIED, action="Confirming the resolution")

        Feedback.objects.create(
            issue=issue,
            citizen=citizen,
            verified=True,
            comment=serializer.validated_data.get("comment") or "Resolution confirmed by citizen",
        )
        services.move_issue(
            issue, STATUS_CITIZEN_CONFIRMED, citizen, "Citizen confirmed that the reported issue was resolved"
        )

    return ok(message="Resolution confirmed by citizen", issue=issue_dict(issue))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsCitizen])
def close_issue(request, issue_id):
    citizen = request.user.profile

    with transaction.atomic():
        issue = locked_issue(issue_id)
        if issue.citizen_id != citizen.id:
            raise NotFound("Issue not found")
        require_status(issue, STATUS_CITIZEN_CONFIRMED, action="Closing the issue")
        services.move_issue(issue, STATUS_CLOSED, citizen, "Issue closed after citizen confirmation")

    return ok(message="Issue closed successfully", issue=issue_dict(issue))


# ---------------------------------------------------------------- officers


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsOfficer])
def officer_issues(request):
    issue_ids = Assignment.objects.filter(
        officer=request.user.profile, unassigned_at__isnull=True
    ).values_list("issue_id", flat=True)
    issues = Issue.objects.filter(id__in=issue_ids).order_by("-created_at")
    return ok(issues=[issue_dict(issue) for issue in issues])


def _officer_issue(request, issue_id):
    issue = locked_issue(issue_id)
    if issue.officer_id != request.user.profile.id:
        raise NotFound("Issue not found")
    return issue


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsOfficer])
def start_work(request, issue_id):
    officer = request.user.profile
    with transaction.atomic():
        issue = _officer_issue(request, issue_id)
        require_status(issue, STATUS_ASSIGNED, action="Starting work")
        services.move_issue(issue, STATUS_IN_PROGRESS, officer, "Officer started work on the issue")
    return ok(message="Work started successfully", issue=issue_dict(issue))


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsOfficer])
def submit_resolution(request, issue_id):
    serializer = ResolutionSerializer(data=request.data, context={"request": request})
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data
    officer = request.user.profile

    with transaction.atomic():
        issue = _officer_issue(request, issue_id)
        require_status(issue, STATUS_IN_PROGRESS, action="Submitting a resolution")
        if issue.latitude is None or issue.longitude is None:
            raise InvalidStatus("This issue has no reported location to compare against")

        distance = round(
            services.distance_meters(issue.latitude, issue.longitude, data["latitude"], data["longitude"]), 2
        )
        resolution = Resolution.objects.create(
            issue=issue,
            officer=officer,
            latitude=data["latitude"],
            longitude=data["longitude"],
            photo_url=data["photo_url"],
            distance_from_report_meters=distance,
            location_status=Resolution.PENDING,
        )
        services.move_issue(
            issue, STATUS_RESOLUTION_SUBMITTED, officer, "Officer submitted resolution with photo and location evidence"
        )

    return ok(
        message="Resolution submitted successfully",
        distance_meters=distance,
        resolution=resolution_dict(resolution),
        issue=issue_dict(issue),
    )


# ---------------------------------------------------------------- admins


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdmin])
def unassigned_issues(request):
    issues = Issue.objects.filter(status__in=[STATUS_ROUTED, STATUS_REOPENED]).order_by("created_at")
    return ok(issues=[issue_dict(issue) for issue in issues])


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdmin])
def assign_issue(request, issue_id):
    admin = request.user.profile

    with transaction.atomic():
        issue = locked_issue(issue_id)
        require_status(issue, STATUS_ROUTED, STATUS_REOPENED, action="Assigning an officer")

        # Pick the officer in the right department with the fewest open assignments.
        officer = (
            Profile.objects.filter(role=ROLE_OFFICER, department_id=issue.department_id)
            .annotate(open_count=Count("assignment", filter=Q(assignment__unassigned_at__isnull=True)))
            .order_by("open_count", "created_at")
            .first()
        )
        if officer is None:
            raise NotFound("No officer available for this department")

        assignment = Assignment.objects.create(issue=issue, officer=officer)
        services.move_issue(issue, STATUS_ASSIGNED, admin, f"Assigned to {officer.name}", officer=officer)

    return ok(
        message="Officer assigned successfully",
        assignment={
            "id": assignment.id,
            "issue_id": issue.id,
            "officer_id": officer.id,
            "officer_name": officer.name,
            "status": issue.status,
            "assigned_at": assignment.assigned_at,
        },
    )


@api_view(["GET"])
@permission_classes([IsAuthenticated, IsAdmin])
def verification_queue(request):
    resolutions = (
        Resolution.objects.filter(location_status__in=[Resolution.PENDING, Resolution.FLAGGED])
        .select_related("issue")
        .order_by("-submitted_at")
    )
    return ok(
        resolutions=[
            {"resolution": resolution_dict(resolution), "issue": issue_dict(resolution.issue)}
            for resolution in resolutions
        ]
    )


@api_view(["POST"])
@permission_classes([IsAuthenticated, IsAdmin])
def verify_location(request, issue_id):
    admin = request.user.profile
    radius = services.VERIFICATION_RADIUS_METERS

    with transaction.atomic():
        issue = locked_issue(issue_id)
        require_status(issue, STATUS_RESOLUTION_SUBMITTED, action="Verifying the location")

        resolution = Resolution.objects.filter(issue=issue).order_by("-submitted_at").first()
        if resolution is None:
            raise NotFound("No resolution found for this issue")

        distance = resolution.distance_from_report_meters
        verified = distance is not None and distance <= radius
        resolution.location_status = Resolution.VERIFIED if verified else Resolution.FLAGGED
        resolution.save(update_fields=["location_status"])

        if verified:
            services.move_issue(
                issue,
                STATUS_LOCATION_VERIFIED,
                admin,
                f"Resolution location verified. Distance: {distance} meters",
            )

    return ok(
        message="Resolution location verified" if verified else "Resolution location flagged for review",
        verified=verified,
        distance_meters=distance,
        verification_radius_meters=radius,
        resolution=resolution_dict(resolution),
        issue=issue_dict(issue),
    )


# ---------------------------------------------------------------- map


@api_view(["GET"])
@permission_classes([IsAuthenticated, HasProfile])
def map_issues(request):
    issues = (
        Issue.objects.filter(latitude__isnull=False, longitude__isnull=False)
        .order_by("-created_at")
        .only("id", "issue_code", "category", "description", "latitude", "longitude", "ward",
              "priority", "status", "created_at", "updated_at")
    )
    fields = ["id", "issue_code", "category", "description", "latitude", "longitude", "ward",
              "priority", "status", "created_at", "updated_at"]
    return ok(issues=[as_dict(issue, fields) for issue in issues])
