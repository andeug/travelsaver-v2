"""Handlers for payment-related events."""

import logging

from app.events.event_bus import EventBus, EventType

logger = logging.getLogger(__name__)


async def _get_db_session():
    from app.core.database import async_session_maker

    if async_session_maker is None:
        raise RuntimeError("Database not initialised — cannot create session")
    return async_session_maker()


# --------------------------------------------------------------------------
# Handlers
# --------------------------------------------------------------------------

async def on_payment_completed(event: dict) -> None:
    """
    Triggered when a payment succeeds.

    NOTE: Booking status updates, cashback, and in-app notifications are already
    handled by BookingService.process_payment(). This handler is for external
    side-effects only (e.g. analytics, external email service).
    """
    data = event["data"]
    payment_id = data.get("payment_id")
    booking_id = data.get("booking_id")
    user_id = data.get("user_id")
    amount = data.get("amount", 0)

    logger.info(
        "Handling PAYMENT_COMPLETED: payment=%s booking=%s user=%s amount=%s",
        payment_id, booking_id, user_id, amount,
    )
    # Future: send receipt email via external service, update analytics, etc.


async def on_payment_failed(event: dict) -> None:
    """
    Triggered when a payment fails.

    - Send a failure notification to the user.
    - Log for monitoring / alerting.
    """
    data = event["data"]
    payment_id = data.get("payment_id")
    user_id = data.get("user_id")
    reason = data.get("reason", "Unknown error")

    logger.warning(
        "Handling PAYMENT_FAILED: payment=%s user=%s reason=%s",
        payment_id, user_id, reason,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import Notification
            notification = Notification(
                user_id=user_id,
                title="Payment Failed",
                message=f"Your payment could not be processed: {reason}. Please try again.",
                notification_type="payment",
            )
            session.add(notification)
            await session.commit()
            logger.info("PAYMENT_FAILED processed for payment %s", payment_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process PAYMENT_FAILED for payment %s", payment_id)


async def on_payment_refunded(event: dict) -> None:
    """
    Triggered when a payment is refunded.

    NOTE: Wallet refunds and in-app notifications are already handled by
    BookingService.cancel_booking() and PaymentService.process_refund().
    This handler is for external side-effects only.
    """
    data = event["data"]
    user_id = data.get("user_id")
    amount = data.get("amount", 0)
    booking_id = data.get("booking_id")

    logger.info(
        "Handling PAYMENT_REFUNDED: user=%s amount=%s booking=%s",
        user_id, amount, booking_id,
    )
    # Future: send refund receipt email, update analytics, etc.


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_payment_handlers(bus: EventBus) -> None:
    """Wire up all payment handlers to the event bus."""
    bus.subscribe(EventType.PAYMENT_COMPLETED, on_payment_completed)
    bus.subscribe(EventType.PAYMENT_FAILED, on_payment_failed)
    bus.subscribe(EventType.PAYMENT_REFUNDED, on_payment_refunded)
    logger.info("Payment event handlers registered")
