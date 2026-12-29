from django.urls import include, path

from issues import views

urlpatterns = [
    path("", views.root),
    path("api/health", views.health),
    path("api/", include("issues.urls")),
]
