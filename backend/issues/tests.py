"""
Tests for the CivicPulse API. Run with:  python manage.py test
They use a temporary SQLite database, so they never touch your Supabase data.
"""
import uuid
from unittest import mock

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Assignment, Department, Issue, Profile, Resolution, StatusHistory

SUPABASE_URL = "https://test-project.supabase.co"


def photo_for(auth_id, name="photo1.jpg"):
    return f"{SUPABASE_URL}/storage/v1/object/public/issue-photos/{auth_id}/{name}"


@override_settings(SUPABASE_URL=SUPABASE_URL, PHOTO_BUCKET="issue-photos")
class ApiTestCase(TestCase):
    def setUp(self):
        self.tokens = {}
        patcher = mock.patch("issues.auth.decode_token", side_effect=self._decode)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.electrical = Department.objects.create(name="Electrical")
        self.roads = Department.objects.create(name="Roads")

        self.citizen = self.make_profile("Asha", "citizen")
        self.other_citizen = self.make_profile("Bilal", "citizen")
        self.officer = self.make_profile("Officer E", "officer", self.electrical)
        self.other_officer = self.make_profile("Officer R", "officer", self.roads)
        self.admin = self.make_profile("Admin", "admin")

    def _decode(self, token):
        if token not in self.tokens:
            import jwt
            raise jwt.InvalidTokenError("bad token")
        return self.tokens[token]

    def make_profile(self, name, role, department=None):
        auth_id = uuid.uuid4()
        profile = Profile.objects.create(
            name=name, email=f"{name.lower().replace(' ', '')}@test.in", role=role,
            department=department, auth_user_id=auth_id,
        )
        self.tokens[f"token-{profile.id}"] = {"sub": str(auth_id), "email": profile.email, "user_metadata": {}}
        return profile

    def client_for(self, profile):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer token-{profile.id}")
        return client

    def report_issue(self, profile=None, **overrides):
        profile = profile or self.citizen
        body = {
            "category": "streetlight",
            "description": "The streetlight near the bus stop is broken",
            "latitude": 19.0330,
            "longitude": 73.0297,
            "ward": "Ward 12",
        }
        body.update(overrides)
        return self.client_for(profile).post("/api/issues", body, format="json")


