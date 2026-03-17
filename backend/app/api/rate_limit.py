"""FastAPI rate-limiting dependencies backed by the in-memory RateLimiter."""
from fastapi import Depends, HTTPException, Request

from app.middleware.rate_limiter import RateLimiter

# 10 requests per 60 s — login / register
auth_limiter = RateLimiter(max_requests=10, window_size=60)

# 5 requests per 60 s — forgot-password, 2FA validation / recovery
sensitive_limiter = RateLimiter(max_requests=5, window_size=60)


def rate_limit(limiter: RateLimiter):
    """Return a FastAPI dependency that enforces the given RateLimiter by client IP."""

    def dependency(request: Request):
        client_ip = request.client.host if request.client else "unknown"
        is_limited, meta = limiter.is_rate_limited(client_ip)
        if is_limited:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please try again later.",
                headers={"Retry-After": str(meta["retry_after"])},
            )
        limiter.record_request(client_ip)

    return Depends(dependency)
