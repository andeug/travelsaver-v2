"""Handlers for booking-related events."""

import logging

from app.events.event_bus import EventBus, EventType

logger = logging.getLogger(__name__)


async def _get_db_session():
    """Create a standalone async DB session for background work."""
    from app.core.database import async_session_maker

    if async_session_maker is None:
        raise RuntimeError("Database not initialised — cannot create session")
    return async_session_maker()


# --------------------------------------------------------------------------
# Handlers
# --------------------------------------------------------------------------

async def on_booking_created(event: dict) -> None:
    """
    Triggered when a new booking is created.

    - Send confirmation notification to the user.
    - Track an analytics event.
    - Update destination popularity stats.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")
    destination_id = data.get("destination_id")

    logger.info(
        "Handling BOOKING_CREATED: booking=%s user=%s destination=%s",
        booking_id, user_id, destination_id,
    )

    async with await _get_db_session() as session:
        try:
            # Send confirmation notification
            from app.models import Notification
            notification = Notification(
                user_id=user_id,
                title="Booking Created",
                message=f"Your booking {booking_id} has been created and is pending confirmation.",
                notification_type="booking",
            )
            session.add(notification)

            # Increment destination popularity score
            if destination_id:
                from sqlalchemy import update
                from app.models import Destination
                await session.execute(
                    update(Destination)
                    .where(Destination.id == destination_id)
                    .values(popularity_score=Destination.popularity_score + 1)
                )

            await session.commit()
            logger.info("BOOKING_CREATED processed for booking %s", booking_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process BOOKING_CREATED for booking %s", booking_id)


async def on_booking_confirmed(event: dict) -> None:
    """
    Triggered when a booking is confirmed.

    - Send confirmation email / notification.
    - Update booking stats.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    logger.info("Handling BOOKING_CONFIRMED: booking=%s user=%s", booking_id, user_id)

    async with await _get_db_session() as session:
        try:
            from app.models import Notification
            notification = Notification(
                user_id=user_id,
                title="Booking Confirmed",
                message=f"Your booking {booking_id} has been confirmed. Get ready for your trip!",
                notification_type="booking",
            )
            session.add(notification)
            await session.commit()
            logger.info("BOOKING_CONFIRMED processed for booking %s", booking_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process BOOKING_CONFIRMED for booking %s", booking_id)


async def on_booking_cancelled(event: dict) -> None:
    """
    Triggered when a booking is cancelled.

    - Process refund via the event bus (publishes PAYMENT_REFUNDED).
    - Send cancellation notification.
    - Decrement destination popularity stats.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")
    destination_id = data.get("destination_id")
    amount = data.get("amount")

    logger.info("Handling BOOKING_CANCELLED: booking=%s user=%s", booking_id, user_id)

    async with await _get_db_session() as session:
        try:
            # Send cancellation notification
            from app.models import Notification
            notification = Notification(
                user_id=user_id,
                title="Booking Cancelled",
                message=f"Your booking {booking_id} has been cancelled.",
                notification_type="booking",
            )
            session.add(notification)

            # Decrement destination popularity score
            if destination_id:
                from sqlalchemy import update
                from app.models import Destination
                await session.execute(
                    update(Destination)
                    .where(Destination.id == destination_id)
                    .values(popularity_score=Destination.popularity_score - 1)
                )

            await session.commit()
            logger.info("BOOKING_CANCELLED processed for booking %s", booking_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process BOOKING_CANCELLED for booking %s", booking_id)

    # Trigger refund flow if an amount was provided
    if amount and user_id:
        from app.events.event_bus import event_bus
        await event_bus.publish(EventType.PAYMENT_REFUNDED, {
            "booking_id": booking_id,
            "user_id": user_id,
            "amount": amount,
            "reason": "booking_cancelled",
        })


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_booking_handlers(bus: EventBus) -> None:
    """Wire up all booking handlers to the event bus."""
    bus.subscribe(EventType.BOOKING_CREATED, on_booking_created)
    bus.subscribe(EventType.BOOKING_CONFIRMED, on_booking_confirmed)
    bus.subscribe(EventType.BOOKING_CANCELLED, on_booking_cancelled)
    logger.info("Booking event handlers registered")
