"""Redis connection manager for caching and real-time features."""
import redis.asyncio as redis
from app.core.config import settings

redis_client = redis.from_url(settings.REDIS_URL, decode_responses=True)


async def get_redis():
    return redis_client


async def cache_set(key: str, value: str, ttl: int = None):
    await redis_client.set(key, value, ex=ttl or settings.REDIS_CACHE_TTL)


async def cache_get(key: str) -> str | None:
    return await redis_client.get(key)


async def cache_delete(key: str):
    await redis_client.delete(key)


async def cache_delete_pattern(pattern: str):
    """Delete all keys matching a glob pattern (e.g. 'destinations:*')."""
    cursor = "0"
    while cursor:
        cursor, keys = await redis_client.scan(cursor=cursor, match=pattern, count=100)
        if keys:
            await redis_client.delete(*keys)
        if cursor == 0 or cursor == "0":
            break


async def publish_event(channel: str, message: str):
    await redis_client.publish(channel, message)
