"""
Login check for every API request.

The React site logs people in with Supabase Auth. Supabase gives the browser a
signed token (a JWT). The browser sends it to this API in the header
`Authorization: Bearer <token>`. Here we check that the token is real, was
made by your Supabase project and hasn't expired, and then find the matching
row in the `users` table.
"""
import jwt
from django.conf import settings
from rest_framework import authentication, exceptions

from .models import Profile

_jwk_client = None


def get_jwk_client():
    """Supabase publishes the public keys that sign its tokens at this address."""
    global _jwk_client
    if _jwk_client is None:
        _jwk_client = jwt.PyJWKClient(
            f"{settings.SUPABASE_URL}/auth/v1/.well-known/jwks.json",
            cache_keys=True,
        )
    return _jwk_client


def decode_token(token):
    header = jwt.get_unverified_header(token)
    algorithm = header.get("alg")

    if algorithm in ("ES256", "RS256", "EdDSA"):
        key = get_jwk_client().get_signing_key_from_jwt(token).key
    elif algorithm == "HS256" and settings.SUPABASE_JWT_SECRET:
        key = settings.SUPABASE_JWT_SECRET
    else:
        raise jwt.InvalidTokenError("Unsupported token type")

    return jwt.decode(
        token,
        key,
        algorithms=[algorithm],
        audience="authenticated",
        issuer=f"{settings.SUPABASE_URL}/auth/v1",
        options={"require": ["exp", "sub", "iss", "aud"]},
    )


class SupabaseUser:
    """The person behind a valid Supabase token."""

    is_authenticated = True

    def __init__(self, claims):
        metadata = claims.get("user_metadata") or {}
        self.auth_id = claims["sub"]
        self.email = (claims.get("email") or "").lower() or None
        self.email_verified = bool(metadata.get("email_verified"))
        self.name_hint = metadata.get("name")
        self._profile = None
        self._profile_loaded = False

    @property
    def profile(self):
        if not self._profile_loaded:
            self._profile = (
                Profile.objects.select_related("department")
                .filter(auth_user_id=self.auth_id)
                .first()
            )
            self._profile_loaded = True
        return self._profile

    def set_profile(self, profile):
        self._profile = profile
        self._profile_loaded = True


class SupabaseJWTAuthentication(authentication.BaseAuthentication):
    def authenticate(self, request):
        header = request.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            return None

        token = header[len("Bearer "):].strip()
        if not token:
            return None

        try:
            claims = decode_token(token)
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed("Your login has expired. Please sign in again.")
        except (jwt.PyJWTError, KeyError, ValueError):
            raise exceptions.AuthenticationFailed("Invalid login. Please sign in again.")

        return SupabaseUser(claims), token

    def authenticate_header(self, request):
        # Makes Django answer 401 (not logged in) instead of 403.
        return "Bearer"
