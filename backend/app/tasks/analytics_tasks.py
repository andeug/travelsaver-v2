"""
Background analytics processing tasks: aggregation, AI insights, and report generation.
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
    name="app.tasks.analytics_tasks.aggregate_daily_metrics",
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
)
def aggregate_daily_metrics(self, date_str: str = None):
    """
    Aggregate key business metrics for a given day.
    Collects new users, bookings, revenue, deposits, and active sessions.

    Args:
        date_str: ISO date string (YYYY-MM-DD). Defaults to yesterday.
    """
    engine, session = _get_sync_session()
    try:
        from sqlalchemy import func, and_
        from app.models.user import User
        from app.models.booking import Booking
        from app.models.savings import WalletTransaction
        from app.models.analytics import AnalyticsEvent, DataReport

        if date_str:
            target_date = datetime.fromisoformat(date_str).replace(tzinfo=timezone.utc)
        else:
            target_date = datetime.now(timezone.utc) - timedelta(days=1)

        day_start = target_date.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)

        # New users
        new_users = session.query(func.count(User.id)).filter(
            and_(User.created_at >= day_start, User.created_at < day_end)
        ).scalar() or 0

        # Bookings and revenue
        bookings_count = session.query(func.count(Booking.id)).filter(
            and_(Booking.created_at >= day_start, Booking.created_at < day_end)
        ).scalar() or 0

        total_revenue = session.query(func.coalesce(func.sum(Booking.total_amount), 0)).filter(
            and_(
                Booking.created_at >= day_start,
                Booking.created_at < day_end,
                Booking.status.in_(["confirmed", "completed"]),
            )
        ).scalar() or 0

        # Wallet deposits
        total_deposits = session.query(func.coalesce(func.sum(WalletTransaction.amount), 0)).filter(
            and_(
                WalletTransaction.created_at >= day_start,
                WalletTransaction.created_at < day_end,
                WalletTransaction.type == "top_up",
            )
        ).scalar() or 0

        # Unique active users from analytics events
        active_users = session.query(func.count(func.distinct(AnalyticsEvent.user_id))).filter(
            and_(AnalyticsEvent.created_at >= day_start, AnalyticsEvent.created_at < day_end)
        ).scalar() or 0

        metrics = {
            "date": day_start.strftime("%Y-%m-%d"),
            "new_users": new_users,
            "active_users": active_users,
            "bookings_count": bookings_count,
            "total_revenue": float(total_revenue),
            "total_deposits": float(total_deposits),
            "generated_at": datetime.now(timezone.utc).isoformat(),
        }

        # Store as a data report
        report = DataReport(
            id=uuid4(),
            title=f"Daily Metrics - {day_start.strftime('%Y-%m-%d')}",
            report_type="daily",
            description="Automated daily metrics aggregation",
            data_json=json.dumps(metrics),
            generated_by="celery:aggregate_daily_metrics",
            date_range_start=day_start,
            date_range_end=day_end,
        )
        session.add(report)
        session.commit()

        logger.info(f"Daily metrics aggregated for {day_start.strftime('%Y-%m-%d')}: {metrics}")
        return metrics

    except Exception as exc:
        logger.error(f"Error aggregating daily metrics: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.analytics_tasks.generate_ai_insights",
    max_retries=2,
    default_retry_delay=120,
    acks_late=True,
)
def generate_ai_insights(self, days: int = 7):
    """
    Analyze recent data to generate AI-powered business insights.
    Identifies trends, anomalies, and actionable recommendations.

    Args:
        days: Number of days of data to analyze.
    """
    engine, session = _get_sync_session()
    try:
        from sqlalchemy import func, and_
        from app.models.booking import Booking
        from app.models.user import User
        from app.models.savings import SavingsGoal, WalletTransaction
        from app.models.analytics import AIInsight

        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        insights_created = []

        # --- Booking trend analysis ---
        recent_bookings = session.query(func.count(Booking.id)).filter(
            Booking.created_at >= cutoff
        ).scalar() or 0

        prev_cutoff = cutoff - timedelta(days=days)
        prev_bookings = session.query(func.count(Booking.id)).filter(
            and_(Booking.created_at >= prev_cutoff, Booking.created_at < cutoff)
        ).scalar() or 0

        if prev_bookings > 0:
            booking_growth = ((recent_bookings - prev_bookings) / prev_bookings) * 100
        else:
            booking_growth = 100 if recent_bookings > 0 else 0

        if abs(booking_growth) > 10:
            direction = "increase" if booking_growth > 0 else "decrease"
            insight = AIInsight(
                id=uuid4(),
                insight_type="trend",
                title=f"Booking {direction} of {abs(booking_growth):.1f}%",
                description=(
                    f"Bookings have {'increased' if booking_growth > 0 else 'decreased'} by "
                    f"{abs(booking_growth):.1f}% over the past {days} days compared to the previous period. "
                    f"Current: {recent_bookings}, Previous: {prev_bookings}."
                ),
                data_json=json.dumps({
                    "recent": recent_bookings,
                    "previous": prev_bookings,
                    "growth_pct": round(booking_growth, 2),
                    "period_days": days,
                }),
                confidence=0.85,
                impact_score=min(abs(booking_growth) / 100, 1.0),
                category="bookings",
                is_actionable=True,
            )
            session.add(insight)
            insights_created.append("booking_trend")

        # --- User growth analysis ---
        new_users = session.query(func.count(User.id)).filter(
            User.created_at >= cutoff
        ).scalar() or 0

        prev_new_users = session.query(func.count(User.id)).filter(
            and_(User.created_at >= prev_cutoff, User.created_at < cutoff)
        ).scalar() or 0

        if prev_new_users > 0:
            user_growth = ((new_users - prev_new_users) / prev_new_users) * 100
        else:
            user_growth = 100 if new_users > 0 else 0

        if abs(user_growth) > 15:
            insight = AIInsight(
                id=uuid4(),
                insight_type="trend",
                title=f"User signups {'surging' if user_growth > 0 else 'declining'}",
                description=(
                    f"New user registrations {'increased' if user_growth > 0 else 'decreased'} by "
                    f"{abs(user_growth):.1f}%. Consider {'scaling infrastructure' if user_growth > 30 else 'reviewing acquisition channels'}."
                ),
                data_json=json.dumps({
                    "recent": new_users,
                    "previous": prev_new_users,
                    "growth_pct": round(user_growth, 2),
                }),
                confidence=0.9,
                impact_score=min(abs(user_growth) / 100, 1.0),
                category="users",
                is_actionable=True,
            )
            session.add(insight)
            insights_created.append("user_growth")

        # --- Savings goal completion rate ---
        total_goals = session.query(func.count(SavingsGoal.id)).filter(
            SavingsGoal.created_at >= cutoff
        ).scalar() or 0

        completed_goals = session.query(func.count(SavingsGoal.id)).filter(
            and_(SavingsGoal.is_completed == True, SavingsGoal.completed_at >= cutoff)
        ).scalar() or 0

        if total_goals > 5:
            completion_rate = (completed_goals / total_goals) * 100
            if completion_rate < 20:
                insight = AIInsight(
                    id=uuid4(),
                    insight_type="recommendation",
                    title="Low savings goal completion rate",
                    description=(
                        f"Only {completion_rate:.1f}% of savings goals created in the last {days} days "
                        f"have been completed. Consider adding reminder notifications or gamification "
                        f"to encourage users to reach their savings targets."
                    ),
                    data_json=json.dumps({
                        "total_goals": total_goals,
                        "completed": completed_goals,
                        "rate_pct": round(completion_rate, 2),
                    }),
                    confidence=0.8,
                    impact_score=0.7,
                    category="savings",
                    is_actionable=True,
                )
                session.add(insight)
                insights_created.append("savings_completion")

        session.commit()

        logger.info(f"AI insights generated: {insights_created}")
        return {"status": "completed", "insights_created": insights_created}

    except Exception as exc:
        logger.error(f"Error generating AI insights: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.analytics_tasks.aggregate_destination_popularity",
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
)
def aggregate_destination_popularity(self, days: int = 30):
    """
    Recalculate destination popularity scores based on recent views, bookings, and reviews.

    Args:
        days: Number of days to consider for popularity calculation.
    """
    engine, session = _get_sync_session()
    try:
        from sqlalchemy import func, and_
        from app.models.destination import Destination
        from app.models.booking import Booking
        from app.models.analytics import AnalyticsEvent

        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        destinations = session.query(Destination).filter(Destination.is_active == True).all()
        updated = 0

        for dest in destinations:
            # Count bookings
            booking_count = session.query(func.count(Booking.id)).filter(
                and_(
                    Booking.destination_id == dest.id,
                    Booking.created_at >= cutoff,
                )
            ).scalar() or 0

            # Count destination views from analytics
            view_count = session.query(func.count(AnalyticsEvent.id)).filter(
                and_(
                    AnalyticsEvent.event_type == "destination_view",
                    AnalyticsEvent.created_at >= cutoff,
                    AnalyticsEvent.metadata_json.contains(str(dest.id)),
                )
            ).scalar() or 0

            # Weighted score: bookings * 10 + views * 1 + review_count * 5
            score = (booking_count * 10) + (view_count * 1) + (dest.review_count * 5)
            dest.popularity_score = score
            updated += 1

        session.commit()
        logger.info(f"Updated popularity scores for {updated} destinations")
        return {"status": "completed", "destinations_updated": updated}

    except Exception as exc:
        logger.error(f"Error aggregating destination popularity: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.analytics_tasks.track_event",
    max_retries=2,
    default_retry_delay=10,
    acks_late=True,
)
def track_event(
    self,
    event_type: str,
    user_id: str = None,
    session_id: str = None,
    page_url: str = None,
    referrer: str = None,
    device_type: str = None,
    browser: str = None,
    country: str = None,
    city: str = None,
    metadata: dict = None,
):
    """
    Track a single analytics event. Called from API endpoints for non-blocking event logging.

    Args:
        event_type: Type of event (page_view, search, booking_start, etc.).
        user_id: Optional user ID.
        session_id: Optional session/visitor ID.
        page_url: Page URL where event occurred.
        referrer: Referrer URL.
        device_type: Device type (mobile, desktop, tablet).
        browser: Browser name.
        country: User country.
        city: User city.
        metadata: Additional event metadata.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.analytics import AnalyticsEvent

        event = AnalyticsEvent(
            id=uuid4(),
            event_type=event_type,
            user_id=user_id,
            session_id=session_id,
            page_url=page_url,
            referrer=referrer,
            device_type=device_type,
            browser=browser,
            country=country,
            city=city,
            metadata_json=json.dumps(metadata) if metadata else None,
        )
        session.add(event)
        session.commit()

        return {"status": "tracked", "event_type": event_type}

    except Exception as exc:
        logger.error(f"Error tracking analytics event {event_type}: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()
