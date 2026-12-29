"""Every error the API sends back has the same shape: {"status": "error", "message": "..."}."""
import logging

from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger("civicpulse")


class InvalidStatus(exceptions.APIException):
    """The issue isn't at the right step of the workflow for this action."""

    status_code = status.HTTP_409_CONFLICT
    default_detail = "This action isn't allowed at the issue's current step."


def _first_message(detail):
    if isinstance(detail, dict):
        for field, value in detail.items():
            message = _first_message(value)
            if message:
                return message if field == "non_field_errors" else f"{field}: {message}"
    if isinstance(detail, list):
        for value in detail:
            message = _first_message(value)
            if message:
                return message
    if detail:
        return str(detail)
    return ""


def exception_handler(exc, context):
    response = drf_exception_handler(exc, context)

    if response is None:
        logger.exception("Unexpected server error", exc_info=exc)
        return Response(
            {"status": "error", "message": "Unexpected server error"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if isinstance(exc, exceptions.ValidationError):
        response.data = {
            "status": "error",
            "message": _first_message(response.data) or "Some details are missing or invalid",
            "errors": response.data,
        }
    else:
        detail = response.data.get("detail", "") if isinstance(response.data, dict) else response.data
        response.data = {"status": "error", "message": str(detail)}

    return response
