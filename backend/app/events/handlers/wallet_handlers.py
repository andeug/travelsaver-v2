"""Handlers for wallet and savings-related events."""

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

async def on_wallet_topup(event: dict) -> None:
    """
    Triggered when a wallet top-up is completed.

    - Send a top-up confirmation notification.
    - Check if any savings goals have auto-save enabled and execute deposits.
    """
    data = event["data"]
    user_id = data.get("user_id")
    amount = data.get("amount", 0)
    wallet_id = data.get("wallet_id")

    logger.info(
        "Handling WALLET_TOPUP: user=%s amount=%s wallet=%s",
        user_id, amount, wallet_id,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import (
                Notification, SavingsGoal, Wallet,
                WalletTransaction, WalletTransactionType,
            )
            from sqlalchemy import select

            # Send top-up confirmation
            notification = Notification(
                user_id=user_id,
                title="Wallet Top-Up Successful",
                message=f"${float(amount):.2f} has been added to your wallet.",
                notification_type="wallet",
            )
            session.add(notification)

            # Check auto-save savings goals
            goals_result = await session.execute(
                select(SavingsGoal).where(
                    SavingsGoal.user_id == user_id,
                    SavingsGoal.is_completed == False,  # noqa: E712
                    SavingsGoal.auto_save_enabled == True,  # noqa: E712
                    SavingsGoal.auto_save_amount.isnot(None),
                )
            )
            goals = goals_result.scalars().all()

            wallet_result = await session.execute(
                select(Wallet).where(Wallet.user_id == user_id)
            )
            wallet = wallet_result.scalar_one_or_none()

            for goal in goals:
                deposit = goal.auto_save_amount or 0
                if deposit <= 0:
                    continue
                remaining = goal.target_amount - goal.current_amount
                deposit = min(deposit, remaining, wallet.balance if wallet else 0)
                if deposit <= 0:
                    continue

                goal.current_amount += deposit
                if wallet:
                    wallet.balance -= deposit
                    txn = WalletTransaction(
                        wallet_id=wallet.id,
                        amount=-deposit,
                        balance_after=wallet.balance,
                        type=WalletTransactionType.SAVINGS_DEPOSIT,
                        description=f"Auto-deposit to savings goal '{goal.name}'",
                        reference=str(goal.id),
                    )
                    session.add(txn)

                # Check if goal completed
                if goal.current_amount >= goal.target_amount:
                    goal.is_completed = True
                    from datetime import datetime, timezone
                    goal.completed_at = datetime.now(timezone.utc)
                    from app.events.event_bus import event_bus
                    await event_bus.publish(EventType.SAVINGS_GOAL_COMPLETED, {
                        "user_id": str(user_id),
                        "goal_id": str(goal.id),
                        "goal_name": goal.name,
                        "target_amount": goal.target_amount,
                    })

            await session.commit()
            logger.info("WALLET_TOPUP processed for user %s", user_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process WALLET_TOPUP for user %s", user_id)


async def on_wallet_transfer(event: dict) -> None:
    """
    Triggered when a wallet-to-wallet transfer completes.

    - Notify the sender with a debit confirmation.
    - Notify the receiver with a credit confirmation.
    """
    data = event["data"]
    sender_id = data.get("sender_id")
    receiver_id = data.get("receiver_id")
    amount = data.get("amount", 0)

    logger.info(
        "Handling WALLET_TRANSFER: sender=%s receiver=%s amount=%s",
        sender_id, receiver_id, amount,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import Notification

            # Notify sender
            sender_notif = Notification(
                user_id=sender_id,
                title="Transfer Sent",
                message=f"You sent ${float(amount):.2f} successfully.",
                notification_type="wallet",
            )
            session.add(sender_notif)

            # Notify receiver
            receiver_notif = Notification(
                user_id=receiver_id,
                title="Transfer Received",
                message=f"You received ${float(amount):.2f} in your wallet.",
                notification_type="wallet",
            )
            session.add(receiver_notif)

            await session.commit()
            logger.info("WALLET_TRANSFER processed for sender=%s receiver=%s", sender_id, receiver_id)
        except Exception:
            await session.rollback()
            logger.exception(
                "Failed to process WALLET_TRANSFER for sender=%s receiver=%s",
                sender_id, receiver_id,
            )


async def on_savings_goal_completed(event: dict) -> None:
    """
    Triggered when a savings goal reaches its target.

    - Send a congratulatory notification.
    - Award a badge / gamification points.
    """
    data = event["data"]
    user_id = data.get("user_id")
    goal_name = data.get("goal_name", "your savings goal")
    target_amount = data.get("target_amount", 0)

    logger.info(
        "Handling SAVINGS_GOAL_COMPLETED: user=%s goal=%s target=%s",
        user_id, goal_name, target_amount,
    )

    async with await _get_db_session() as session:
        try:
            from app.models import Notification

            notification = Notification(
                user_id=user_id,
                title="Savings Goal Completed!",
                message=(
                    f"Congratulations! You've reached your savings goal "
                    f"'{goal_name}' of ${float(target_amount):.2f}. "
                    "Time to book that trip!"
                ),
                notification_type="savings",
            )
            session.add(notification)

            await session.commit()
            logger.info("SAVINGS_GOAL_COMPLETED processed for user %s", user_id)
        except Exception:
            await session.rollback()
            logger.exception("Failed to process SAVINGS_GOAL_COMPLETED for user %s", user_id)


# --------------------------------------------------------------------------
# Registration
# --------------------------------------------------------------------------

def register_wallet_handlers(bus: EventBus) -> None:
    """Wire up all wallet / savings handlers to the event bus."""
    bus.subscribe(EventType.WALLET_TOPUP, on_wallet_topup)
    bus.subscribe(EventType.WALLET_TRANSFER, on_wallet_transfer)
    bus.subscribe(EventType.SAVINGS_GOAL_COMPLETED, on_savings_goal_completed)
    logger.info("Wallet event handlers registered")
