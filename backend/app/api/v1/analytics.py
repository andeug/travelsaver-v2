"""Enterprise analytics endpoints: events, AI insights, data reports."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.analytics import AnalyticsEvent, AIInsight, DataReport, EventType, InsightType
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/analytics", tags=["analytics"])


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        elif isinstance(val, _uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d


# Request/Response Schemas
class AnalyticsEventCreate(BaseModel):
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


class AIInsightCreate(BaseModel):
    insight_type: str
    title: str
    description: str
    data_json: Optional[str] = None
    confidence: float = 0.0
    impact_score: float = 0.0
    category: str
    is_actionable: bool = True


class DataReportCreate(BaseModel):
    title: str
    report_type: str
    description: Optional[str] = None
    data_json: str
    generated_by: Optional[str] = None
    date_range_start: datetime
    date_range_end: datetime
    is_scheduled: bool = False
    schedule_cron: Optional[str] = None


class AnalyticsEventResponse(BaseModel):
    id: UUID
    event_type: str
    user_id: Optional[str]
    session_id: Optional[str]
    page_url: Optional[str]
    device_type: Optional[str]
    browser: Optional[str]
    country: Optional[str]
    city: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class AIInsightResponse(BaseModel):
    id: UUID
    insight_type: str
    title: str
    description: str
    confidence: float
    impact_score: float
    category: str
    is_actionable: bool
    is_read: bool
    created_at: datetime

    class Config:
        from_attributes = True


class DataReportResponse(BaseModel):
    id: UUID
    title: str
    report_type: str
    description: Optional[str]
    generated_by: Optional[str]
    date_range_start: datetime
    date_range_end: datetime
    is_scheduled: bool
    created_at: datetime

    class Config:
        from_attributes = True


class DashboardStatsResponse(BaseModel):
    total_users: int
    total_events: int
    total_bookings: int
    total_revenue: float
    active_users_today: int
    new_users_today: int
    average_session_duration: float


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Analytics Events
@router.post("/events", status_code=status.HTTP_201_CREATED)
async def track_event(
    event_data: AnalyticsEventCreate,
    db: AsyncSession = Depends(get_db),
):
    """Track analytics event."""
    event = AnalyticsEvent(**event_data.model_dump())
    db.add(event)
    await db.commit()

    return {"message": "Event tracked successfully"}


@router.get("/events")
async def list_events(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    event_type: Optional[str] = None,
    user_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List analytics events (admin only)."""
    stmt = select(AnalyticsEvent)

    if event_type:
        stmt = stmt.where(AnalyticsEvent.event_type == event_type)

    if user_id:
        stmt = stmt.where(AnalyticsEvent.user_id == user_id)

    # Count total
    count_result = await db.execute(select(func.count(AnalyticsEvent.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(AnalyticsEvent.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    events = result.scalars().all()

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(e) for e in events]}


# Endpoints - AI Insights
@router.post("/insights", status_code=status.HTTP_201_CREATED)
async def create_insight(
    insight_data: AIInsightCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create AI insight."""
    insight = AIInsight(**insight_data.model_dump())
    db.add(insight)
    await db.commit()
    await db.refresh(insight)

    return to_dict(insight)


@router.get("/insights")
async def list_insights(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    insight_type: Optional[str] = None,
    category: Optional[str] = None,
    unread_only: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List AI insights (admin only)."""
    stmt = select(AIInsight)

    if insight_type:
        stmt = stmt.where(AIInsight.insight_type == insight_type)

    if category:
        stmt = stmt.where(AIInsight.category == category)

    if unread_only:
        stmt = stmt.where(AIInsight.is_read == False)

    # Count total
    count_result = await db.execute(select(func.count(AIInsight.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(AIInsight.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    insights = result.scalars().all()

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(i) for i in insights]}


@router.get("/insights/{insight_id}")
async def get_insight(
    insight_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get AI insight details."""
    stmt = select(AIInsight).where(AIInsight.id == insight_id)
    result = await db.execute(stmt)
    insight = result.scalars().first()

    if not insight:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Insight not found",
        )

    # Mark as read
    insight.is_read = True
    await db.commit()

    return to_dict(insight)


# Endpoints - Data Reports
@router.post("/reports", status_code=status.HTTP_201_CREATED)
async def create_report(
    report_data: DataReportCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create data report."""
    report = DataReport(**report_data.model_dump())
    db.add(report)
    await db.commit()
    await db.refresh(report)

    return to_dict(report)


@router.get("/reports")
async def list_reports(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    report_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List data reports (admin only)."""
    stmt = select(DataReport)

    if report_type:
        stmt = stmt.where(DataReport.report_type == report_type)

    # Count total
    count_result = await db.execute(select(func.count(DataReport.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(DataReport.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    reports = result.scalars().all()

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(r) for r in reports]}


@router.get("/reports/{report_id}")
async def get_report(
    report_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get data report details."""
    stmt = select(DataReport).where(DataReport.id == report_id)
    result = await db.execute(stmt)
    report = result.scalars().first()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )

    return to_dict(report)


@router.delete("/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_report(
    report_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Delete data report."""
    stmt = select(DataReport).where(DataReport.id == report_id)
    result = await db.execute(stmt)
    report = result.scalars().first()

    if not report:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )

    await db.delete(report)
    await db.commit()

    return None


# Endpoints - Dashboard
@router.get("/dashboard/stats")
async def get_dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get dashboard statistics."""
    # These are placeholder queries - replace with actual analytics logic
    from app.models.user import User as UserModel
    from app.models.booking import Booking
    from datetime import timedelta, timezone

    # Count users
    user_count_stmt = select(func.count(UserModel.id))
    user_result = await db.execute(user_count_stmt)
    total_users = user_result.scalar() or 0

    # Count events
    events_count_stmt = select(func.count(AnalyticsEvent.id))
    events_result = await db.execute(events_count_stmt)
    total_events = events_result.scalar() or 0

    # Count bookings
    bookings_count_stmt = select(func.count(Booking.id))
    bookings_result = await db.execute(bookings_count_stmt)
    total_bookings = bookings_result.scalar() or 0

    # Calculate total revenue
    revenue_stmt = select(func.sum(Booking.paid_amount))
    revenue_result = await db.execute(revenue_stmt)
    total_revenue = revenue_result.scalar() or 0.0

    # Active users today
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    active_stmt = select(func.count(UserModel.id)).where(UserModel.last_login >= today_start)
    active_result = await db.execute(active_stmt)
    active_users_today = active_result.scalar() or 0

    # New users today
    new_stmt = select(func.count(UserModel.id)).where(UserModel.created_at >= today_start)
    new_result = await db.execute(new_stmt)
    new_users_today = new_result.scalar() or 0

    return DashboardStatsResponse(
        total_users=total_users,
        total_events=total_events,
        total_bookings=total_bookings,
        total_revenue=total_revenue,
        active_users_today=active_users_today,
        new_users_today=new_users_today,
        average_session_duration=0.0,
    )


@router.get("/dashboard/trends")
async def get_trends(
    days: int = Query(30, ge=1, le=365),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get trend analysis data."""
    from datetime import timedelta, timezone

    start_date = datetime.now(timezone.utc) - timedelta(days=days)

    stmt = select(AnalyticsEvent).where(AnalyticsEvent.created_at >= start_date)
    result = await db.execute(stmt)
    events = result.scalars().all()

    return {
        "period_days": days,
        "total_events": len(events),
        "event_types": list(set(e.event_type for e in events)),
        "start_date": start_date,
        "end_date": datetime.now(timezone.utc),
    }


@router.post("/dashboard/export", status_code=status.HTTP_200_OK)
async def export_analytics(
    report_type: str = Query("csv"),
    start_date: datetime = Query(...),
    end_date: datetime = Query(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Export analytics data."""
    stmt = select(AnalyticsEvent).where(
        AnalyticsEvent.created_at.between(start_date, end_date)
    )
    result = await db.execute(stmt)
    events = result.scalars().all()

    # In production, generate actual CSV/JSON export
    return {
        "message": "Export requested",
        "format": report_type,
        "total_records": len(events),
        "start_date": start_date,
        "end_date": end_date,
    }
