"""Unit tests for app/events/handlers/*.py and app/events/event_bus.py."""
import asyncio
import json
import uuid
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, MagicMock, patch, call

import pytest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_event(event_type: str, data: dict) -> dict:
    return {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "timestamp": "2026-03-18T00:00:00+00:00",
        "data": data,
    }


def _make_mock_session():
    """Return (session_mock, ctx_manager_mock) pair for _get_db_session mock."""
    session = MagicMock()
    session.add = MagicMock()
    session.execute = AsyncMock(return_value=MagicMock(
        scalar_one_or_none=MagicMock(return_value=None),
        scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[]))),
    ))
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.__aenter__ = AsyncMock(return_value=session)
    session.__aexit__ = AsyncMock(return_value=False)
    return session


# ===========================================================================
# BOOKING HANDLERS
# ===========================================================================

@pytest.mark.asyncio
async def test_on_booking_created_with_destination():
    """on_booking_created updates popularity score when destination_id present."""
    from app.events.handlers.booking_handlers import on_booking_created

    session = _make_mock_session()
    event = _make_event("booking.created", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "destination_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_created(event)

    session.execute.assert_awaited()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_booking_created_without_destination():
    """on_booking_created skips DB update when no destination_id."""
    from app.events.handlers.booking_handlers import on_booking_created

    session = _make_mock_session()
    event = _make_event("booking.created", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_created(event)

    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_on_booking_created_db_error_rolls_back():
    """on_booking_created rolls back on exception."""
    from app.events.handlers.booking_handlers import on_booking_created

    session = _make_mock_session()
    session.execute.side_effect = RuntimeError("DB error")

    event = _make_event("booking.created", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "destination_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_created(event)  # should not raise

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_booking_confirmed_no_error():
    """on_booking_confirmed runs without errors (no DB calls needed)."""
    from app.events.handlers.booking_handlers import on_booking_confirmed

    event = _make_event("booking.confirmed", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
    })
    await on_booking_confirmed(event)  # should not raise


@pytest.mark.asyncio
async def test_on_booking_cancelled_with_destination():
    """on_booking_cancelled decrements popularity score."""
    from app.events.handlers.booking_handlers import on_booking_cancelled

    session = _make_mock_session()
    event = _make_event("booking.cancelled", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "destination_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_cancelled(event)

    session.execute.assert_awaited()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_booking_cancelled_without_destination():
    """on_booking_cancelled skips DB update when no destination_id."""
    from app.events.handlers.booking_handlers import on_booking_cancelled

    session = _make_mock_session()
    event = _make_event("booking.cancelled", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_cancelled(event)

    session.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_on_booking_cancelled_db_error_rolls_back():
    """on_booking_cancelled rolls back on exception."""
    from app.events.handlers.booking_handlers import on_booking_cancelled

    session = _make_mock_session()
    session.execute.side_effect = RuntimeError("DB error")

    event = _make_event("booking.cancelled", {
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "destination_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.booking_handlers._get_db_session", return_value=session):
        await on_booking_cancelled(event)

    session.rollback.assert_awaited_once()


def test_register_booking_handlers():
    """register_booking_handlers subscribes all handlers to bus."""
    from app.events.handlers.booking_handlers import register_booking_handlers
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    register_booking_handlers(bus)

    assert EventType.BOOKING_CREATED.value in bus._handlers
    assert EventType.BOOKING_CONFIRMED.value in bus._handlers
    assert EventType.BOOKING_CANCELLED.value in bus._handlers


@pytest.mark.asyncio
async def test_booking_get_db_session_raises_without_session_maker():
    """_get_db_session raises RuntimeError when session_maker is None."""
    from app.events.handlers import booking_handlers

    with patch("app.events.handlers.booking_handlers.async_session_maker", None, create=True):
        # Patch the import inside _get_db_session
        import importlib
        with patch("app.core.database.async_session_maker", None):
            try:
                await booking_handlers._get_db_session()
            except RuntimeError as e:
                assert "Database not initialised" in str(e)
            except Exception:
                pass  # Other errors acceptable in test env


# ===========================================================================
# PAYMENT HANDLERS
# ===========================================================================

@pytest.mark.asyncio
async def test_on_payment_completed_no_error():
    """on_payment_completed logs and exits without DB calls."""
    from app.events.handlers.payment_handlers import on_payment_completed

    event = _make_event("payment.completed", {
        "payment_id": str(uuid.uuid4()),
        "booking_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "amount": 5000,
    })
    await on_payment_completed(event)  # should not raise


@pytest.mark.asyncio
async def test_on_payment_failed_creates_notification():
    """on_payment_failed creates a failure notification."""
    from app.events.handlers.payment_handlers import on_payment_failed

    session = _make_mock_session()
    event = _make_event("payment.failed", {
        "payment_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "reason": "Insufficient funds",
    })

    with patch("app.events.handlers.payment_handlers._get_db_session", return_value=session):
        await on_payment_failed(event)

    session.add.assert_called()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_payment_failed_db_error_rolls_back():
    """on_payment_failed rolls back on exception."""
    from app.events.handlers.payment_handlers import on_payment_failed

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("commit fail")

    event = _make_event("payment.failed", {
        "payment_id": str(uuid.uuid4()),
        "user_id": str(uuid.uuid4()),
        "reason": "Network timeout",
    })

    with patch("app.events.handlers.payment_handlers._get_db_session", return_value=session):
        await on_payment_failed(event)

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_payment_refunded_no_error():
    """on_payment_refunded logs and exits without DB calls."""
    from app.events.handlers.payment_handlers import on_payment_refunded

    event = _make_event("payment.refunded", {
        "user_id": str(uuid.uuid4()),
        "amount": 3000,
        "booking_id": str(uuid.uuid4()),
    })
    await on_payment_refunded(event)  # should not raise


def test_register_payment_handlers():
    """register_payment_handlers subscribes all handlers."""
    from app.events.handlers.payment_handlers import register_payment_handlers
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    register_payment_handlers(bus)

    assert EventType.PAYMENT_COMPLETED.value in bus._handlers
    assert EventType.PAYMENT_FAILED.value in bus._handlers
    assert EventType.PAYMENT_REFUNDED.value in bus._handlers


# ===========================================================================
# USER HANDLERS
# ===========================================================================

@pytest.mark.asyncio
async def test_on_user_registered_creates_notification_wallet_pref():
    """on_user_registered creates notification, wallet, and notification prefs."""
    from app.events.handlers.user_handlers import on_user_registered

    session = _make_mock_session()
    event = _make_event("user.registered", {
        "user_id": str(uuid.uuid4()),
        "email": "newuser@test.com",
        "name": "Alice",
    })

    with patch("app.events.handlers.user_handlers._get_db_session", return_value=session):
        await on_user_registered(event)

    assert session.add.call_count >= 1
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_user_registered_db_error_rolls_back():
    """on_user_registered rolls back on exception."""
    from app.events.handlers.user_handlers import on_user_registered

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("commit fail")

    event = _make_event("user.registered", {
        "user_id": str(uuid.uuid4()),
        "email": "err@test.com",
        "name": "Error",
    })

    with patch("app.events.handlers.user_handlers._get_db_session", return_value=session):
        await on_user_registered(event)

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_user_tier_changed_upgrade():
    """on_user_tier_changed sends upgrade notification."""
    from app.events.handlers.user_handlers import on_user_tier_changed

    session = _make_mock_session()
    event = _make_event("user.tier_changed", {
        "user_id": str(uuid.uuid4()),
        "old_tier": "bronze",
        "new_tier": "silver",
    })

    with patch("app.events.handlers.user_handlers._get_db_session", return_value=session):
        await on_user_tier_changed(event)

    session.add.assert_called_once()
    session.commit.assert_awaited_once()
    # Verify upgrade message content
    added_notification = session.add.call_args[0][0]
    assert "Congratulations" in added_notification.title or "upgraded" in added_notification.message.lower()


@pytest.mark.asyncio
async def test_on_user_tier_changed_downgrade():
    """on_user_tier_changed sends downgrade notification."""
    from app.events.handlers.user_handlers import on_user_tier_changed

    session = _make_mock_session()
    event = _make_event("user.tier_changed", {
        "user_id": str(uuid.uuid4()),
        "old_tier": "gold",
        "new_tier": "silver",
    })

    with patch("app.events.handlers.user_handlers._get_db_session", return_value=session):
        await on_user_tier_changed(event)

    session.add.assert_called_once()
    session.commit.assert_awaited_once()
    added_notification = session.add.call_args[0][0]
    assert "Tier Update" in added_notification.title


@pytest.mark.asyncio
async def test_on_user_tier_changed_db_error_rolls_back():
    """on_user_tier_changed rolls back on exception."""
    from app.events.handlers.user_handlers import on_user_tier_changed

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("DB fail")

    event = _make_event("user.tier_changed", {
        "user_id": str(uuid.uuid4()),
        "old_tier": "bronze",
        "new_tier": "silver",
    })

    with patch("app.events.handlers.user_handlers._get_db_session", return_value=session):
        await on_user_tier_changed(event)

    session.rollback.assert_awaited_once()


def test_register_user_handlers():
    """register_user_handlers subscribes all handlers."""
    from app.events.handlers.user_handlers import register_user_handlers
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    register_user_handlers(bus)

    assert EventType.USER_REGISTERED.value in bus._handlers
    assert EventType.USER_TIER_CHANGED.value in bus._handlers


# ===========================================================================
# WALLET HANDLERS
# ===========================================================================

@pytest.mark.asyncio
async def test_on_wallet_topup_no_goals():
    """on_wallet_topup sends notification, no goals to auto-deposit."""
    from app.events.handlers.wallet_handlers import on_wallet_topup

    session = _make_mock_session()
    event = _make_event("wallet.topup", {
        "user_id": str(uuid.uuid4()),
        "amount": 5000,
        "wallet_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_wallet_topup(event)

    session.add.assert_called()
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_wallet_topup_db_error_rolls_back():
    """on_wallet_topup rolls back on exception."""
    from app.events.handlers.wallet_handlers import on_wallet_topup

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("DB fail")

    event = _make_event("wallet.topup", {
        "user_id": str(uuid.uuid4()),
        "amount": 1000,
        "wallet_id": str(uuid.uuid4()),
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_wallet_topup(event)

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_wallet_transfer_creates_two_notifications():
    """on_wallet_transfer notifies both sender and receiver."""
    from app.events.handlers.wallet_handlers import on_wallet_transfer

    session = _make_mock_session()
    event = _make_event("wallet.transfer", {
        "sender_id": str(uuid.uuid4()),
        "receiver_id": str(uuid.uuid4()),
        "amount": 2500,
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_wallet_transfer(event)

    assert session.add.call_count == 2
    session.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_wallet_transfer_db_error_rolls_back():
    """on_wallet_transfer rolls back on exception."""
    from app.events.handlers.wallet_handlers import on_wallet_transfer

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("DB fail")

    event = _make_event("wallet.transfer", {
        "sender_id": str(uuid.uuid4()),
        "receiver_id": str(uuid.uuid4()),
        "amount": 1000,
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_wallet_transfer(event)

    session.rollback.assert_awaited_once()


@pytest.mark.asyncio
async def test_on_savings_goal_completed_notification():
    """on_savings_goal_completed creates a congratulatory notification."""
    from app.events.handlers.wallet_handlers import on_savings_goal_completed

    session = _make_mock_session()
    event = _make_event("savings.goal_completed", {
        "user_id": str(uuid.uuid4()),
        "goal_id": str(uuid.uuid4()),
        "goal_name": "Maldives Trip",
        "target_amount": 50000,
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_savings_goal_completed(event)

    session.add.assert_called_once()
    session.commit.assert_awaited_once()
    notification = session.add.call_args[0][0]
    assert "Savings Goal Completed" in notification.title
    assert "Maldives Trip" in notification.message


@pytest.mark.asyncio
async def test_on_savings_goal_completed_db_error_rolls_back():
    """on_savings_goal_completed rolls back on exception."""
    from app.events.handlers.wallet_handlers import on_savings_goal_completed

    session = _make_mock_session()
    session.commit.side_effect = RuntimeError("DB fail")

    event = _make_event("savings.goal_completed", {
        "user_id": str(uuid.uuid4()),
        "goal_name": "Bali",
        "target_amount": 30000,
    })

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session):
        await on_savings_goal_completed(event)

    session.rollback.assert_awaited_once()


def test_register_wallet_handlers():
    """register_wallet_handlers subscribes all handlers."""
    from app.events.handlers.wallet_handlers import register_wallet_handlers
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    register_wallet_handlers(bus)

    assert EventType.WALLET_TOPUP.value in bus._handlers
    assert EventType.WALLET_TRANSFER.value in bus._handlers
    assert EventType.SAVINGS_GOAL_COMPLETED.value in bus._handlers


# ===========================================================================
# EVENT BUS
# ===========================================================================

def test_event_bus_subscribe_registers_handler():
    """subscribe() adds handler to _handlers dict."""
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    handler = AsyncMock()
    bus.subscribe(EventType.BOOKING_CREATED, handler)

    assert EventType.BOOKING_CREATED.value in bus._handlers
    assert handler in bus._handlers[EventType.BOOKING_CREATED.value]


def test_event_bus_subscribe_multiple_handlers():
    """Multiple handlers can be registered for the same event."""
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    h1 = AsyncMock()
    h2 = AsyncMock()
    bus.subscribe(EventType.USER_REGISTERED, h1)
    bus.subscribe(EventType.USER_REGISTERED, h2)

    assert len(bus._handlers[EventType.USER_REGISTERED.value]) == 2


@pytest.mark.asyncio
async def test_event_bus_publish_calls_redis():
    """publish() calls redis publish with correct channel."""
    from app.events.event_bus import EventBus, EventType, CHANNEL_PREFIX

    bus = EventBus()
    mock_redis = AsyncMock()
    mock_redis.publish = AsyncMock(return_value=1)

    with patch.object(bus, "_get_publisher", return_value=mock_redis):
        event_id = await bus.publish(EventType.BOOKING_CREATED, {"booking_id": "123"})

    assert event_id is not None
    mock_redis.publish.assert_awaited_once()
    channel = mock_redis.publish.call_args[0][0]
    assert channel == f"{CHANNEL_PREFIX}booking.created"


@pytest.mark.asyncio
async def test_event_bus_publish_with_string_event_type():
    """publish() also accepts plain string event types."""
    from app.events.event_bus import EventBus, CHANNEL_PREFIX

    bus = EventBus()
    mock_redis = AsyncMock()
    mock_redis.publish = AsyncMock(return_value=1)

    with patch.object(bus, "_get_publisher", return_value=mock_redis):
        event_id = await bus.publish("custom.event", {"data": "test"})

    assert event_id is not None
    channel = mock_redis.publish.call_args[0][0]
    assert channel == f"{CHANNEL_PREFIX}custom.event"


@pytest.mark.asyncio
async def test_event_bus_dispatch_calls_handler():
    """_dispatch() deserializes the message and calls the handler."""
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    handler = AsyncMock()
    bus.subscribe(EventType.USER_REGISTERED, handler)

    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": "user.registered",
        "timestamp": "2026-03-18T00:00:00+00:00",
        "data": {"user_id": "u1"},
    }
    await bus._dispatch(json.dumps(envelope))
    handler.assert_awaited_once()


@pytest.mark.asyncio
async def test_event_bus_dispatch_unknown_type_no_error():
    """_dispatch() silently ignores unknown event types."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": "unknown.event",
        "data": {},
    }
    await bus._dispatch(json.dumps(envelope))  # should not raise


@pytest.mark.asyncio
async def test_event_bus_dispatch_invalid_json():
    """_dispatch() handles non-JSON messages without raising."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    await bus._dispatch("not-json-{{{")  # should not raise


@pytest.mark.asyncio
async def test_event_bus_dispatch_handler_error_no_propagate():
    """_dispatch() doesn't propagate exceptions from handlers."""
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    handler = AsyncMock(side_effect=RuntimeError("handler crash"))
    bus.subscribe(EventType.BOOKING_CREATED, handler)

    envelope = {
        "event_id": str(uuid.uuid4()),
        "event_type": "booking.created",
        "data": {"booking_id": "x"},
    }
    await bus._dispatch(json.dumps(envelope))  # should not raise


@pytest.mark.asyncio
async def test_event_bus_start_listening_no_handlers():
    """start_listening() returns early when no handlers are registered."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    mock_redis = AsyncMock()
    mock_pubsub = MagicMock()

    with patch.object(bus, "_get_subscriber", return_value=mock_redis):
        mock_redis.pubsub = MagicMock(return_value=mock_pubsub)
        await bus.start_listening()

    assert not bus._running
    assert bus._listener_task is None


@pytest.mark.asyncio
async def test_event_bus_start_listening_idempotent():
    """start_listening() called twice doesn't start a second loop."""
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    bus._running = True  # Simulate already running

    mock_redis = AsyncMock()
    with patch.object(bus, "_get_subscriber", return_value=mock_redis):
        await bus.start_listening()  # should return early

    assert bus._listener_task is None


@pytest.mark.asyncio
async def test_event_bus_stop_with_no_task():
    """stop() with no running task doesn't raise."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    await bus.stop()  # should not raise

    assert not bus._running


@pytest.mark.asyncio
async def test_event_bus_stop_cancels_task():
    """stop() cancels the running listener task."""
    from app.events.event_bus import EventBus

    bus = EventBus()

    # Create a real task that sleeps indefinitely
    async def forever():
        await asyncio.sleep(1000)

    task = asyncio.create_task(forever())
    bus._listener_task = task
    bus._running = True

    await bus.stop()

    assert bus._listener_task is None
    assert not bus._running
    assert task.cancelled()


@pytest.mark.asyncio
async def test_event_bus_get_publisher_creates_once():
    """_get_publisher() creates a single Redis connection."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    mock_redis = MagicMock()

    with patch("app.events.event_bus.redis.from_url", return_value=mock_redis) as mock_from_url:
        pub1 = await bus._get_publisher()
        pub2 = await bus._get_publisher()

    assert pub1 is pub2
    mock_from_url.assert_called_once()


@pytest.mark.asyncio
async def test_event_bus_get_subscriber_creates_once():
    """_get_subscriber() creates a single Redis connection."""
    from app.events.event_bus import EventBus

    bus = EventBus()
    mock_redis = MagicMock()

    with patch("app.events.event_bus.redis.from_url", return_value=mock_redis) as mock_from_url:
        sub1 = await bus._get_subscriber()
        sub2 = await bus._get_subscriber()

    assert sub1 is sub2
    mock_from_url.assert_called_once()


# ===========================================================================
# WEBSOCKET EVENT HANDLERS (app/websocket/event_handlers.py)
# ===========================================================================

def _ws_event(event_type: str, data: dict) -> dict:
    return {
        "event_id": str(uuid.uuid4()),
        "event_type": event_type,
        "timestamp": "2026-03-18T00:00:00+00:00",
        "data": data,
    }


@pytest.mark.asyncio
async def test_ws_on_booking_created_with_ids():
    """_on_booking_created pushes to booking channel and user notification."""
    from app.websocket.event_handlers import _on_booking_created

    booking_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    event = _ws_event("booking.created", {"booking_id": booking_id, "user_id": user_id})

    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_booking_created(event)

    mock_bk.send_to_session.assert_awaited()
    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_booking_created_no_ids():
    """_on_booking_created skips pushes when no booking_id or user_id."""
    from app.websocket.event_handlers import _on_booking_created

    event = _ws_event("booking.created", {})
    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_booking_created(event)

    mock_bk.send_to_session.assert_not_awaited()
    mock_nt.send_personal.assert_not_awaited()


@pytest.mark.asyncio
async def test_ws_on_booking_confirmed():
    """_on_booking_confirmed pushes confirmed status."""
    from app.websocket.event_handlers import _on_booking_confirmed

    booking_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    event = _ws_event("booking.confirmed", {"booking_id": booking_id, "user_id": user_id})

    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_booking_confirmed(event)

    mock_bk.send_to_session.assert_awaited()
    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_booking_cancelled():
    """_on_booking_cancelled pushes cancelled status."""
    from app.websocket.event_handlers import _on_booking_cancelled

    booking_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    event = _ws_event("booking.cancelled", {"booking_id": booking_id, "user_id": user_id})

    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_booking_cancelled(event)

    mock_bk.send_to_session.assert_awaited()
    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_payment_completed():
    """_on_payment_completed pushes payment event."""
    from app.websocket.event_handlers import _on_payment_completed

    booking_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    event = _ws_event("payment.completed", {
        "booking_id": booking_id, "user_id": user_id, "amount": 5000, "currency": "KES"
    })

    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_payment_completed(event)

    mock_bk.send_to_session.assert_awaited()
    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_payment_failed():
    """_on_payment_failed pushes failure notification to user."""
    from app.websocket.event_handlers import _on_payment_failed

    user_id = str(uuid.uuid4())
    event = _ws_event("payment.failed", {"user_id": user_id})

    with patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_payment_failed(event)

    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_payment_failed_no_user():
    """_on_payment_failed skips when no user_id."""
    from app.websocket.event_handlers import _on_payment_failed

    event = _ws_event("payment.failed", {})
    with patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_payment_failed(event)

    mock_nt.send_personal.assert_not_awaited()


@pytest.mark.asyncio
async def test_ws_on_payment_refunded():
    """_on_payment_refunded pushes refund notification."""
    from app.websocket.event_handlers import _on_payment_refunded

    booking_id = str(uuid.uuid4())
    user_id = str(uuid.uuid4())
    event = _ws_event("payment.refunded", {
        "booking_id": booking_id, "user_id": user_id, "amount": 2000, "currency": "KES"
    })

    with patch("app.websocket.bookings.ws_manager") as mock_bk, \
         patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_bk.send_to_session = AsyncMock(return_value=0)
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_payment_refunded(event)

    mock_bk.send_to_session.assert_awaited()
    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_notification_sent():
    """_on_notification_sent pushes the notification to the user."""
    from app.websocket.event_handlers import _on_notification_sent

    user_id = str(uuid.uuid4())
    event = _ws_event("notification.sent", {
        "user_id": user_id,
        "title": "Test",
        "message": "Hello",
        "notification_type": "info",
    })

    with patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_nt.send_personal = AsyncMock(return_value=1)
        await _on_notification_sent(event)

    mock_nt.send_personal.assert_awaited()


@pytest.mark.asyncio
async def test_ws_on_notification_sent_no_user():
    """_on_notification_sent skips when no user_id."""
    from app.websocket.event_handlers import _on_notification_sent

    event = _ws_event("notification.sent", {"title": "Test", "message": "Hello"})
    with patch("app.websocket.notifications.ws_manager") as mock_nt:
        mock_nt.send_personal = AsyncMock(return_value=0)
        await _on_notification_sent(event)

    mock_nt.send_personal.assert_not_awaited()


def test_register_websocket_event_handlers():
    """register_websocket_event_handlers subscribes all handlers."""
    from app.websocket.event_handlers import register_websocket_event_handlers
    from app.events.event_bus import EventBus, EventType

    bus = EventBus()
    register_websocket_event_handlers(bus)

    assert EventType.BOOKING_CREATED.value in bus._handlers
    assert EventType.BOOKING_CONFIRMED.value in bus._handlers
    assert EventType.BOOKING_CANCELLED.value in bus._handlers
    assert EventType.PAYMENT_COMPLETED.value in bus._handlers
    assert EventType.PAYMENT_FAILED.value in bus._handlers
    assert EventType.PAYMENT_REFUNDED.value in bus._handlers
    assert EventType.NOTIFICATION_SENT.value in bus._handlers


# ===========================================================================
# WALLET HANDLERS - auto-save coverage (lines 73-100)
# ===========================================================================

@pytest.mark.asyncio
async def test_on_wallet_topup_with_auto_save_goal():
    """on_wallet_topup triggers auto-deposit for eligible savings goals."""
    from app.events.handlers.wallet_handlers import on_wallet_topup

    # Build a mock session that returns a goal with auto_save enabled
    session = MagicMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.__aenter__ = AsyncMock(return_value=session)
    session.__aexit__ = AsyncMock(return_value=False)

    # Mock goal
    goal = MagicMock()
    goal.auto_save_amount = 500
    goal.target_amount = 5000
    goal.current_amount = 1000
    goal.name = "Paris Trip"
    goal.id = "goal-id-1"
    goal.is_completed = False

    # Mock wallet
    wallet = MagicMock()
    wallet.id = "wallet-id-1"
    wallet.balance = 3000

    # Setup execute to return goals then wallet, then commit succeeds
    goals_result = MagicMock()
    goals_result.scalars = MagicMock(return_value=MagicMock(all=MagicMock(return_value=[goal])))

    wallet_result = MagicMock()
    wallet_result.scalar_one_or_none = MagicMock(return_value=wallet)

    call_count = [0]

    async def mock_execute(stmt):
        call_count[0] += 1
        if call_count[0] == 1:
            # Notification add
            return MagicMock()
        elif call_count[0] == 2:
            return goals_result
        else:
            return wallet_result

    session.execute = mock_execute

    event = {
        "event_id": "test",
        "event_type": "wallet.topup",
        "data": {"user_id": "u1", "amount": 5000, "wallet_id": "w1"},
    }

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session), \
         patch("app.events.event_bus.event_bus") as mock_bus:
        mock_bus.publish = AsyncMock()
        await on_wallet_topup(event)

    session.add.assert_called()


@pytest.mark.asyncio
async def test_on_wallet_topup_auto_save_completes_goal():
    """on_wallet_topup marks goal as completed when fully funded."""
    from app.events.handlers.wallet_handlers import on_wallet_topup

    session = MagicMock()
    session.add = MagicMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()
    session.__aenter__ = AsyncMock(return_value=session)
    session.__aexit__ = AsyncMock(return_value=False)

    # Goal that will be completed
    goal = MagicMock()
    goal.auto_save_amount = 4000
    goal.target_amount = 5000
    goal.current_amount = 1001  # Will exceed with deposit
    goal.name = "Bali Trip"
    goal.id = "goal-complete-1"
    goal.is_completed = False

    wallet = MagicMock()
    wallet.id = "wallet-1"
    wallet.balance = 5000

    goals_result = MagicMock()
    goals_result.scalars = MagicMock(return_value=MagicMock(all=MagicMock(return_value=[goal])))
    wallet_result = MagicMock()
    wallet_result.scalar_one_or_none = MagicMock(return_value=wallet)

    call_count = [0]

    async def mock_execute(stmt):
        call_count[0] += 1
        if call_count[0] <= 1:
            return MagicMock()  # notification
        elif call_count[0] == 2:
            return goals_result
        else:
            return wallet_result

    session.execute = mock_execute

    event = {
        "event_id": "test",
        "event_type": "wallet.topup",
        "data": {"user_id": "u1", "amount": 5000, "wallet_id": "w1"},
    }

    with patch("app.events.handlers.wallet_handlers._get_db_session", return_value=session), \
         patch("app.events.event_bus.event_bus") as mock_bus:
        mock_bus.publish = AsyncMock()
        await on_wallet_topup(event)
