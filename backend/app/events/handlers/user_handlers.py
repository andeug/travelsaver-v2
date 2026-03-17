"""Handlers for user-related events."""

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

async def on_user_registered(event: dict) -> None:
    """
    Triggered when a new user registers.

    - Send a welcome email / notification.
    - Create a default wallet for the user.
    - Set up default notification preferences.
    """
    data = event["data"]
    user_id = data.get("user_id")
    email = data.get("email")
    name = data.get("name", "Traveller")

    logger.info("Handling USER_REGISTERED: user=%s email=%s", user_id, email)

    async with await _get_db_session() as session:
        try:
            from app.models import Notification, Wallet, NotificationPreference
            from sqlalchemy import select

            # Send welcome notification
            notification = Notification(
                user_id=user_id,
                title="Welcome to TravelSaver!",
                message=f"Hi {name}, welcome aboard! Start exploring destinations and saving for your next trip.",
                notification_type="system",
            )
            session.add(notification)

            # Create default wallet if one doesn't exist
            wallet_result = await session.execute(
                select(Wallet).where(Wallet.user_id == user_id)
            )
            if wallet_result.scalar_one_or_none() is None:
                wallet = Wallet(
                    user_id=user_id,
                    balance=0.0,
                    currency="KES",
                )
                session.add(wallet)

            # Create default notification preferences if they don't exist
            pref_result = await session.execute(
                select(NotificationPreference).where(
                    NotificationPreference.user_id == user_id
                )
            )
            if pref_result.scalar_one_or_none() is None:
                pref = NotificationPreference(
                    user_id=user_id,
                )
                session.add(pref)

            await session.commit()
            logger.info("USER_REGISTERED processed for user %s", user_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process USER_REGISTERED for user %s", user_id)


async def on_user_tier_changed(event: dict) -> None:
    """
    Triggered when a user's loyalty tier changes.

    - Send a tier change notification.
    - Update user benefits.
    """
    data = event["data"]
    user_id = data.get("user_id")
    old_tier = data.get("old_tier", "")
    new_tier = data.get("new_tier", "")

    logger.info(
        "Handling USER_TIER_CHANGED: user=%s %s -> %s",
        user_id, old_tier, new_tier,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import Notification

            # Determine if this is an upgrade or downgrade
            tier_order = {"bronze": 1, "silver": 2, "gold": 3, "platinum": 4}
            is_upgrade = tier_order.get(new_tier, 0) > tier_order.get(old_tier, 0)

            if is_upgrade:
                title = f"Congratulations! You've reached {new_tier.title()} tier"
                message = (
                    f"You've been upgraded from {old_tier.title()} to {new_tier.title()}. "
                    "Enjoy your new benefits including higher cashback rates and exclusive deals!"
                )
            else:
                title = f"Tier Update: {new_tier.title()}"
                message = (
                    f"Your tier has been updated to {new_tier.title()}. "
                    "Keep booking to climb back up!"
                )

            notification = Notification(
                user_id=user_id,
                title=title,
                message=message,
                notification_type="system",
            )
            session.add(notification)
            await session.commit()
            logger.info("USER_TIER_CHANGED processed for user %s", user_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process USER_TIER_CHANGED for user %s", user_id)


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_user_handlers(bus: EventBus) -> None:
    """Wire up all user handlers to the event bus."""
    bus.subscribe(EventType.USER_REGISTERED, on_user_registered)
    bus.subscribe(EventType.USER_TIER_CHANGED, on_user_tier_changed)
    logger.info("User event handlers registered")
