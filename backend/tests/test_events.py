"""Tests for EventBus — publish/subscribe and dispatch logic."""
import asyncio
import json
from datetime import datetime
from unittest.mock import AsyncMock, patch

import pytest

from app.events.event_bus import EventBus, EventType, CHANNEL_PREFIX


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_publish_and_subscribe():
    """subscribe registers handler; publish sends an event through Redis."""
    bus = EventBus()
    handler = AsyncMock()
    bus.subscribe(EventType.BOOKING_CREATED, handler)

    # Mock Redis to capture the publish call
    mock_redis = AsyncMock()
    mock_redis.publish = AsyncMock(return_value=1)

    with patch.object(bus, "_get_publisher", return_value=mock_redis):
        event_id = await bus.publish(EventType.BOOKING_CREATED, {"booking_id": "123"})

    assert event_id  # non-empty UUID string
    mock_redis.publish.assert_called_once()
    channel_arg = mock_redis.publish.call_args[0][0]
    assert channel_arg == f"{CHANNEL_PREFIX}booking.created"

    payload = json.loads(mock_redis.publish.call_args[0][1])
    assert payload["data"]["booking_id"] == "123"


@pytest.mark.asyncio
async def test_handler_receives_correct_data():
    """Dispatching a raw message invokes the handler with the envelope."""
    bus = EventBus()
    received = []

    async def capture(envelope: dict):
        received.append(envelope)

    bus.subscribe(EventType.PAYMENT_COMPLETED, capture)

    envelope = {
        "event_id": "evt-001",
        "event_type": "payment.completed",
        "timestamp": datetime.utcnow().isoformat(),
        "data": {"amount": 5000, "currency": "KES"},
    }
    await bus._dispatch(json.dumps(envelope))

    assert len(received) == 1
    assert received[0]["data"]["amount"] == 5000
    assert received[0]["event_id"] == "evt-001"


@pytest.mark.asyncio
async def test_multiple_handlers_same_event():
    """Multiple handlers registered for the same event all get called."""
    bus = EventBus()
    handler1 = AsyncMock()
    handler2 = AsyncMock()
    bus.subscribe(EventType.USER_REGISTERED, handler1)
    bus.subscribe(EventType.USER_REGISTERED, handler2)

    envelope = {
        "event_id": "evt-002",
        "event_type": "user.registered",
        "timestamp": datetime.utcnow().isoformat(),
        "data": {"user_id": "abc"},
    }
    await bus._dispatch(json.dumps(envelope))

    handler1.assert_called_once()
    handler2.assert_called_once()
    # Both received the same envelope
    assert handler1.call_args[0][0]["data"]["user_id"] == "abc"
    assert handler2.call_args[0][0]["data"]["user_id"] == "abc"


@pytest.mark.asyncio
async def test_event_contains_id_and_timestamp():
    """Published event envelope includes event_id and timestamp."""
    bus = EventBus()

    mock_redis = AsyncMock()
    mock_redis.publish = AsyncMock(return_value=1)

    with patch.object(bus, "_get_publisher", return_value=mock_redis):
        event_id = await bus.publish(EventType.WALLET_TOPUP, {"amount": 1000})

    payload = json.loads(mock_redis.publish.call_args[0][1])
    assert "event_id" in payload
    assert payload["event_id"] == event_id
    assert "timestamp" in payload
    # Timestamp should be parseable
    ts = datetime.fromisoformat(payload["timestamp"].replace("Z", "+00:00"))
    assert isinstance(ts, datetime)
    assert payload["event_type"] == "wallet.topup"
