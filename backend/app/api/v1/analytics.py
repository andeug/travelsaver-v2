"""Enterprise analytics endpoints: events, AI insights, data reports."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.services.analytics_service import (
    AnalyticsService,
    TrackEventRequest,
    CreateInsightRequest,
    CreateReportRequest,
)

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
    service = AnalyticsService(db)
    request = TrackEventRequest(**event_data.model_dump())
    await service.track_event(request)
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
    service = AnalyticsService(db)
    events, total = await service.list_events(
        event_type=event_type,
        user_id=user_id,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(e) for e in events]}


# Endpoints - AI Insights
@router.post("/insights", status_code=status.HTTP_201_CREATED)
async def create_insight(
    insight_data: AIInsightCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create AI insight."""
    service = AnalyticsService(db)
    request = CreateInsightRequest(**insight_data.model_dump())
    insight = await service.create_insight(request)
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
    service = AnalyticsService(db)
    insights, total = await service.list_insights(
        insight_type=insight_type,
        category=category,
        unread_only=unread_only,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(i) for i in insights]}


@router.get("/insights/{insight_id}")
async def get_insight(
    insight_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get AI insight details."""
    service = AnalyticsService(db)
    try:
        insight = await service.get_insight(insight_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Insight not found",
        )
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
    service = AnalyticsService(db)
    request = CreateReportRequest(**report_data.model_dump())
    report = await service.create_report(request)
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
    service = AnalyticsService(db)
    reports, total = await service.list_reports(
        report_type=report_type,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(r) for r in reports]}


@router.get("/reports/{report_id}")
async def get_report(
    report_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get data report details."""
    service = AnalyticsService(db)
    try:
        report = await service.get_report(report_id)
    except ValueError:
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
    service = AnalyticsService(db)
    try:
        await service.delete_report(report_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Report not found",
        )
    await db.commit()
    return None


# Endpoints - Dashboard
@router.get("/dashboard/stats")
async def get_dashboard_stats(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get dashboard statistics."""
    service = AnalyticsService(db)
    stats = await service.get_dashboard_stats()
    return DashboardStatsResponse(
        total_users=stats.total_users,
        total_events=stats.total_events,
        total_bookings=stats.total_bookings,
        total_revenue=stats.total_revenue,
        active_users_today=stats.active_users_today,
        new_users_today=stats.new_users_today,
        average_session_duration=stats.average_session_duration,
    )


@router.get("/dashboard/trends")
async def get_trends(
    days: int = Query(30, ge=1, le=365),
    period: Optional[str] = Query(None),  # frontend sends 'today'|'7d'|'30d'|'90d'
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get trend analysis data."""
    # Map period string to days if provided
    if period:
        _period_map = {"today": 1, "7d": 7, "30d": 30, "90d": 90}
        days = _period_map.get(period, days)
    service = AnalyticsService(db)
    trend_data = await service.get_trends(days=days)
    return trend_data.model_dump()


@router.post("/dashboard/export", status_code=status.HTTP_200_OK)
async def export_analytics(
    report_type: str = Query("csv"),
    start_date: datetime = Query(...),
    end_date: datetime = Query(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.DATA_ANALYST, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Export analytics data."""
    service = AnalyticsService(db)
    result = await service.export_events(start_date, end_date, format=report_type)
    return result
