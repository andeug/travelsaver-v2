"""EventBus implementation using Redis pub/sub for asynchronous event processing."""

import asyncio
import json
import logging
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Callable, Coroutine

import redis.asyncio as redis

from app.core.config import settings

logger = logging.getLogger(__name__)


class EventType(str, Enum):
    """All supported event types in the TravelSaver platform."""

    # Booking events
    BOOKING_CREATED = "booking.created"
    BOOKING_CONFIRMED = "booking.confirmed"
    BOOKING_CANCELLED = "booking.cancelled"

    # Payment events
    PAYMENT_COMPLETED = "payment.completed"
    PAYMENT_FAILED = "payment.failed"
    PAYMENT_REFUNDED = "payment.refunded"

    # User events
    USER_REGISTERED = "user.registered"
    USER_TIER_CHANGED = "user.tier_changed"

    # Wallet events
    WALLET_TOPUP = "wallet.topup"
    WALLET_TRANSFER = "wallet.transfer"

    # Savings events
    SAVINGS_GOAL_CREATED = "savings.goal_created"
    SAVINGS_GOAL_COMPLETED = "savings.goal_completed"

    # Notification events
    NOTIFICATION_SENT = "notification.sent"

    # Chat events
    CHAT_MESSAGE_RECEIVED = "chat.message_received"


# The Redis channel prefix for all TravelSaver events
CHANNEL_PREFIX = "travelsaver:events:"

# Handler type alias
EventHandler = Callable[[dict], Coroutine[Any, Any, None]]


class EventBus:
    """
    Async event bus backed by Redis pub/sub.

    Usage:
        bus = EventBus()
        bus.subscribe(EventType.BOOKING_CREATED, on_booking_created)
        await bus.start_listening()   # call once during app startup
        await bus.publish(EventType.BOOKING_CREATED, {"booking_id": "..."})
    """

    def __init__(self) -> None:
        self._handlers: dict[str, list[EventHandler]] = {}
        self._publisher: redis.Redis | None = None
        self._subscriber: redis.Redis | None = None
        self._pubsub: redis.client.PubSub | None = None
        self._listener_task: asyncio.Task | None = None
        self._running = False

    # ------------------------------------------------------------------
    # Connection helpers
    # ------------------------------------------------------------------

    async def _get_publisher(self) -> redis.Redis:
        if self._publisher is None:
            self._publisher = redis.from_url(
                settings.REDIS_URL, decode_responses=True
            )
        return self._publisher

    async def _get_subscriber(self) -> redis.Redis:
        if self._subscriber is None:
            self._subscriber = redis.from_url(
                settings.REDIS_URL, decode_responses=True
            )
        return self._subscriber

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def subscribe(self, event_type: EventType | str, handler: EventHandler) -> None:
        """Register *handler* to be called whenever *event_type* is published."""
        key = event_type.value if isinstance(event_type, EventType) else event_type
        self._handlers.setdefault(key, []).append(handler)
        logger.debug("Handler %s subscribed to %s", handler.__name__, key)

    async def publish(self, event_type: EventType | str, data: dict) -> str:
        """
        Publish an event to the Redis channel.

        Returns the generated ``event_id``.
        """
        key = event_type.value if isinstance(event_type, EventType) else event_type
        event_id = str(uuid.uuid4())

        envelope = {
            "event_id": event_id,
            "event_type": key,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "data": data,
        }

        channel = f"{CHANNEL_PREFIX}{key}"
        publisher = await self._get_publisher()

        try:
            await publisher.publish(channel, json.dumps(envelope))
            logger.info(
                "Published event %s (id=%s) to channel %s",
                key, event_id, channel,
            )
        except Exception:
            logger.exception("Failed to publish event %s", key)
            raise

        return event_id

    async def start_listening(self) -> None:
        """Start the background listener task that dispatches incoming events."""
        if self._running:
            logger.warning("Event bus listener is already running")
            return

        subscriber = await self._get_subscriber()
        self._pubsub = subscriber.pubsub()

        # Build the list of channels from registered handlers
        channels = [f"{CHANNEL_PREFIX}{key}" for key in self._handlers]
        if not channels:
            logger.warning("No handlers registered — event listener not started")
            return

        await self._pubsub.subscribe(*channels)
        self._running = True
        self._listener_task = asyncio.create_task(self._listen_loop())
        logger.info(
            "Event bus listener started — subscribed to %d channel(s): %s",
            len(channels),
            ", ".join(channels),
        )

    async def stop(self) -> None:
        """Gracefully shut down the listener and close connections."""
        self._running = False

        if self._listener_task is not None:
            self._listener_task.cancel()
            try:
                await self._listener_task
            except asyncio.CancelledError:
                pass
            self._listener_task = None

        if self._pubsub is not None:
            await self._pubsub.unsubscribe()
            await self._pubsub.close()
            self._pubsub = None

        if self._subscriber is not None:
            await self._subscriber.close()
            self._subscriber = None

        if self._publisher is not None:
            await self._publisher.close()
            self._publisher = None

        logger.info("Event bus shut down")

    # ------------------------------------------------------------------
    # Internal listener loop
    # ------------------------------------------------------------------

    async def _listen_loop(self) -> None:
        """Continuously read from Redis pub/sub and dispatch to handlers."""
        try:
            while self._running:
                try:
                    message = await self._pubsub.get_message(
                        ignore_subscribe_messages=True, timeout=1.0
                    )
                    if message is None:
                        await asyncio.sleep(0.01)
                        continue

                    if message["type"] != "message":
                        continue

                    await self._dispatch(message["data"])
                except asyncio.CancelledError:
                    raise
                except Exception:
                    logger.exception("Error in event listener loop")
                    await asyncio.sleep(1)
        except asyncio.CancelledError:
            logger.info("Event listener loop cancelled")

    async def _dispatch(self, raw: str) -> None:
        """Deserialize a message and invoke all registered handlers."""
        try:
            envelope = json.loads(raw)
        except json.JSONDecodeError:
            logger.error("Received non-JSON event payload: %s", raw[:200])
            return

        event_type = envelope.get("event_type")
        event_id = envelope.get("event_id", "unknown")

        handlers = self._handlers.get(event_type, [])
        if not handlers:
            logger.debug("No handlers for event type %s", event_type)
            return

        logger.info(
            "Dispatching event %s (id=%s) to %d handler(s)",
            event_type, event_id, len(handlers),
        )

        for handler in handlers:
            try:
                await handler(envelope)
            except Exception:
                logger.exception(
                    "Handler %s failed for event %s (id=%s)",
                    handler.__name__, event_type, event_id,
                )


# ---------------------------------------------------------------------------
# Module-level singleton used across the application
# ---------------------------------------------------------------------------

event_bus = EventBus()
