"""Unit tests for app/middleware/rate_limiter.py and app/core/database.py."""
import asyncio
import time
from unittest.mock import AsyncMock, MagicMock, patch

import pytest


# ===========================================================================
# RateLimiter (in-memory)
# ===========================================================================

def test_rate_limiter_not_limited_initially():
    """New key has full remaining quota and is not limited."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=10, window_size=60)
    is_limited, meta = rl.is_rate_limited("user1")

    assert not is_limited
    assert meta["remaining"] == 10
    assert meta["limit"] == 10
    assert meta["retry_after"] == 0


def test_rate_limiter_records_requests_and_counts():
    """record_request increments count; remaining decreases accordingly."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=5, window_size=60)
    for _ in range(3):
        rl.record_request("user1")

    _, meta = rl.is_rate_limited("user1")
    assert meta["remaining"] == 2


def test_rate_limiter_triggers_after_max_requests():
    """After max_requests, is_rate_limited returns True."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=3, window_size=60)
    for _ in range(3):
        rl.record_request("ip1")

    is_limited, meta = rl.is_rate_limited("ip1")
    assert is_limited
    assert meta["remaining"] == 0
    assert meta["retry_after"] > 0


def test_rate_limiter_cleans_old_requests():
    """Requests outside the window are cleaned up."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=5, window_size=1)  # 1 second window
    rl.record_request("user1")
    rl.record_request("user1")

    # Manually set old timestamps
    rl.requests["user1"] = [time.time() - 5]  # All outside window

    is_limited, meta = rl.is_rate_limited("user1")
    assert not is_limited
    assert meta["remaining"] == 5


def test_rate_limiter_reset():
    """reset() clears requests for a key."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=3, window_size=60)
    for _ in range(3):
        rl.record_request("user1")

    rl.reset("user1")
    is_limited, meta = rl.is_rate_limited("user1")
    assert not is_limited
    assert meta["remaining"] == 3


def test_rate_limiter_reset_unknown_key_no_error():
    """reset() for unknown key doesn't raise."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=10, window_size=60)
    rl.reset("nonexistent")  # should not raise


def test_rate_limiter_get_status():
    """get_status() returns is_limited and metadata."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=10, window_size=60)
    rl.record_request("user1")

    status = rl.get_status("user1")
    assert "is_limited" in status
    assert "metadata" in status
    assert not status["is_limited"]
    assert status["metadata"]["remaining"] == 9


def test_rate_limiter_different_keys_independent():
    """Different keys have independent rate limits."""
    from app.middleware.rate_limiter import RateLimiter

    rl = RateLimiter(max_requests=2, window_size=60)
    for _ in range(2):
        rl.record_request("key1")

    is_limited_1, _ = rl.is_rate_limited("key1")
    is_limited_2, _ = rl.is_rate_limited("key2")

    assert is_limited_1
    assert not is_limited_2


def test_init_rate_limiter_in_memory():
    """init_rate_limiter() creates in-memory RateLimiter when use_redis=False."""
    from app.middleware.rate_limiter import init_rate_limiter, get_rate_limiter, RateLimiter

    init_rate_limiter(use_redis=False, max_requests=50, window_size=30)
    rl = get_rate_limiter()
    assert isinstance(rl, RateLimiter)
    assert rl.max_requests == 50
    assert rl.window_size == 30


def test_init_rate_limiter_with_redis():
    """init_rate_limiter() creates RedisRateLimiter when use_redis=True."""
    from app.middleware.rate_limiter import init_rate_limiter, get_rate_limiter, RedisRateLimiter

    mock_redis = MagicMock()
    init_rate_limiter(use_redis=True, redis_client=mock_redis, max_requests=200)
    rl = get_rate_limiter()
    assert isinstance(rl, RedisRateLimiter)


def test_get_rate_limiter_initializes_if_none():
    """get_rate_limiter() initializes limiter if not set."""
    from app.middleware import rate_limiter as rl_module
    from app.middleware.rate_limiter import RateLimiter

    # Force to None
    original = rl_module._rate_limiter
    rl_module._rate_limiter = None

    result = rl_module.get_rate_limiter()
    assert isinstance(result, RateLimiter)

    # Restore
    rl_module._rate_limiter = original


# ===========================================================================
# RedisRateLimiter
# ===========================================================================

@pytest.mark.asyncio
async def test_redis_rate_limiter_make_key():
    """_make_key() prepends key_prefix."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    rl = RedisRateLimiter(mock_redis, key_prefix="test")
    key = rl._make_key("user123")
    assert key == "test:user123"


