"""FastAPI rate-limiting dependencies backed by the in-memory RateLimiter.

Provides category-based rate limits with both IP-based and user-based
tracking.  Rate limit metadata is injected into response headers:
  X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset
"""

from fastapi import Depends, HTTPException, Request, Response

from app.middleware.rate_limiter import RateLimiter

# ---------------------------------------------------------------------------
# Per-category limiters
# ---------------------------------------------------------------------------
# Auth endpoints: 10 requests / 60 s (login, register, forgot-password)
auth_limiter = RateLimiter(max_requests=10, window_size=60)

# Sensitive endpoints: 5 requests / 60 s (2FA, recovery codes)
sensitive_limiter = RateLimiter(max_requests=5, window_size=60)

# Read endpoints: 100 requests / 60 s
read_limiter = RateLimiter(max_requests=100, window_size=60)

# Write endpoints: 30 requests / 60 s (POST, PUT, PATCH, DELETE on resources)
write_limiter = RateLimiter(max_requests=30, window_size=60)

# Admin endpoints: 50 requests / 60 s
admin_limiter = RateLimiter(max_requests=50, window_size=60)

# File upload: 10 requests / 60 s
upload_limiter = RateLimiter(max_requests=10, window_size=60)


def _build_key(request: Request, prefix: str) -> str:
    """Build a composite rate-limit key using IP and, when available, the
    authenticated user's ID (extracted cheaply from the JWT subject claim).

    Format: ``<prefix>:<ip>`` or ``<prefix>:<ip>:<user_id>``
    """
    client_ip = request.client.host if request.client else "unknown"
    key = f"{prefix}:{client_ip}"

    # Peek at the Authorization header to add user-scoping without hitting
    # the database.
    auth_header = request.headers.get("authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[7:]
        try:
            # Lightweight decode – no DB lookup
            from app.core.security import decode_token
            payload = decode_token(token)
            user_id = payload.get("sub")
            if user_id:
                key = f"{prefix}:{client_ip}:{user_id}"
        except Exception:
            pass  # invalid token – still rate-limit by IP

    return key


def _set_rate_limit_headers(response: Response, meta: dict) -> None:
    """Inject standard rate-limit headers into the response."""
    response.headers["X-RateLimit-Limit"] = str(meta["limit"])
    response.headers["X-RateLimit-Remaining"] = str(meta["remaining"])
    response.headers["X-RateLimit-Reset"] = str(meta["reset_time"])


def rate_limit(limiter: RateLimiter, category: str = "general"):
    """Return a FastAPI dependency that enforces the given RateLimiter.

    The dependency also sets ``X-RateLimit-*`` headers on the response.
    """

    def dependency(request: Request, response: Response):
        key = _build_key(request, category)
        is_limited, meta = limiter.is_rate_limited(key)

        # Always set headers so clients can self-throttle
        _set_rate_limit_headers(response, meta)

        if is_limited:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please try again later.",
                headers={
                    "Retry-After": str(meta["retry_after"]),
                    "X-RateLimit-Limit": str(meta["limit"]),
                    "X-RateLimit-Remaining": "0",
                    "X-RateLimit-Reset": str(meta["reset_time"]),
                },
            )
        limiter.record_request(key)

    return Depends(dependency)
