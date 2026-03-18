"""Analytics and reporting service.

Manages event tracking, dashboard statistics, AI insight generation,
report CRUD, trend analysis, and data export.
"""

import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.models.analytics import (
    AnalyticsEvent,
    AIInsight,
    DataReport,
    EventType,
    InsightType,
)
from app.models.booking import Booking, BookingStatus
from app.models.user import User

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class TrackEventRequest(BaseModel):
    event_type: str
    user_id: Optional[str] = None
    session_id: Optional[str] = None
    page_url: Optional[str] = None
    referrer: Optional[str] = None
    device_type: Optional[str] = None
    browser: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None
    metadata_json: Optional[str] = None


class DashboardStats(BaseModel):
    total_users: int
    total_events: int
    total_bookings: int
    total_revenue: float
    active_users_today: int
    new_users_today: int
    average_session_duration: float


class TrendData(BaseModel):
    period_days: int
    total_events: int
    event_types: list[str]
    daily_counts: list[dict[str, Any]]
    start_date: datetime
    end_date: datetime
    # Fields expected by the admin portal DashboardPage charts
    revenue: list[dict[str, Any]] = []
    booking_trends: list[dict[str, Any]] = []
    user_growth: list[dict[str, Any]] = []


class RevenueAnalytics(BaseModel):
    period: str
    total_revenue: float
    transaction_count: int
    average_transaction: float
    growth_rate: float
    by_status: dict[str, float]


class CreateInsightRequest(BaseModel):
    insight_type: str
    title: str
    description: str
    data_json: Optional[str] = None
    confidence: float = 0.0
    impact_score: float = 0.0
    category: str
    is_actionable: bool = True