@pytest.mark.asyncio
async def test_redis_rate_limiter_not_limited():
    """is_rate_limited() returns False when under limit."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_pipe = MagicMock()
    mock_pipe.incr = MagicMock()
    mock_pipe.expire = MagicMock()
    mock_pipe.execute = MagicMock(return_value=[5])  # 5 requests
    mock_redis.pipeline = MagicMock(return_value=mock_pipe)
    mock_redis.ttl = AsyncMock(return_value=30)

    rl = RedisRateLimiter(mock_redis, max_requests=100, window_size=60)
    is_limited, meta = await rl.is_rate_limited("user1")

    assert not is_limited
    assert meta["remaining"] == 95


@pytest.mark.asyncio
async def test_redis_rate_limiter_is_limited():
    """is_rate_limited() returns True when over limit."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_pipe = MagicMock()
    mock_pipe.incr = MagicMock()
    mock_pipe.expire = MagicMock()
    mock_pipe.execute = MagicMock(return_value=[101])  # Over limit
    mock_redis.pipeline = MagicMock(return_value=mock_pipe)
    mock_redis.ttl = AsyncMock(return_value=30)

    rl = RedisRateLimiter(mock_redis, max_requests=100, window_size=60)
    is_limited, meta = await rl.is_rate_limited("user1")

    assert is_limited
    assert meta["remaining"] == 0
    assert meta["retry_after"] > 0


@pytest.mark.asyncio
async def test_redis_rate_limiter_fails_open():
    """is_rate_limited() allows requests when Redis fails."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_redis.pipeline = MagicMock(side_effect=Exception("Redis down"))

    rl = RedisRateLimiter(mock_redis, max_requests=100, window_size=60)
    is_limited, meta = await rl.is_rate_limited("user1")

    assert not is_limited  # Fail open
    assert meta["remaining"] == 100


@pytest.mark.asyncio
async def test_redis_rate_limiter_reset():
    """reset() deletes the Redis key."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_redis.delete = AsyncMock()

    rl = RedisRateLimiter(mock_redis, key_prefix="rl")
    await rl.reset("user1")

    mock_redis.delete.assert_awaited_once_with("rl:user1")


@pytest.mark.asyncio
async def test_redis_rate_limiter_reset_error_no_raise():
    """reset() with Redis error doesn't raise."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_redis.delete = AsyncMock(side_effect=Exception("Redis down"))

    rl = RedisRateLimiter(mock_redis)
    await rl.reset("user1")  # should not raise


@pytest.mark.asyncio
async def test_redis_rate_limiter_get_status():
    """get_status() returns rate limit status dict."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_pipe = MagicMock()
    mock_pipe.incr = MagicMock()
    mock_pipe.expire = MagicMock()
    mock_pipe.execute = MagicMock(return_value=[2])
    mock_redis.pipeline = MagicMock(return_value=mock_pipe)
    mock_redis.get = AsyncMock(return_value=b"2")
    mock_redis.ttl = AsyncMock(return_value=45)

    rl = RedisRateLimiter(mock_redis, max_requests=50, window_size=60)
    status = await rl.get_status("user1")

    assert "is_limited" in status
    assert "metadata" in status
    assert not status["is_limited"]


@pytest.mark.asyncio
async def test_redis_rate_limiter_get_status_error():
    """get_status() returns safe defaults when Redis fails."""
    from app.middleware.rate_limiter import RedisRateLimiter

    mock_redis = MagicMock()
    mock_redis.get = AsyncMock(side_effect=Exception("Redis down"))
    mock_redis.pipeline = MagicMock(side_effect=Exception("Redis down"))

    rl = RedisRateLimiter(mock_redis, max_requests=50)
    status = await rl.get_status("user1")

    assert "is_limited" in status
    assert not status["is_limited"]


# ===========================================================================
# Database module (app/core/database.py)
# ===========================================================================