class LoginTests(ApiTestCase):
    def test_health_is_public(self):
        self.assertEqual(APIClient().get("/api/health").status_code, 200)

    def test_requests_without_login_are_refused(self):
        response = APIClient().get("/api/issues/map")
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.json()["status"], "error")

    def test_bad_token_is_refused(self):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer not-a-real-token")
        self.assertEqual(client.get("/api/auth/me").status_code, 401)

    def test_first_login_creates_a_citizen_profile(self):
        auth_id = str(uuid.uuid4())
        self.tokens["new"] = {"sub": auth_id, "email": "new@test.in", "user_metadata": {"role": "admin"}}
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer new")

        self.assertEqual(client.get("/api/auth/me").json()["needs_profile"], True)
        response = client.post("/api/auth/profile", {"name": "Neha"}, format="json")
        self.assertEqual(response.status_code, 201)
        # Nobody can make themselves an admin or officer.
        self.assertEqual(response.json()["profile"]["role"], "citizen")
        self.assertEqual(client.get("/api/auth/me").status_code, 200)

    def test_verified_email_links_to_a_row_an_admin_added(self):
        Profile.objects.create(name="New Officer", email="newofficer@test.in", role="officer", department=self.roads)
        self.tokens["officer-login"] = {
            "sub": str(uuid.uuid4()), "email": "newofficer@test.in", "user_metadata": {"email_verified": True},
        }
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer officer-login")
        response = client.post("/api/auth/profile", {"name": "Anything"}, format="json")
        self.assertEqual(response.json()["profile"]["role"], "officer")

    def test_unverified_email_cannot_take_over_an_existing_row(self):
        Profile.objects.create(name="Real Officer", email="real@test.in", role="officer", department=self.roads)
        self.tokens["imposter"] = {"sub": str(uuid.uuid4()), "email": "real@test.in", "user_metadata": {}}
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer imposter")
        response = client.post("/api/auth/profile", {"name": "Imposter"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_profile_name_is_checked(self):
        self.tokens["short"] = {"sub": str(uuid.uuid4()), "email": "s@test.in", "user_metadata": {}}
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION="Bearer short")
        response = client.post("/api/auth/profile", {"name": "A"}, format="json")
        self.assertEqual(response.status_code, 400)


class ReportIssueTests(ApiTestCase):
    def test_citizen_can_report_an_issue(self):
        response = self.report_issue(photo_url=photo_for(self.citizen.auth_user_id))
        self.assertEqual(response.status_code, 201, response.json())
        issue = Issue.objects.get()
        self.assertEqual(issue.status, "ROUTED")
        self.assertEqual(issue.department, self.electrical)
        self.assertEqual(issue.citizen, self.citizen)
        self.assertTrue(issue.issue_code.startswith("CIV-"))
        self.assertEqual(StatusHistory.objects.count(), 1)

    def test_officers_cannot_report_issues(self):
        self.assertEqual(self.report_issue(profile=self.officer).status_code, 403)

    def test_invalid_input_is_rejected_with_a_message(self):
        cases = [
            {"category": "aliens"},
            {"description": "short"},
            {"latitude": 95},
            {"longitude": "not a number"},
            {"ward": "x" * 51},
        ]
        for overrides in cases:
            with self.subTest(overrides=overrides):
                response = self.report_issue(**overrides)
                self.assertEqual(response.status_code, 400)
                self.assertTrue(response.json()["message"])
        self.assertEqual(Issue.objects.count(), 0)

    def test_photo_must_be_from_the_citizens_own_folder(self):
        bad_urls = [
            "https://evil.example.com/photo.jpg",
            photo_for(self.other_citizen.auth_user_id),
            photo_for(self.citizen.auth_user_id, "script.html"),
            photo_for(self.citizen.auth_user_id, "../other/photo.jpg"),
        ]
        for url in bad_urls:
            with self.subTest(url=url):
                self.assertEqual(self.report_issue(photo_url=url).status_code, 400)

    def test_citizens_only_see_their_own_issues(self):
        self.report_issue()
        issue = Issue.objects.get()
        self.assertEqual(len(self.client_for(self.citizen).get("/api/issues/mine").json()["issues"]), 1)
        self.assertEqual(len(self.client_for(self.other_citizen).get("/api/issues/mine").json()["issues"]), 0)
        self.assertEqual(
            self.client_for(self.other_citizen).get(f"/api/issues/citizen/{issue.id}").status_code, 404
        )


class WorkflowTests(ApiTestCase):
    def test_full_issue_workflow(self):
        self.report_issue()
        issue = Issue.objects.get()
        admin = self.client_for(self.admin)
        officer = self.client_for(self.officer)
        citizen = self.client_for(self.citizen)

        self.assertEqual(len(admin.get("/api/issues/admin/unassigned").json()["issues"]), 1)
        response = admin.post(f"/api/issues/{issue.id}/assign")
        self.assertEqual(response.status_code, 200, response.json())
        self.assertEqual(response.json()["assignment"]["officer_id"], str(self.officer.id))

        self.assertEqual(len(officer.get("/api/issues/officer").json()["issues"]), 1)
        self.assertEqual(officer.post(f"/api/issues/{issue.id}/start-work").status_code, 200)

        # A resolution needs a photo
        no_photo = officer.post(
            f"/api/issues/{issue.id}/submit-resolution", {"latitude": 19.0330, "longitude": 73.0297}, format="json"
        )
        self.assertEqual(no_photo.status_code, 400)

        response = officer.post(
            f"/api/issues/{issue.id}/submit-resolution",
            {"latitude": 19.03301, "longitude": 73.02971, "photo_url": photo_for(self.officer.auth_user_id)},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.json())
        self.assertLess(response.json()["distance_meters"], 50)

        response = admin.post(f"/api/issues/{issue.id}/verify-location")
        self.assertTrue(response.json()["verified"])

        self.assertEqual(citizen.post(f"/api/issues/{issue.id}/confirm-resolution", {}, format="json").status_code, 200)
        response = citizen.post(f"/api/issues/{issue.id}/close")
        self.assertEqual(response.json()["issue"]["status"], "CLOSED")
        self.assertEqual(StatusHistory.objects.filter(issue=issue).count(), 7)

    def test_far_away_resolution_is_flagged(self):
        self.report_issue()
        issue = Issue.objects.get()
        self.client_for(self.admin).post(f"/api/issues/{issue.id}/assign")
        officer = self.client_for(self.officer)
        officer.post(f"/api/issues/{issue.id}/start-work")
        officer.post(
            f"/api/issues/{issue.id}/submit-resolution",
            {"latitude": 19.10, "longitude": 73.10, "photo_url": photo_for(self.officer.auth_user_id)},
            format="json",
        )
        response = self.client_for(self.admin).post(f"/api/issues/{issue.id}/verify-location")
        self.assertFalse(response.json()["verified"])
        self.assertEqual(Resolution.objects.get().location_status, "FLAGGED")

    def test_roles_cannot_do_each_others_steps(self):
        self.report_issue()
        issue = Issue.objects.get()
        self.assertEqual(self.client_for(self.citizen).post(f"/api/issues/{issue.id}/assign").status_code, 403)
        self.client_for(self.admin).post(f"/api/issues/{issue.id}/assign")
        # Another officer can't touch an issue that isn't theirs
        self.assertEqual(
            self.client_for(self.other_officer).post(f"/api/issues/{issue.id}/start-work").status_code, 404
        )
        # Another citizen can't confirm it
        self.assertEqual(
            self.client_for(self.other_citizen).post(f"/api/issues/{issue.id}/close").status_code, 404
        )
        self.assertEqual(self.client_for(self.citizen).get("/api/issues/admin/verification").status_code, 403)

    def test_steps_must_happen_in_order(self):
        self.report_issue()
        issue = Issue.objects.get()
        self.client_for(self.admin).post(f"/api/issues/{issue.id}/assign")
        response = self.client_for(self.citizen).post(f"/api/issues/{issue.id}/close")
        self.assertEqual(response.status_code, 409)
        self.assertIn("ASSIGNED", response.json()["message"])

    def test_bad_issue_id_is_not_found(self):
        self.assertEqual(self.client_for(self.admin).post("/api/issues/not-a-uuid/assign").status_code, 404)

    def test_no_officer_in_department(self):
        self.report_issue(category="water_leakage")
        self.assertEqual(Issue.objects.count(), 0)  # No Water department yet
        Department.objects.create(name="Water")
        self.report_issue(category="water_leakage")
        issue = Issue.objects.get()
        self.assertEqual(self.client_for(self.admin).post(f"/api/issues/{issue.id}/assign").status_code, 404)
        self.assertEqual(Assignment.objects.count(), 0)


@override_settings(SUPABASE_URL=SUPABASE_URL, SUPABASE_JWT_SECRET="test-secret-that-is-long-enough-for-hs256")
class TokenCheckTests(TestCase):
    """Checks the real token decoding (without the mock used above)."""

    def make_token(self, **overrides):
        import time

        import jwt

        claims = {
            "sub": str(uuid.uuid4()),
            "aud": "authenticated",
            "iss": f"{SUPABASE_URL}/auth/v1",
            "exp": int(time.time()) + 3600,
            "email": "a@test.in",
        }
        claims.update(overrides)
        return jwt.encode(claims, "test-secret-that-is-long-enough-for-hs256", algorithm="HS256")

    def test_valid_token_is_accepted(self):
        from .auth import decode_token

        self.assertEqual(decode_token(self.make_token())["email"], "a@test.in")

    def test_wrong_issuer_expired_and_wrong_audience_are_refused(self):
        import time

        import jwt

        from .auth import decode_token

        for overrides in (
            {"iss": "https://someone-else.supabase.co/auth/v1"},
            {"exp": int(time.time()) - 10},
            {"aud": "anon"},
        ):
            with self.subTest(overrides=overrides), self.assertRaises(jwt.PyJWTError):
                decode_token(self.make_token(**overrides))
