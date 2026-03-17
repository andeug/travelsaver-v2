"""Tests for AIService — direct service-layer tests."""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.destination import Destination
from app.models.booking import Booking, BookingStatus, BookingType
from app.models.savings import SavingsGoal
from app.models.user import User
from app.services.ai_service import AIService, TripPlanningRequest


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_destination(db: AsyncSession, **overrides) -> Destination:
    defaults = dict(
        name="Diani Beach",
        slug=f"diani-beach-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="Stunning coastal paradise.",
        short_description="Tropical coast.",
        price_from=10000.0,
        rating=4.5,
        review_count=60,
        is_featured=True,
        is_active=True,
        latitude=-4.3167,
        longitude=39.5833,
        climate="tropical",
        best_season="Jan-Mar",
        safety_score=8.5,
        activities="swimming, snorkeling, diving",
    )
    defaults.update(overrides)
    d = Destination(**defaults)
    db.add(d)
    await db.flush()
    return d


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_recommendations_for_user(db: AsyncSession, test_user: User):
    """get_personalized_recommendations returns scored destinations."""
    await _create_destination(db)
    svc = AIService(db)
    recs = await svc.get_personalized_recommendations(test_user.id, limit=5)
    assert len(recs) >= 1
    rec = recs[0]
    assert rec.destination_name
    assert 0 <= rec.match_score <= 100
    assert rec.estimated_cost > 0


@pytest.mark.asyncio
async def test_plan_trip(db: AsyncSession, test_user: User):
    """plan_trip returns ranked recommendations within budget."""
    await _create_destination(db, price_from=8000.0)
    svc = AIService(db)
    request = TripPlanningRequest(budget=50000.0, duration_days=7, travelers_count=2)
    recs = await svc.plan_trip(test_user.id, request)
    assert len(recs) >= 1
    for rec in recs:
        assert rec.match_score >= 0
        assert rec.estimated_cost > 0
        assert rec.reasoning


@pytest.mark.asyncio
async def test_optimize_budget(db: AsyncSession):
    """optimize_budget returns a valid budget plan with breakdown."""
    dest = await _create_destination(db, price_from=20000.0)
    svc = AIService(db)
    plan = await svc.optimize_budget(dest.id, budget=50000.0, timeline_months=6)
    assert plan.destination == dest.name
    assert plan.estimated_total > 0
    assert "accommodation" in plan.breakdown
    assert "flights" in plan.breakdown
    assert plan.monthly_savings_required > 0
    assert len(plan.savings_timeline) == 6
    assert len(plan.tips) >= 1


@pytest.mark.asyncio
async def test_get_safety_advice(db: AsyncSession):
    """get_safety_advice returns safety info for a destination."""
    dest = await _create_destination(db, safety_score=9.0)
    svc = AIService(db)
    advice = await svc.get_safety_advice(dest.id)
    assert advice.destination == dest.name
    assert advice.safety_score == 9.0
    assert advice.risk_level == "very_low"
    assert len(advice.advisories) >= 1
    assert "police" in advice.emergency_contacts


@pytest.mark.asyncio
async def test_get_smart_alerts(db: AsyncSession, test_user: User):
    """get_smart_alerts returns at least the static price alert."""
    svc = AIService(db)
    alerts = await svc.get_smart_alerts(test_user.id)
    # There is always at least the static price_alert
    assert len(alerts) >= 1
    types = [a.type for a in alerts]
    assert "price_alert" in types
    for alert in alerts:
        assert alert.title
        assert alert.message
        assert alert.urgency in ("low", "medium", "high", "critical")


@pytest.mark.asyncio
async def test_recommendations_exclude_visited(db: AsyncSession, test_user: User):
    """get_personalized_recommendations excludes already-visited destinations."""
    dest = await _create_destination(db, name="Visited Place", price_from=5000.0)
    # Create a booking to mark the destination as visited
    booking = Booking(
        user_id=test_user.id,
        destination_id=dest.id,
        booking_type=BookingType.TRIP,
        booking_reference=f"VIS-{uuid.uuid4().hex[:8]}",
        total_amount=5000.0,
        paid_amount=5000.0,
        currency="KES",
        status=BookingStatus.CONFIRMED,
        start_date=datetime.now(timezone.utc) - timedelta(days=30),
        end_date=datetime.now(timezone.utc) - timedelta(days=23),
        travelers_count=1,
    )
    db.add(booking)
    await db.flush()

    svc = AIService(db)
    recs = await svc.get_personalized_recommendations(test_user.id)
    rec_ids = {r.destination_id for r in recs}
    assert dest.id not in rec_ids
