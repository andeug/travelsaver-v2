"""Handlers for payment-related events."""

import logging
from datetime import datetime, timezone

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

    - Update the associated booking status to 'confirmed'.
    - Send a payment receipt notification.
    - Credit cashback to the user's wallet based on tier.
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

    async with await _get_db_session() as session:
        try:
            # Update booking status to confirmed
            if booking_id:
                from sqlalchemy import update
                from app.models import Booking, BookingStatus
                await session.execute(
                    update(Booking)
                    .where(Booking.id == booking_id)
                    .values(
                        status=BookingStatus.CONFIRMED,
                        confirmed_at=datetime.now(timezone.utc),
                    )
                )

            # Send receipt notification
            from app.models import Notification
            notification = Notification(
                user_id=user_id,
                title="Payment Successful",
                message=f"Payment of ${float(amount):.2f} received. Your booking is confirmed.",
                notification_type="payment",
            )
            session.add(notification)

            # Credit cashback (default 2% for standard tier)
            cashback_rate = data.get("cashback_rate", 0.02)
            cashback = round(float(amount) * cashback_rate, 2)
            if cashback > 0:
                from app.models import Wallet, WalletTransaction, WalletTransactionType
                from sqlalchemy import select

                wallet_result = await session.execute(
                    select(Wallet).where(Wallet.user_id == user_id)
                )
                wallet = wallet_result.scalar_one_or_none()
                if wallet:
                    wallet.balance += cashback
                    txn = WalletTransaction(
                        wallet_id=wallet.id,
                        amount=cashback,
                        balance_after=wallet.balance,
                        type=WalletTransactionType.CASHBACK,
                        description=f"Cashback for payment {payment_id}",
                        reference=str(payment_id) if payment_id else None,
                    )
                    session.add(txn)

            await session.commit()
            logger.info("PAYMENT_COMPLETED processed for payment %s", payment_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process PAYMENT_COMPLETED for payment %s", payment_id)

    # Publish booking confirmed event
    if booking_id:
        from app.events.event_bus import event_bus
        await event_bus.publish(EventType.BOOKING_CONFIRMED, {
            "booking_id": booking_id,
            "user_id": user_id,
        })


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

    - Credit the refund amount back to the user's wallet.
    - Send a refund confirmation notification.
    """
    data = event["data"]
    user_id = data.get("user_id")
    amount = data.get("amount", 0)
    booking_id = data.get("booking_id")
    reason = data.get("reason", "refund")

    logger.info(
        "Handling PAYMENT_REFUNDED: user=%s amount=%s booking=%s",
        user_id, amount, booking_id,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import Wallet, WalletTransaction, WalletTransactionType, Notification
            from sqlalchemy import select

            # Credit wallet
            wallet_result = await session.execute(
                select(Wallet).where(Wallet.user_id == user_id)
            )
            wallet = wallet_result.scalar_one_or_none()
            if wallet:
                wallet.balance += float(amount)
                txn = WalletTransaction(
                    wallet_id=wallet.id,
                    amount=float(amount),
                    balance_after=wallet.balance,
                    type=WalletTransactionType.REFUND,
                    description=f"Refund for booking {booking_id} ({reason})",
                    reference=str(booking_id) if booking_id else None,
                )
                session.add(txn)

            # Notification
            notification = Notification(
                user_id=user_id,
                title="Refund Processed",
                message=f"A refund of ${float(amount):.2f} has been credited to your wallet.",
                notification_type="payment",
            )
            session.add(notification)

            await session.commit()
            logger.info("PAYMENT_REFUNDED processed for user %s", user_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process PAYMENT_REFUNDED for user %s", user_id)


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_payment_handlers(bus: EventBus) -> None:
    """Wire up all payment handlers to the event bus."""
    bus.subscribe(EventType.PAYMENT_COMPLETED, on_payment_completed)
    bus.subscribe(EventType.PAYMENT_FAILED, on_payment_failed)
    bus.subscribe(EventType.PAYMENT_REFUNDED, on_payment_refunded)
    logger.info("Payment event handlers registered")
