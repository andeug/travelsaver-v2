"""Input validation middleware: request size limits, content-type checks,
SQL injection detection, and XSS sanitisation."""

import logging
import re
from typing import Callable

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response

logger = logging.getLogger("travelsaver.security.validation")

# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------
MAX_BODY_SIZE = 10 * 1024 * 1024  # 10 MB

METHODS_REQUIRING_BODY = {"POST", "PUT", "PATCH"}

ALLOWED_CONTENT_TYPES = {
    "application/json",
    "multipart/form-data",
    "application/x-www-form-urlencoded",
}

# Patterns that *may* indicate SQL injection – used for logging only.
_SQL_INJECTION_PATTERNS = re.compile(
    r"(?i)"
    r"(\b(union\s+select|select\s+.*\s+from|insert\s+into|update\s+.*\s+set|"
    r"delete\s+from|drop\s+(table|database)|alter\s+table|"
    r"exec(\s+|\()|\bxp_|;\s*--|';\s*--|"
    r"or\s+1\s*=\s*1|and\s+1\s*=\s*1|'\s+or\s+'|'\s+and\s+')\b)"
    r"|(-{2,}|/\*|\*/)"  # SQL comment markers
)

# Tags / attributes commonly abused for XSS.
_XSS_DANGEROUS_TAGS = re.compile(
    r"<\s*/?\s*(script|iframe|object|embed|form|link|style|svg|math|base)"
    r"[^>]*>",
    re.IGNORECASE,
)

_XSS_EVENT_HANDLERS = re.compile(
    r"\bon\w+\s*=",
    re.IGNORECASE,
)

_XSS_JAVASCRIPT_URI = re.compile(
    r"(?:javascript|vbscript|data)\s*:",
    re.IGNORECASE,
)


def _strip_xss(value: str) -> str:
    """Remove dangerous HTML constructs from a string value."""
    cleaned = _XSS_DANGEROUS_TAGS.sub("", value)
    cleaned = _XSS_EVENT_HANDLERS.sub("", cleaned)
    cleaned = _XSS_JAVASCRIPT_URI.sub("", cleaned)
    return cleaned


def _check_sql_injection(params: dict, path: str, client_ip: str) -> None:
    """Log a warning if query-parameter values look like SQL injection."""
    for key, value in params.items():
        if isinstance(value, str) and _SQL_INJECTION_PATTERNS.search(value):
            logger.warning(
                "Potential SQL injection detected | ip=%s path=%s param=%s value=%s",
                client_ip,
                path,
                key,
                value[:200],
            )


class InputValidationMiddleware(BaseHTTPMiddleware):
    """Validates and sanitises inbound requests."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        client_ip = request.client.host if request.client else "unknown"
        method = request.method.upper()

        # --- 1. Request size limit (Content-Length header check) ----------
        content_length = request.headers.get("content-length")
        if content_length:
            try:
                if int(content_length) > MAX_BODY_SIZE:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": "Request body too large. Maximum size is 10 MB."},
                    )
            except ValueError:
                pass  # malformed header – let downstream handle

        # --- 2. Content-Type validation for mutating methods ---------------
        if method in METHODS_REQUIRING_BODY:
            content_type = request.headers.get("content-type", "")
            # Extract the media type (ignore parameters like charset / boundary)
            media_type = content_type.split(";")[0].strip().lower()
            if media_type and media_type not in ALLOWED_CONTENT_TYPES:
                return JSONResponse(
                    status_code=415,
                    content={
                        "detail": f"Unsupported Content-Type: {media_type}. "
                        f"Accepted types: {', '.join(sorted(ALLOWED_CONTENT_TYPES))}"
                    },
                )

        # --- 3. SQL injection detection in query params (log only) ---------
        query_params = dict(request.query_params)
        if query_params:
            _check_sql_injection(query_params, request.url.path, client_ip)

        # --- 4. XSS sanitisation of query params --------------------------
        # We sanitise query-string values in-place by replacing the scope's
        # query_string so downstream code receives clean data.
        if query_params:
            sanitised = False
            for key, value in query_params.items():
                cleaned = _strip_xss(value)
                if cleaned != value:
                    query_params[key] = cleaned
                    sanitised = True
            if sanitised:
                # Rebuild query string
                new_qs = "&".join(
                    f"{k}={v}" for k, v in query_params.items()
                )
                request.scope["query_string"] = new_qs.encode("utf-8")

        response = await call_next(request)
        return response
