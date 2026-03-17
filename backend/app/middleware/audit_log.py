"""Audit logging middleware: records all write operations (POST, PUT, PATCH,
DELETE) with user context, request metadata, and response status."""

import logging
import time
from typing import Callable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

# Dedicated audit logger – configure handlers separately in logging config
# to route audit records to a file, SIEM, or external service.
audit_logger = logging.getLogger("travelsaver.audit")

WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
ADMIN_PATH_PREFIX = "/api/v1/admin"


class AuditLogMiddleware(BaseHTTPMiddleware):
    """Logs all mutating HTTP requests with contextual metadata."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        method = request.method.upper()

        # Only audit write operations
        if method not in WRITE_METHODS:
            return await call_next(request)

        client_ip = request.client.host if request.client else "unknown"
        user_agent = request.headers.get("user-agent", "unknown")
        path = request.url.path
        request_id = getattr(request.state, "request_id", "N/A")

        # Attempt to extract user_id from request state or authorization
        # header.  The actual user resolution happens in FastAPI dependencies,
        # but we can peek at the JWT subject claim cheaply.
        user_id = _extract_user_id(request)

        start = time.time()

        # For admin endpoints, capture query params as additional context.
        action_detail = ""
        if path.startswith(ADMIN_PATH_PREFIX):
            action_detail = f" query={dict(request.query_params)}"

        try:
            response: Response = await call_next(request)
        except Exception:
            # Log the failed attempt then re-raise so normal error handling
            # takes effect.
            elapsed_ms = int((time.time() - start) * 1000)
            audit_logger.error(
                "AUDIT | request_id=%s user=%s method=%s path=%s "
                "status=500(unhandled) ip=%s ua=%s elapsed_ms=%d%s",
                request_id,
                user_id,
                method,
                path,
                client_ip,
                user_agent,
                elapsed_ms,
                action_detail,
            )
            raise

        elapsed_ms = int((time.time() - start) * 1000)
        status_code = response.status_code

        log_fn = audit_logger.info if status_code < 400 else audit_logger.warning
        log_fn(
            "AUDIT | request_id=%s user=%s method=%s path=%s "
            "status=%d ip=%s ua=%s elapsed_ms=%d%s",
            request_id,
            user_id,
            method,
            path,
            status_code,
            client_ip,
            user_agent,
            elapsed_ms,
            action_detail,
        )

        return response


def _extract_user_id(request: Request) -> str:
    """Best-effort extraction of the user ID from the Authorization header.

    This avoids a database round-trip – we simply decode the JWT subject
    claim.  If the token is missing or invalid we return 'anonymous'.
    """
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        return "anonymous"

    token = auth_header[7:]
    try:
        from app.core.security import decode_token
        payload = decode_token(token)
        return payload.get("sub", "anonymous")
    except Exception:
        return "invalid-token"
