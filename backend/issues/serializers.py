"""
Input checks.

Every piece of data a person sends to the API passes through one of these
before it reaches the database. If something is missing or wrong, the API
answers with a clear message instead of saving bad data.
"""
import math
import re

from django.conf import settings
from rest_framework import serializers

from .services import CATEGORY_TO_DEPARTMENT

PHOTO_FILE_PATTERN = re.compile(r"^[A-Za-z0-9_-]{1,100}\.(jpg|jpeg|png|webp)$")


def photo_url_prefix(auth_id):
    """Each person may only use photos from their own folder in the photo bucket."""
    return f"{settings.SUPABASE_URL}/storage/v1/object/public/{settings.PHOTO_BUCKET}/{auth_id}/"


def check_photo_url(value, user):
    prefix = photo_url_prefix(user.auth_id)
    if not settings.SUPABASE_URL or not value.startswith(prefix):
        raise serializers.ValidationError("Photo must be uploaded through CivicPulse.")
    if not PHOTO_FILE_PATTERN.match(value[len(prefix):]):
        raise serializers.ValidationError("Photo must be a JPG, PNG or WebP image.")
    return value


class LatitudeField(serializers.FloatField):
    def __init__(self, **kwargs):
        super().__init__(min_value=-90, max_value=90, **kwargs)

    def to_internal_value(self, data):
        value = super().to_internal_value(data)
        if not math.isfinite(value):
            raise serializers.ValidationError("Must be a real number.")
        return value


class LongitudeField(LatitudeField):
    def __init__(self, **kwargs):
        serializers.FloatField.__init__(self, min_value=-180, max_value=180, **kwargs)


class ProfileSetupSerializer(serializers.Serializer):
    name = serializers.CharField(min_length=2, max_length=80, trim_whitespace=True)


class IssueCreateSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=sorted(CATEGORY_TO_DEPARTMENT))
    description = serializers.CharField(min_length=10, max_length=1000, trim_whitespace=True)
    latitude = LatitudeField()
    longitude = LongitudeField()
    ward = serializers.CharField(max_length=50, required=False, allow_blank=True, trim_whitespace=True)
    photo_url = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate_photo_url(self, value):
        if not value:
            return None
        return check_photo_url(value, self.context["request"].user)


class ResolutionSerializer(serializers.Serializer):
    latitude = LatitudeField()
    longitude = LongitudeField()
    photo_url = serializers.CharField(max_length=500)

    def validate_photo_url(self, value):
        return check_photo_url(value, self.context["request"].user)


class ConfirmSerializer(serializers.Serializer):
    comment = serializers.CharField(max_length=500, required=False, allow_blank=True, trim_whitespace=True)
