"""Tests for AnalyticsService — direct service-layer tests."""
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.services.analytics_service import (
    AnalyticsService,
    TrackEventRequest,
    CreateInsightRequest,
)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_track_event(db: AsyncSession):
    """track_event persists an analytics event and returns it."""
    svc = AnalyticsService(db)
    req = TrackEventRequest(
        event_type="page_view",
        user_id="user-abc",
        page_url="/destinations",
        device_type="desktop",
        country="Kenya",
    )
    event = await svc.track_event(req)
    assert event.id is not None
    assert (event.event_type.value if hasattr(event.event_type, 'value') else event.event_type) == "page_view"
    assert event.user_id == "user-abc"
    assert event.country == "Kenya"


@pytest.mark.asyncio
async def test_get_dashboard_stats(db: AsyncSession, test_user: User):
    """get_dashboard_stats returns aggregate statistics."""
    svc = AnalyticsService(db)
    stats = await svc.get_dashboard_stats()
    assert stats.total_users >= 1  # test_user exists
    assert stats.total_events >= 0
    assert stats.total_bookings >= 0
    assert stats.total_revenue >= 0.0
    assert stats.average_session_duration >= 0.0


@pytest.mark.asyncio
async def test_get_trends(db: AsyncSession):
    """get_trends returns trend data with daily counts."""
    svc = AnalyticsService(db)
    # Track a few events so there is data
    await svc.track_simple("page_view", user_id="u1")
    await svc.track_simple("search", user_id="u2")

    trends = await svc.get_trends(days=7)
    assert trends.period_days == 7
    assert trends.total_events >= 2
    assert isinstance(trends.event_types, list)
    assert isinstance(trends.daily_counts, list)


@pytest.mark.asyncio
async def test_create_insight(db: AsyncSession):
    """create_insight persists an AI insight."""
    svc = AnalyticsService(db)
    req = CreateInsightRequest(
        insight_type="trend",
        title="Revenue Surge",
        description="Revenue increased 30% this week.",
        confidence=0.9,
        impact_score=8.0,
        category="revenue",
        is_actionable=True,
    )
    insight = await svc.create_insight(req)
    assert insight.id is not None
    assert insight.title == "Revenue Surge"
    assert insight.confidence == 0.9
    assert insight.is_read is False


@pytest.mark.asyncio
async def test_export_events(db: AsyncSession):
    """export_events returns records within the date range."""
    svc = AnalyticsService(db)
    # Create events
    await svc.track_simple("login", user_id="export-user")
    await svc.track_simple("signup", user_id="export-user2")

    now = datetime.now(timezone.utc)
    start = now - timedelta(hours=1)
    end = now + timedelta(hours=1)

    export = await svc.export_events(start, end)
    assert export["format"] == "json"
    assert export["total_records"] >= 2
    assert isinstance(export["data"], list)
    assert "event_type" in export["data"][0]
