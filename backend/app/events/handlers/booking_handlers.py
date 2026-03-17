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

    - Track an analytics event.
    - Update destination popularity stats.

    NOTE: In-app notifications are already created by BookingService.create_booking(),
    so we do NOT create duplicate notifications here.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")
    destination_id = data.get("destination_id")

    logger.info(
        "Handling BOOKING_CREATED: booking=%s user=%s destination=%s",
        booking_id, user_id, destination_id,
    )

    # Only perform side-effects that the service layer doesn't handle
    if destination_id:
        async with await _get_db_session() as session:
            try:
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

    - Update booking stats / analytics.

    NOTE: In-app notifications are already created by BookingService.confirm_booking()
    and BookingService.process_payment(), so we do NOT create duplicate notifications here.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")

    logger.info("Handling BOOKING_CONFIRMED: booking=%s user=%s", booking_id, user_id)
    # Future: update analytics, send email via external service, etc.


async def on_booking_cancelled(event: dict) -> None:
    """
    Triggered when a booking is cancelled.

    - Decrement destination popularity stats.

    NOTE: In-app notifications and wallet refunds are already handled by
    BookingService.cancel_booking(), so we do NOT create duplicate notifications
    or re-trigger refunds here.
    """
    data = event["data"]
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")
    destination_id = data.get("destination_id")

    logger.info("Handling BOOKING_CANCELLED: booking=%s user=%s", booking_id, user_id)

    # Only perform side-effects that the service layer doesn't handle
    if destination_id:
        async with await _get_db_session() as session:
            try:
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


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_booking_handlers(bus: EventBus) -> None:
    """Wire up all booking handlers to the event bus."""
    bus.subscribe(EventType.BOOKING_CREATED, on_booking_created)
    bus.subscribe(EventType.BOOKING_CONFIRMED, on_booking_confirmed)
    bus.subscribe(EventType.BOOKING_CANCELLED, on_booking_cancelled)
    logger.info("Booking event handlers registered")
