"""Security headers middleware: adds defence-in-depth HTTP headers and
generates a unique X-Request-ID for every request."""

import uuid
import logging
from typing import Callable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

logger = logging.getLogger("travelsaver.security.headers")

# ---------------------------------------------------------------------------
# Header values (tune as needed for your deployment)
# ---------------------------------------------------------------------------
SECURITY_HEADERS = {
    "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    # Report-only CSP – will not block anything but reports violations.
    "Content-Security-Policy-Report-Only": (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: https:; "
        "font-src 'self'; "
        "connect-src 'self'; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    ),
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Injects standard security headers and a unique request ID into every
    HTTP response."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        # Generate a request ID and stash it on the request state so handlers
        # and other middleware can reference it for logging / tracing.
        request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
        request.state.request_id = request_id

        response: Response = await call_next(request)

        # Attach security headers
        for header, value in SECURITY_HEADERS.items():
            response.headers[header] = value

        # Echo back the request ID for client-side correlation
        response.headers["X-Request-ID"] = request_id

        return response
