"""Event-bus handlers that push real-time updates over WebSocket.

These handlers are registered on the application event bus during startup.
When a booking or notification event fires, the corresponding WebSocket
push function is called so connected clients receive the update instantly.
"""

import logging

from app.events.event_bus import EventBus, EventType

logger = logging.getLogger(__name__)


async def _on_booking_created(envelope: dict) -> None:
    from app.websocket.bookings import push_booking_update
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    if booking_id:
        await push_booking_update(booking_id, {
            "status": "pending",
            "event": "booking_created",
            **data,
        })

    if user_id:
        await push_notification_to_user(user_id, {
            "title": "Booking Created",
            "message": f"Your booking {data.get('booking_reference', booking_id)} has been created.",
            "notification_type": "booking",
            "action_url": f"/bookings/{booking_id}",
        })


async def _on_booking_confirmed(envelope: dict) -> None:
    from app.websocket.bookings import push_booking_update
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    if booking_id:
        await push_booking_update(booking_id, {
            "status": "confirmed",
            "event": "booking_confirmed",
            **data,
        })

    if user_id:
        await push_notification_to_user(user_id, {
            "title": "Booking Confirmed",
            "message": f"Your booking {data.get('booking_reference', booking_id)} has been confirmed!",
            "notification_type": "booking",
            "action_url": f"/bookings/{booking_id}",
        })


async def _on_booking_cancelled(envelope: dict) -> None:
    from app.websocket.bookings import push_booking_update
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    if booking_id:
        await push_booking_update(booking_id, {
            "status": "cancelled",
            "event": "booking_cancelled",
            **data,
        })

    if user_id:
        await push_notification_to_user(user_id, {
            "title": "Booking Cancelled",
            "message": f"Your booking {data.get('booking_reference', booking_id)} has been cancelled.",
            "notification_type": "booking",
            "action_url": f"/bookings/{booking_id}",
        })


async def _on_payment_completed(envelope: dict) -> None:
    from app.websocket.bookings import push_booking_update
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    if booking_id:
        await push_booking_update(booking_id, {
            "event": "payment_completed",
            **data,
        })

    if user_id:
        amount = data.get("amount", "")
        currency = data.get("currency", "USD")
        await push_notification_to_user(user_id, {
            "title": "Payment Confirmed",
            "message": f"Your payment of {currency} {amount} has been processed successfully.",
            "notification_type": "payment",
            "action_url": f"/bookings/{booking_id}" if booking_id else None,
        })


async def _on_payment_failed(envelope: dict) -> None:
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    user_id = data.get("user_id")

    if user_id:
        await push_notification_to_user(user_id, {
            "title": "Payment Failed",
            "message": "Your payment could not be processed. Please try again or use a different payment method.",
            "notification_type": "payment",
        })


async def _on_payment_refunded(envelope: dict) -> None:
    from app.websocket.bookings import push_booking_update
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    if booking_id:
        await push_booking_update(booking_id, {
            "event": "payment_refunded",
            "status": "refunded",
            **data,
        })

    if user_id:
        amount = data.get("amount", "")
        currency = data.get("currency", "USD")
        await push_notification_to_user(user_id, {
            "title": "Refund Processed",
            "message": f"A refund of {currency} {amount} has been issued to your account.",
            "notification_type": "payment",
        })


async def _on_notification_sent(envelope: dict) -> None:
    """When NotificationService creates an in-app notification, push it over WS."""
    from app.websocket.notifications import push_notification_to_user

    data = envelope.get("data", {})
    user_id = data.get("user_id")

    if user_id:
        await push_notification_to_user(user_id, {
            "title": data.get("title", ""),
            "message": data.get("message", ""),
            "notification_type": data.get("notification_type", "info"),
            "action_url": data.get("action_url"),
            "notification_id": data.get("notification_id"),
        })


def register_websocket_event_handlers(bus: EventBus) -> None:
    """Register all WebSocket-related event handlers on the event bus."""
    bus.subscribe(EventType.BOOKING_CREATED, _on_booking_created)
    bus.subscribe(EventType.BOOKING_CONFIRMED, _on_booking_confirmed)
    bus.subscribe(EventType.BOOKING_CANCELLED, _on_booking_cancelled)
    bus.subscribe(EventType.PAYMENT_COMPLETED, _on_payment_completed)
    bus.subscribe(EventType.PAYMENT_FAILED, _on_payment_failed)
    bus.subscribe(EventType.PAYMENT_REFUNDED, _on_payment_refunded)
    bus.subscribe(EventType.NOTIFICATION_SENT, _on_notification_sent)

    logger.info("WebSocket event handlers registered (7 handlers)")