class CreateReportRequest(BaseModel):
    title: str
    report_type: str
    description: Optional[str] = None
    data_json: str
    generated_by: Optional[str] = None
    date_range_start: datetime
    date_range_end: datetime
    is_scheduled: bool = False
    schedule_cron: Optional[str] = None


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class AnalyticsService:
    """Analytics engine for event tracking, dashboards, insights, and reporting."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Event Tracking
    # ------------------------------------------------------------------

    async def track_event(self, request: TrackEventRequest) -> AnalyticsEvent:
        """Record an analytics event."""
        event = AnalyticsEvent(**request.model_dump())
        self.db.add(event)
        await self.db.flush()
        logger.debug("Event tracked: type=%s user=%s", request.event_type, request.user_id)
        return event

    async def track_simple(
        self,
        event_type: str,
        user_id: Optional[str] = None,
        metadata: Optional[dict] = None,
    ) -> AnalyticsEvent:
        """Convenience: track an event with minimal arguments."""
        return await self.track_event(TrackEventRequest(
            event_type=event_type,
            user_id=user_id,
            metadata_json=json.dumps(metadata) if metadata else None,
        ))

    async def list_events(
        self,
        *,
        event_type: Optional[str] = None,
        user_id: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[AnalyticsEvent], int]:
        """Return paginated analytics events with optional filters."""
        base = select(AnalyticsEvent)

        if event_type:
            base = base.where(AnalyticsEvent.event_type == event_type)
        if user_id:
            base = base.where(AnalyticsEvent.user_id == user_id)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(AnalyticsEvent.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    # ------------------------------------------------------------------
    # Dashboard
    # ------------------------------------------------------------------

    async def get_dashboard_stats(self) -> DashboardStats:
        """Compute aggregated dashboard statistics."""
        from app.models.user import User
        from app.models.booking import Booking

        today_start = datetime.now(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0,
        )

        total_users = (await self.db.execute(
            select(func.count(User.id))
        )).scalar() or 0

        total_events = (await self.db.execute(
            select(func.count(AnalyticsEvent.id))
        )).scalar() or 0

        total_bookings = (await self.db.execute(
            select(func.count(Booking.id))
        )).scalar() or 0

        total_revenue = float((await self.db.execute(
            select(func.coalesce(func.sum(Booking.paid_amount), 0.0))
        )).scalar() or 0.0)

        active_users_today = (await self.db.execute(
            select(func.count(User.id)).where(User.last_login >= today_start)
        )).scalar() or 0

        new_users_today = (await self.db.execute(
            select(func.count(User.id)).where(User.created_at >= today_start)
        )).scalar() or 0

        return DashboardStats(
            total_users=total_users,
            total_events=total_events,
            total_bookings=total_bookings,
            total_revenue=total_revenue,
            active_users_today=active_users_today,
            new_users_today=new_users_today,
            average_session_duration=0.0,  # requires session tracking
        )

    async def get_revenue_analytics(self, days: int = 30) -> RevenueAnalytics:
        """Revenue breakdown for the last *days* period."""
        from app.models.booking import Booking, BookingStatus

        start = datetime.now(timezone.utc) - timedelta(days=days)

        current_revenue = float((await self.db.execute(
            select(func.coalesce(func.sum(Booking.paid_amount), 0.0))
            .where(Booking.created_at >= start)
        )).scalar() or 0.0)

        txn_count = (await self.db.execute(
            select(func.count(Booking.id)).where(Booking.created_at >= start)
        )).scalar() or 0

        avg_txn = current_revenue / txn_count if txn_count > 0 else 0.0

        # Previous period for growth rate
        prev_start = start - timedelta(days=days)
        prev_revenue = float((await self.db.execute(
            select(func.coalesce(func.sum(Booking.paid_amount), 0.0))
            .where(and_(Booking.created_at >= prev_start, Booking.created_at < start))
        )).scalar() or 0.0)

        growth = ((current_revenue - prev_revenue) / prev_revenue * 100) if prev_revenue > 0 else 0.0

        # Revenue by status
        by_status: dict[str, float] = {}
        for status_val in BookingStatus:
            s = float((await self.db.execute(
                select(func.coalesce(func.sum(Booking.paid_amount), 0.0))
                .where(and_(Booking.created_at >= start, Booking.status == status_val))
            )).scalar() or 0.0)
            if s > 0:
                by_status[status_val.value] = s

        return RevenueAnalytics(
            period=f"last_{days}_days",
            total_revenue=current_revenue,
            transaction_count=txn_count,
            average_transaction=round(avg_txn, 2),
            growth_rate=round(growth, 2),
            by_status=by_status,
        )

    # ------------------------------------------------------------------
    # Trends
    # ------------------------------------------------------------------

    async def get_trends(self, days: int = 30) -> TrendData:
        """Event trend analysis for the given period."""
        start_date = datetime.now(timezone.utc) - timedelta(days=days)
        end_date = datetime.now(timezone.utc)

        stmt = select(AnalyticsEvent).where(AnalyticsEvent.created_at >= start_date)
        events = (await self.db.execute(stmt)).scalars().all()

        # Unique event types
        event_types = list({
            (e.event_type.value if hasattr(e.event_type, "value") else str(e.event_type))
            for e in events
        })

        # Daily event counts
        day_counts: dict[str, int] = {}
        for e in events:
            day_key = e.created_at.strftime("%Y-%m-%d") if e.created_at else "unknown"
            day_counts[day_key] = day_counts.get(day_key, 0) + 1

        daily_counts = [{"date": k, "count": v} for k, v in sorted(day_counts.items())]

        # ── Revenue trend (daily paid_amount sums from bookings) ─────────────
        booking_stmt = select(Booking).where(Booking.created_at >= start_date)
        bookings = (await self.db.execute(booking_stmt)).scalars().all()

        rev_by_day: dict[str, float] = {}
        booking_type_by_day: dict[str, dict[str, int]] = {}
        for b in bookings:
            day_key = b.created_at.strftime("%Y-%m-%d") if b.created_at else "unknown"
            rev_by_day[day_key] = rev_by_day.get(day_key, 0.0) + float(b.paid_amount or 0)
            bt = b.booking_type.value if hasattr(b.booking_type, "value") else str(b.booking_type or "other")
            if day_key not in booking_type_by_day:
                booking_type_by_day[day_key] = {}
            booking_type_by_day[day_key][bt] = booking_type_by_day[day_key].get(bt, 0) + 1

        revenue = [{"date": k, "revenue": round(v, 2)} for k, v in sorted(rev_by_day.items())]

        # Aggregate by week for booking trends chart (frontend uses `week` key)
        week_bookings: dict[str, dict[str, int]] = {}
        for day_key, types in sorted(booking_type_by_day.items()):
            try:
                dt = datetime.fromisoformat(day_key)
                # ISO week label e.g. "2026-W01"
                week_label = dt.strftime("%Y-W%V")
            except ValueError:
                week_label = day_key
            if week_label not in week_bookings:
                week_bookings[week_label] = {"week": week_label, "hotel": 0, "flights": 0, "car": 0, "other": 0}
            for btype, cnt in types.items():
                mapped = "hotel" if "hotel" in btype else "flights" if "flight" in btype else "car" if "car" in btype else "other"
                week_bookings[week_label][mapped] = week_bookings[week_label].get(mapped, 0) + cnt

        booking_trends = list(week_bookings.values())

        # ── User growth (new registrations + active counts per month) ─────────
        user_stmt = select(User).where(User.created_at >= start_date)
        users = (await self.db.execute(user_stmt)).scalars().all()

        month_new: dict[str, int] = {}
        for u in users:
            month_key = u.created_at.strftime("%b %Y") if u.created_at else "unknown"
            month_new[month_key] = month_new.get(month_key, 0) + 1

        user_growth = [
            {"month": k, "new_users": v, "active_users": v}  # active_users approximated as new; real value needs session data
            for k, v in sorted(month_new.items(), key=lambda x: x[0])
        ]

        return TrendData(
            period_days=days,
            total_events=len(events),
            event_types=event_types,
            daily_counts=daily_counts,
            start_date=start_date,
            end_date=end_date,
            revenue=revenue,
            booking_trends=booking_trends,
            user_growth=user_growth,
        )

    # ------------------------------------------------------------------
    # AI Insights
    # ------------------------------------------------------------------

    async def create_insight(self, request: CreateInsightRequest) -> AIInsight:
        """Persist a new AI insight."""
        insight = AIInsight(**request.model_dump())
        self.db.add(insight)
        await self.db.flush()
        return insight

    async def list_insights(
        self,
        *,
        insight_type: Optional[str] = None,
        category: Optional[str] = None,
        unread_only: bool = False,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[AIInsight], int]:
        base = select(AIInsight)

        if insight_type:
            base = base.where(AIInsight.insight_type == insight_type)
        if category:
            base = base.where(AIInsight.category == category)
        if unread_only:
            base = base.where(AIInsight.is_read == False)  # noqa: E712

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(AIInsight.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    async def get_insight(self, insight_id: UUID) -> AIInsight:
        stmt = select(AIInsight).where(AIInsight.id == insight_id)
        insight = (await self.db.execute(stmt)).scalars().first()
        if not insight:
            raise ValueError("Insight not found")
        insight.is_read = True
        return insight

    async def generate_ai_insights(self) -> list[AIInsight]:
        """Auto-generate insights from current analytics data.

        Meant to be called periodically by a scheduler.
        """
        stats = await self.get_dashboard_stats()
        insights: list[AIInsight] = []

        if stats.total_revenue > 10000:
            insights.append(await self.create_insight(CreateInsightRequest(
                insight_type="trend",
                title="Strong Revenue Growth",
                description=f"Platform revenue at {stats.total_revenue:,.0f}. Positive trajectory.",
                confidence=0.92,
                impact_score=8.5,
                category="revenue",
            )))

        if stats.active_users_today > 100:
            insights.append(await self.create_insight(CreateInsightRequest(
                insight_type="segment",
                title="High User Engagement",
                description=f"{stats.active_users_today} active users today.",
                confidence=0.95,
                impact_score=7.0,
                category="users",
            )))

        if stats.total_bookings > 50:
            insights.append(await self.create_insight(CreateInsightRequest(
                insight_type="recommendation",
                title="Booking Momentum",
                description=f"{stats.total_bookings} bookings processed. Optimize conversion flow.",
                confidence=0.88,
                impact_score=8.0,
                category="bookings",
            )))

        logger.info("Generated %d AI insights", len(insights))
        return insights

    # ------------------------------------------------------------------
    # Reports
    # ------------------------------------------------------------------

    async def create_report(self, request: CreateReportRequest) -> DataReport:
        report = DataReport(**request.model_dump())
        self.db.add(report)
        await self.db.flush()
        return report

    async def list_reports(
        self,
        *,
        report_type: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[DataReport], int]:
        base = select(DataReport)

        if report_type:
            base = base.where(DataReport.report_type == report_type)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(DataReport.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    async def get_report(self, report_id: UUID) -> DataReport:
        stmt = select(DataReport).where(DataReport.id == report_id)
        report = (await self.db.execute(stmt)).scalars().first()
        if not report:
            raise ValueError("Report not found")
        return report

    async def delete_report(self, report_id: UUID) -> None:
        report = await self.get_report(report_id)
        await self.db.delete(report)
        await self.db.flush()

    # ------------------------------------------------------------------
    # Export
    # ------------------------------------------------------------------

    async def export_events(
        self,
        start_date: datetime,
        end_date: datetime,
        format: str = "json",
    ) -> dict[str, Any]:
        """Export analytics events for a date range.

        Returns metadata and data payload; the caller serializes to the
        requested format (CSV, JSON, etc.).
        """
        stmt = select(AnalyticsEvent).where(
            AnalyticsEvent.created_at.between(start_date, end_date)
        ).order_by(AnalyticsEvent.created_at)
        events = (await self.db.execute(stmt)).scalars().all()

        records = []
        for e in events:
            records.append({
                "id": str(e.id),
                "event_type": e.event_type.value if hasattr(e.event_type, "value") else str(e.event_type),
                "user_id": e.user_id,
                "session_id": e.session_id,
                "page_url": e.page_url,
                "device_type": e.device_type,
                "country": e.country,
                "created_at": e.created_at.isoformat() if e.created_at else None,
            })

        return {
            "format": format,
            "total_records": len(records),
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "data": records,
        }
