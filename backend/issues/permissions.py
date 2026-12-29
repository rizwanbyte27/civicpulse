"""Who is allowed to call which part of the API."""
from rest_framework.permissions import BasePermission

from .models import ROLE_ADMIN, ROLE_CITIZEN, ROLE_OFFICER


def _profile(request):
    user = request.user
    return getattr(user, "profile", None) if user else None


class HasProfile(BasePermission):
    message = "Please finish setting up your CivicPulse account first."

    def has_permission(self, request, view):
        return _profile(request) is not None


def role_permission(*roles):
    class RolePermission(BasePermission):
        message = "Your account doesn't have access to this."

        def has_permission(self, request, view):
            profile = _profile(request)
            return profile is not None and profile.role in roles

    RolePermission.__name__ = "Is" + "Or".join(role.title() for role in roles)
    return RolePermission


IsCitizen = role_permission(ROLE_CITIZEN)
IsOfficer = role_permission(ROLE_OFFICER)
IsAdmin = role_permission(ROLE_ADMIN)
