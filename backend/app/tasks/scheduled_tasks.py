"""
Celery Beat scheduled tasks: savings interest, cleanup, recurring payments, reports.
"""

import logging
import json
from datetime import datetime, timezone, timedelta
from uuid import uuid4, UUID as PyUUID

from app.core.celery_app import celery_app

logger = logging.getLogger(__name__)


def _get_sync_session():
    """Create a synchronous database session for Celery workers."""
    import os
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    database_url = os.getenv("DATABASE_URL", "sqlite:///travelsaver.db")
    sync_url = database_url.replace("postgresql+asyncpg://", "postgresql://")
    sync_url = sync_url.replace("sqlite+aiosqlite://", "sqlite://")

    engine = create_engine(sync_url)
    return engine, Session(engine)


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.calculate_savings_interest",
    max_retries=2,
    default_retry_delay=300,
    acks_late=True,
)
def calculate_savings_interest(self):
    """
    Calculate and apply daily interest on active savings goals.
    Interest is compounded daily based on each goal's interest_rate (annual percentage).
    Daily rate = annual_rate / 365.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.savings import SavingsGoal, Transaction

        goals = session.query(SavingsGoal).filter(
            SavingsGoal.is_completed == False,
            SavingsGoal.interest_rate > 0,
            SavingsGoal.current_amount > 0,
        ).all()

        processed = 0
        total_interest = 0.0

        for goal in goals:
            daily_rate = goal.interest_rate / 100 / 365
            interest = round(goal.current_amount * daily_rate, 2)

            if interest < 0.01:
                continue

            goal.current_amount += interest
            goal.interest_earned = (goal.interest_earned or 0) + interest

            # Record interest transaction
            txn = Transaction(
                id=uuid4(),
                savings_goal_id=goal.id,
                type="interest",
                amount=interest,
                currency=goal.currency,
                description=f"Daily interest at {goal.interest_rate}% annual rate",
                reference=f"INT-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{str(goal.id)[:8]}",
            )
            session.add(txn)

            # Check if goal is now completed
            if goal.current_amount >= goal.target_amount:
                goal.is_completed = True
                goal.completed_at = datetime.now(timezone.utc)
                logger.info(f"Savings goal {goal.id} completed via interest accumulation")

            processed += 1
            total_interest += interest

        session.commit()
        logger.info(f"Interest calculated: {processed} goals, total interest={total_interest:.2f}")
        return {
            "status": "completed",
            "goals_processed": processed,
            "total_interest": round(total_interest, 2),
        }

    except Exception as exc:
        logger.error(f"Error calculating savings interest: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.process_recurring_payments",
    max_retries=2,
    default_retry_delay=300,
    acks_late=True,
)
def process_recurring_payments(self):
    """
    Process recurring payments that are due.
    Finds all active recurring payments where next_run <= now,
    initiates the payment, and schedules the next occurrence.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.enterprise import RecurringPayment
        from app.models.savings import Wallet, WalletTransaction

        now = datetime.now(timezone.utc)
        due_payments = session.query(RecurringPayment).filter(
            RecurringPayment.status == "active",
            RecurringPayment.next_run <= now,
        ).all()

        processed = 0
        failed = 0

        for payment in due_payments:
            try:
                # Find user wallet
                wallet = session.query(Wallet).filter(
                    Wallet.user_id == payment.user_id,
                    Wallet.is_active == True,
                    Wallet.is_frozen == False,
                ).first()

                if not wallet:
                    logger.warning(f"No active wallet for recurring payment {payment.id}")
                    failed += 1
                    continue

                if wallet.balance < payment.amount:
                    logger.warning(
                        f"Insufficient balance for recurring payment {payment.id}: "
                        f"balance={wallet.balance}, required={payment.amount}"
                    )
                    # Notify user about failed recurring payment
                    from app.tasks.notification_tasks import send_multi_channel_notification
                    send_multi_channel_notification.delay(
                        user_id=str(payment.user_id),
                        title="Recurring Payment Failed",
                        message=f"Your recurring payment of {payment.amount} could not be processed due to insufficient wallet balance.",
                        channels=["push"],
                        notification_type="payment",
                    )
                    failed += 1
                    continue

                # Deduct from wallet
                wallet.balance -= payment.amount
                wallet.total_spent += payment.amount

                # Record wallet transaction
                txn = WalletTransaction(
                    id=uuid4(),
                    wallet_id=wallet.id,
                    type="payment",
                    amount=-payment.amount,
                    balance_after=wallet.balance,
                    currency=wallet.currency,
                    description=payment.description or "Recurring payment",
                    reference=f"REC-{str(payment.id)[:8]}-{now.strftime('%Y%m%d%H')}",
                )
                session.add(txn)

                # Schedule next run
                frequency_deltas = {
                    "daily": timedelta(days=1),
                    "weekly": timedelta(weeks=1),
                    "biweekly": timedelta(weeks=2),
                    "monthly": timedelta(days=30),
                }
                delta = frequency_deltas.get(payment.frequency, timedelta(days=30))
                payment.next_run = now + delta

                processed += 1

            except Exception as inner_exc:
                logger.error(f"Error processing recurring payment {payment.id}: {inner_exc}")
                failed += 1
                continue

        session.commit()
        logger.info(f"Recurring payments processed: {processed} successful, {failed} failed")
        return {"status": "completed", "processed": processed, "failed": failed}

    except Exception as exc:
        logger.error(f"Error in recurring payments processing: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.generate_daily_report",
    max_retries=2,
    default_retry_delay=120,
    acks_late=True,
)
def generate_daily_report(self):
    """Generate and store the daily analytics report for the previous day."""
    from app.tasks.analytics_tasks import aggregate_daily_metrics

    yesterday = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%Y-%m-%d")
    result = aggregate_daily_metrics.delay(date_str=yesterday)
    logger.info(f"Daily report generation triggered for {yesterday}")
    return {"status": "triggered", "date": yesterday}


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.generate_weekly_report",
    max_retries=2,
    default_retry_delay=120,
    acks_late=True,
)
def generate_weekly_report(self):
    """Generate a weekly summary report and AI insights."""
    engine, session = _get_sync_session()
    try:
        from sqlalchemy import func, and_
        from app.models.booking import Booking
        from app.models.user import User
        from app.models.savings import WalletTransaction
        from app.models.analytics import DataReport

        now = datetime.now(timezone.utc)
        week_start = now - timedelta(days=7)

        # Aggregate weekly metrics
        new_users = session.query(func.count(User.id)).filter(
            User.created_at >= week_start
        ).scalar() or 0

        bookings = session.query(func.count(Booking.id)).filter(
            Booking.created_at >= week_start
        ).scalar() or 0

        revenue = session.query(func.coalesce(func.sum(Booking.total_amount), 0)).filter(
            and_(
                Booking.created_at >= week_start,
                Booking.status.in_(["confirmed", "completed"]),
            )
        ).scalar() or 0

        deposits = session.query(func.coalesce(func.sum(WalletTransaction.amount), 0)).filter(
            and_(
                WalletTransaction.created_at >= week_start,
                WalletTransaction.type == "top_up",
            )
        ).scalar() or 0

        weekly_data = {
            "week_start": week_start.strftime("%Y-%m-%d"),
            "week_end": now.strftime("%Y-%m-%d"),
            "new_users": new_users,
            "total_bookings": bookings,
            "total_revenue": float(revenue),
            "total_deposits": float(deposits),
            "generated_at": now.isoformat(),
        }

        report = DataReport(
            id=uuid4(),
            title=f"Weekly Report - {week_start.strftime('%b %d')} to {now.strftime('%b %d, %Y')}",
            report_type="weekly",
            description="Automated weekly business metrics summary",
            data_json=json.dumps(weekly_data),
            generated_by="celery:generate_weekly_report",
            date_range_start=week_start,
            date_range_end=now,
        )
        session.add(report)
        session.commit()

        # Also trigger AI insights generation
        from app.tasks.analytics_tasks import generate_ai_insights
        generate_ai_insights.delay(days=7)

        logger.info(f"Weekly report generated: {weekly_data}")
        return weekly_data

    except Exception as exc:
        logger.error(f"Error generating weekly report: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.cleanup_expired_data",
    max_retries=1,
    acks_late=True,
)
def cleanup_expired_data(self):
    """
    Clean up expired and stale data:
    - Read notifications older than 90 days
    - Completed chat sessions older than 30 days (messages preserved)
    - Expired rewards
    - Old analytics events (raw events older than 180 days)
    """
    engine, session = _get_sync_session()
    try:
        from app.models.notification import Notification
        from app.models.support import LiveChatSession
        from app.models.reward import Reward

        now = datetime.now(timezone.utc)
        cleaned = {}

        # Clean read notifications older than 90 days
        cutoff_90 = now - timedelta(days=90)
        deleted_notifs = session.query(Notification).filter(
            Notification.is_read == True,
            Notification.created_at < cutoff_90,
        ).delete(synchronize_session=False)
        cleaned["old_read_notifications"] = deleted_notifs

        # Close stale chat sessions (open for more than 24 hours)
        cutoff_24h = now - timedelta(hours=24)
        stale_sessions = session.query(LiveChatSession).filter(
            LiveChatSession.status.in_(["waiting", "active"]),
            LiveChatSession.started_at < cutoff_24h,
        ).all()
        for chat_session in stale_sessions:
            chat_session.status = "closed"
            chat_session.ended_at = now
        cleaned["closed_stale_chats"] = len(stale_sessions)

        # Deactivate expired rewards
        expired_rewards = session.query(Reward).filter(
            Reward.is_active == True,
            Reward.expires_at != None,
            Reward.expires_at < now,
        ).all()
        for reward in expired_rewards:
            reward.is_active = False
        cleaned["deactivated_rewards"] = len(expired_rewards)

        session.commit()
        logger.info(f"Cleanup completed: {cleaned}")
        return {"status": "completed", "cleaned": cleaned}

    except Exception as exc:
        logger.error(f"Error during cleanup: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.update_exchange_rates",
    max_retries=3,
    default_retry_delay=300,
    acks_late=True,
)
def update_exchange_rates(self):
    """
    Fetch and update exchange rates from an external API.
    Falls back to existing rates if the API is unavailable.
    """
    engine, session = _get_sync_session()
    try:
        import os
        import httpx
        from app.models.enterprise import ExchangeRate

        base_currency = "USD"
        target_currencies = ["KES", "EUR", "GBP", "TZS", "UGX", "ZAR", "INR", "CNY", "JPY"]

        # Try to fetch from a free exchange rate API
        api_url = f"https://api.exchangerate-api.com/v4/latest/{base_currency}"

        try:
            with httpx.Client(timeout=15) as client:
                response = client.get(api_url)
                response.raise_for_status()
                data = response.json()
                rates = data.get("rates", {})
        except Exception as api_exc:
            logger.warning(f"Exchange rate API unavailable: {api_exc}. Skipping update.")
            return {"status": "skipped", "reason": "api_unavailable"}

        now = datetime.now(timezone.utc)
        updated = 0

        for currency in target_currencies:
            if currency not in rates:
                continue

            rate_value = rates[currency]

            # Upsert exchange rate
            existing = session.query(ExchangeRate).filter(
                ExchangeRate.from_currency == base_currency,
                ExchangeRate.to_currency == currency,
            ).first()

            if existing:
                existing.rate = rate_value
                existing.updated_at = now
            else:
                new_rate = ExchangeRate(
                    id=uuid4(),
                    from_currency=base_currency,
                    to_currency=currency,
                    rate=rate_value,
                    updated_at=now,
                )
                session.add(new_rate)

            updated += 1

        session.commit()
        logger.info(f"Exchange rates updated: {updated} currency pairs")
        return {"status": "completed", "updated": updated, "base": base_currency}

    except Exception as exc:
        logger.error(f"Error updating exchange rates: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.check_price_alerts",
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
)
def check_price_alerts(self):
    """
    Check all active price alerts against current destination prices.
    Triggers notifications when a destination price drops below the alert target.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.enterprise import PriceAlert
        from app.models.destination import Destination

        alerts = session.query(PriceAlert).filter(
            PriceAlert.is_triggered == False,
        ).all()

        triggered = 0
        for alert in alerts:
            destination = session.get(Destination, alert.destination_id)
            if not destination:
                continue

            alert.current_price = destination.price_from

            if destination.price_from <= alert.target_price:
                alert.is_triggered = True
                triggered += 1

                from app.tasks.notification_tasks import send_multi_channel_notification
                send_multi_channel_notification.delay(
                    user_id=str(alert.user_id),
                    title="Price Alert Triggered!",
                    message=(
                        f"Great news! {destination.name} is now available from "
                        f"{destination.currency} {destination.price_from:,.0f} - "
                        f"below your target of {destination.currency} {alert.target_price:,.0f}!"
                    ),
                    channels=["push", "email"],
                    notification_type="savings",
                    action_url=f"/destinations/{destination.slug}",
                )

        session.commit()
        logger.info(f"Price alerts checked: {len(alerts)} total, {triggered} triggered")
        return {"status": "completed", "checked": len(alerts), "triggered": triggered}

    except Exception as exc:
        logger.error(f"Error checking price alerts: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.update_weather_data",
    max_retries=2,
    default_retry_delay=300,
    acks_late=True,
)
def update_weather_data(self):
    """
    Fetch and update weather forecasts for active destinations.
    Uses an external weather API if configured.
    """
    import os

    weather_api_key = os.getenv("WEATHER_API_KEY", "")
    if not weather_api_key:
        logger.info("Weather API key not configured, skipping weather update")
        return {"status": "skipped", "reason": "no_api_key"}

    engine, session = _get_sync_session()
    try:
        import httpx
        from app.models.destination import Destination
        from app.models.enterprise import DestinationWeather

        destinations = session.query(Destination).filter(
            Destination.is_active == True,
            Destination.latitude != None,
            Destination.longitude != None,
        ).limit(50).all()  # Limit to avoid rate limits

        updated = 0
        for dest in destinations:
            try:
                url = (
                    f"https://api.openweathermap.org/data/2.5/forecast"
                    f"?lat={dest.latitude}&lon={dest.longitude}"
                    f"&appid={weather_api_key}&units=metric&cnt=5"
                )

                with httpx.Client(timeout=10) as client:
                    response = client.get(url)
                    if response.status_code != 200:
                        continue
                    data = response.json()

                for item in data.get("list", []):
                    forecast_dt = datetime.fromtimestamp(item["dt"], tz=timezone.utc)
                    weather = DestinationWeather(
                        id=uuid4(),
                        destination_id=dest.id,
                        date=forecast_dt,
                        temp_high=item["main"]["temp_max"],
                        temp_low=item["main"]["temp_min"],
                        condition=item["weather"][0]["main"] if item.get("weather") else "Unknown",
                        humidity=item["main"].get("humidity", 0),
                        wind_speed=item["wind"].get("speed", 0),
                        rain_chance=item.get("pop", 0) * 100,
                    )
                    session.add(weather)
                updated += 1

            except Exception as dest_exc:
                logger.warning(f"Failed to fetch weather for {dest.name}: {dest_exc}")
                continue

        session.commit()
        logger.info(f"Weather data updated for {updated} destinations")
        return {"status": "completed", "destinations_updated": updated}

    except Exception as exc:
        logger.error(f"Error updating weather data: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.process_auto_save_deposits",
    max_retries=2,
    default_retry_delay=300,
    acks_late=True,
)
def process_auto_save_deposits(self):
    """
    Process automatic savings deposits for users with auto-save enabled.
    Transfers the configured amount from wallet to savings goal.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.savings import SavingsGoal, Transaction, Wallet, WalletTransaction

        now = datetime.now(timezone.utc)

        # Find goals with auto-save enabled
        goals = session.query(SavingsGoal).filter(
            SavingsGoal.auto_save_enabled == True,
            SavingsGoal.is_completed == False,
            SavingsGoal.auto_save_amount > 0,
        ).all()

        processed = 0
        skipped = 0

        for goal in goals:
            # Check frequency (simplified: daily check, frequency determines if we run)
            frequency = goal.auto_save_frequency or "monthly"
            if frequency == "weekly" and now.weekday() != 0:  # Only on Mondays
                continue
            if frequency == "monthly" and now.day != 1:  # Only on the 1st
                continue
            # daily runs every time

            # Check wallet balance
            wallet = session.query(Wallet).filter(
                Wallet.user_id == goal.user_id,
                Wallet.is_active == True,
                Wallet.is_frozen == False,
            ).first()

            if not wallet or wallet.balance < goal.auto_save_amount:
                skipped += 1
                continue

            amount = goal.auto_save_amount

            # Deduct from wallet
            wallet.balance -= amount
            wallet.total_spent += amount

            wallet_txn = WalletTransaction(
                id=uuid4(),
                wallet_id=wallet.id,
                type="savings_deposit",
                amount=-amount,
                balance_after=wallet.balance,
                currency=wallet.currency,
                description=f"Auto-save to: {goal.name}",
                reference=f"AS-{str(goal.id)[:8]}-{now.strftime('%Y%m%d')}",
            )
            session.add(wallet_txn)

            # Credit savings goal
            goal.current_amount += amount

            savings_txn = Transaction(
                id=uuid4(),
                savings_goal_id=goal.id,
                type="deposit",
                amount=amount,
                currency=goal.currency,
                description="Automatic savings deposit",
                reference=f"AS-{str(goal.id)[:8]}-{now.strftime('%Y%m%d')}",
            )
            session.add(savings_txn)

            # Check completion
            if goal.current_amount >= goal.target_amount:
                goal.is_completed = True
                goal.completed_at = now

            processed += 1

        session.commit()
        logger.info(f"Auto-save deposits: {processed} processed, {skipped} skipped (insufficient funds)")
        return {"status": "completed", "processed": processed, "skipped": skipped}

    except Exception as exc:
        logger.error(f"Error processing auto-save deposits: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.scheduled_tasks.send_savings_goal_reminders",
    max_retries=1,
    acks_late=True,
)
def send_savings_goal_reminders(self):
    """
    Send weekly reminder notifications to users with active savings goals.
    Includes progress percentage and amount remaining.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.savings import SavingsGoal
        from app.models.user import User

        goals = session.query(SavingsGoal).filter(
            SavingsGoal.is_completed == False,
            SavingsGoal.current_amount > 0,
        ).all()

        sent = 0
        for goal in goals:
            user = session.get(User, goal.user_id)
            if not user:
                continue

            progress = min(100, (goal.current_amount / goal.target_amount) * 100) if goal.target_amount > 0 else 0
            remaining = max(0, goal.target_amount - goal.current_amount)

            from app.tasks.notification_tasks import send_multi_channel_notification
            send_multi_channel_notification.delay(
                user_id=str(goal.user_id),
                title=f"Savings Update: {goal.name}",
                message=(
                    f"You've saved {goal.currency} {goal.current_amount:,.0f} of your "
                    f"{goal.currency} {goal.target_amount:,.0f} goal ({progress:.0f}%). "
                    f"Just {goal.currency} {remaining:,.0f} to go!"
                ),
                channels=["push"],
                notification_type="savings",
                action_url="/savings",
            )
            sent += 1

        logger.info(f"Savings goal reminders sent: {sent}")
        return {"status": "completed", "reminders_sent": sent}

    except Exception as exc:
        logger.error(f"Error sending savings reminders: {exc}")
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()
