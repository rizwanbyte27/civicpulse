from django.urls import path

from . import views

urlpatterns = [
    path("auth/me", views.me),
    path("auth/profile", views.create_profile),

    path("issues", views.create_issue),
    path("issues/mine", views.my_issues),
    path("issues/map", views.map_issues),
    path("issues/officer", views.officer_issues),
    path("issues/admin/verification", views.verification_queue),
    path("issues/admin/unassigned", views.unassigned_issues),
    path("issues/citizen/<uuid:issue_id>", views.issue_detail),

    path("issues/<uuid:issue_id>/assign", views.assign_issue),
    path("issues/<uuid:issue_id>/start-work", views.start_work),
    path("issues/<uuid:issue_id>/submit-resolution", views.submit_resolution),
    path("issues/<uuid:issue_id>/verify-location", views.verify_location),
    path("issues/<uuid:issue_id>/confirm-resolution", views.confirm_resolution),
    path("issues/<uuid:issue_id>/close", views.close_issue),
]