def test_get_db_url():
    """get_db_url() returns the configured database URL."""
    from app.core.database import get_db_url
    from app.core.config import settings

    url = get_db_url()
    assert isinstance(url, str)
    assert len(url) > 0


def test_get_pool_status_no_engine():
    """get_pool_status() returns empty dict when engine is None."""
    import app.core.database as db_module
    from app.core.database import get_pool_status

    original_engine = db_module.engine
    db_module.engine = None

    result = get_pool_status()
    assert result == {}

    db_module.engine = original_engine


def test_get_pool_status_no_pool_attribute():
    """get_pool_status() returns empty dict when pool has no size attribute."""
    import app.core.database as db_module
    from app.core.database import get_pool_status

    mock_engine = MagicMock()
    mock_pool = MagicMock(spec=[])  # No attributes at all
    mock_engine.pool = mock_pool

    original_engine = db_module.engine
    db_module.engine = mock_engine

    result = get_pool_status()
    assert result == {}

    db_module.engine = original_engine


def test_get_pool_status_with_pool():
    """get_pool_status() returns pool statistics when available."""
    import app.core.database as db_module
    from app.core.database import get_pool_status

    mock_pool = MagicMock()
    mock_pool.size = MagicMock(return_value=10)
    mock_pool._max_overflow = 5
    mock_pool.checkedout = MagicMock(return_value=3)
    mock_pool.checkedin = MagicMock(return_value=7)
    mock_pool.overflow = MagicMock(return_value=0)

    mock_engine = MagicMock()
    mock_engine.pool = mock_pool

    original_engine = db_module.engine
    db_module.engine = mock_engine

    result = get_pool_status()
    assert result["pool_size"] == 10
    assert result["checked_out"] == 3
    assert result["checked_in"] == 7
    assert "pool_utilization" in result
    assert "near_capacity" in result

    db_module.engine = original_engine


def test_get_pool_status_near_capacity():
    """get_pool_status() logs warning when utilization >= 80%."""
    import app.core.database as db_module
    from app.core.database import get_pool_status

    mock_pool = MagicMock()
    mock_pool.size = MagicMock(return_value=10)
    mock_pool._max_overflow = 0
    mock_pool.checkedout = MagicMock(return_value=9)  # 90% utilization
    mock_pool.checkedin = MagicMock(return_value=1)
    mock_pool.overflow = MagicMock(return_value=0)

    mock_engine = MagicMock()
    mock_engine.pool = mock_pool

    original_engine = db_module.engine
    db_module.engine = mock_engine

    result = get_pool_status()
    assert result["near_capacity"]
    assert result["pool_utilization"] >= 80.0

    db_module.engine = original_engine


@pytest.mark.asyncio
async def test_get_db_raises_when_not_initialized():
    """get_db() raises RuntimeError when DB not initialized."""
    import app.core.database as db_module
    from app.core.database import get_db

    original = db_module.async_session_maker
    db_module.async_session_maker = None

    with pytest.raises(RuntimeError, match="Database not initialized"):
        async for _ in get_db():
            pass

    db_module.async_session_maker = original


@pytest.mark.asyncio
async def test_close_db_no_engine():
    """close_db() does nothing when engine is None."""
    import app.core.database as db_module
    from app.core.database import close_db

    original_engine = db_module.engine
    db_module.engine = None

    await close_db()  # Should not raise

    db_module.engine = original_engine


@pytest.mark.asyncio
async def test_close_db_with_engine():
    """close_db() calls engine.dispose()."""
    import app.core.database as db_module
    from app.core.database import close_db

    mock_engine = AsyncMock()
    mock_engine.dispose = AsyncMock()

    original_engine = db_module.engine
    db_module.engine = mock_engine

    await close_db()
    mock_engine.dispose.assert_awaited_once()

    db_module.engine = original_engine


@pytest.mark.asyncio
async def test_close_db_error_no_raise():
    """close_db() doesn't raise on engine.dispose() failure."""
    import app.core.database as db_module
    from app.core.database import close_db

    mock_engine = AsyncMock()
    mock_engine.dispose = AsyncMock(side_effect=Exception("Connection error"))

    original_engine = db_module.engine
    db_module.engine = mock_engine

    await close_db()  # Should not raise

    db_module.engine = original_engine
