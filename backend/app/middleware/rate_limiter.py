import logging
import time
from typing import Optional, Dict, Tuple
from collections import defaultdict

logger = logging.getLogger(__name__)


class RateLimiter:
    """
    Simple in-memory rate limiter.
    For production, use Redis-based rate limiter.
    """

    def __init__(self, max_requests: int = 100, window_size: int = 60):
        """
        Initialize rate limiter.

        Args:
            max_requests: Maximum number of requests allowed in the window
            window_size: Time window in seconds
        """
        self.max_requests = max_requests
        self.window_size = window_size
        self.requests: Dict[str, list] = defaultdict(list)

    def is_rate_limited(self, key: str) -> Tuple[bool, Dict[str, any]]:
        """
        Check if a key has exceeded rate limit.

        Returns:
            Tuple of (is_limited, metadata)
            metadata contains: remaining, reset_time, limit
        """
        current_time = time.time()
        cutoff_time = current_time - self.window_size

        # Clean old requests
        self.requests[key] = [
            req_time for req_time in self.requests[key]
            if req_time > cutoff_time
        ]

        request_count = len(self.requests[key])
        reset_time = (
            self.requests[key][0] + self.window_size
            if self.requests[key] else current_time + self.window_size
        )

        is_limited = request_count >= self.max_requests

        return is_limited, {
            "remaining": max(0, self.max_requests - request_count),
            "limit": self.max_requests,
            "reset_time": int(reset_time),
            "retry_after": int(reset_time - current_time) if is_limited else 0
        }

    def record_request(self, key: str) -> None:
        """Record a request for a key."""
        self.requests[key].append(time.time())

    def reset(self, key: str) -> None:
        """Reset rate limit for a key."""
        if key in self.requests:
            del self.requests[key]
        logger.info(f"Rate limit reset for key: {key}")

    def get_status(self, key: str) -> Dict[str, any]:
        """Get current rate limit status for a key."""
        is_limited, metadata = self.is_rate_limited(key)
        return {
            "is_limited": is_limited,
            "metadata": metadata
        }


class RedisRateLimiter:
    """
    Redis-based rate limiter for distributed systems.
    Requires redis connection.
    """

    def __init__(
        self,
        redis_client,
        max_requests: int = 100,
        window_size: int = 60,
        key_prefix: str = "ratelimit"
    ):
        """
        Initialize Redis rate limiter.

        Args:
            redis_client: Redis client instance
            max_requests: Maximum number of requests allowed
            window_size: Time window in seconds
            key_prefix: Prefix for Redis keys
        """
        self.redis = redis_client
        self.max_requests = max_requests
        self.window_size = window_size
        self.key_prefix = key_prefix

    def _make_key(self, identifier: str) -> str:
        """Create Redis key for rate limit tracking."""
        return f"{self.key_prefix}:{identifier}"

    async def is_rate_limited(self, key: str) -> Tuple[bool, Dict[str, any]]:
        """
        Check if key has exceeded rate limit using Redis.

        Returns:
            Tuple of (is_limited, metadata)
        """
        try:
            redis_key = self._make_key(key)
            current_time = int(time.time())

            # Increment request counter
            pipe = self.redis.pipeline()
            pipe.incr(redis_key)
            pipe.expire(redis_key, self.window_size)
            results = pipe.execute()

            request_count = results[0]

            ttl = await self.redis.ttl(redis_key)
            reset_time = current_time + (ttl if ttl > 0 else self.window_size)

            is_limited = request_count > self.max_requests

            return is_limited, {
                "remaining": max(0, self.max_requests - request_count),
                "limit": self.max_requests,
                "reset_time": reset_time,
                "retry_after": max(0, reset_time - current_time) if is_limited else 0
            }

        except Exception as e:
            logger.error(f"Redis rate limiter error: {e}")
            # Fail open - allow requests if Redis is down
            return False, {
                "remaining": self.max_requests,
                "limit": self.max_requests,
                "reset_time": int(time.time()) + self.window_size,
                "retry_after": 0
            }

    async def reset(self, key: str) -> None:
        """Reset rate limit for a key."""
        try:
            redis_key = self._make_key(key)
            await self.redis.delete(redis_key)
            logger.info(f"Rate limit reset for key: {key}")
        except Exception as e:
            logger.error(f"Error resetting rate limit: {e}")

    async def get_status(self, key: str) -> Dict[str, any]:
        """Get current rate limit status."""
        try:
            redis_key = self._make_key(key)
            count = await self.redis.get(redis_key)
            is_limited, metadata = await self.is_rate_limited(key)

            return {
                "is_limited": is_limited,
                "metadata": metadata
            }
        except Exception as e:
            logger.error(f"Error getting rate limit status: {e}")
            return {
                "is_limited": False,
                "metadata": {
                    "remaining": self.max_requests,
                    "limit": self.max_requests,
                    "reset_time": int(time.time()) + self.window_size,
                    "retry_after": 0
                }
            }


# Global rate limiter instance (in-memory by default)
_rate_limiter: Optional[RateLimiter] = None


def init_rate_limiter(
    use_redis: bool = False,
    redis_client=None,
    max_requests: int = 100,
    window_size: int = 60
) -> None:
    """Initialize the global rate limiter."""
    global _rate_limiter

    if use_redis and redis_client:
        _rate_limiter = RedisRateLimiter(
            redis_client=redis_client,
            max_requests=max_requests,
            window_size=window_size
        )
        logger.info("Initialized Redis rate limiter")
    else:
        _rate_limiter = RateLimiter(
            max_requests=max_requests,
            window_size=window_size
        )
        logger.info("Initialized in-memory rate limiter")


def get_rate_limiter() -> RateLimiter:
    """Get the global rate limiter instance."""
    global _rate_limiter

    if _rate_limiter is None:
        init_rate_limiter()

    return _rate_limiter
