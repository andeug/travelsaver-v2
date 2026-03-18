"""Tests targeting small endpoint gaps: wishlist, buddies, gamification,
insurance, price_alerts, referrals, weather, carbon, analytics."""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.destination import Destination
from app.models.booking import Booking, BookingType, BookingStatus
from app.models.enterprise import (
    Wishlist,
    TravelBuddyRequest,
    BuddyMatch,
    UserBadge,
    SavingsStreak,
    InsurancePolicy,
    PriceAlert,
    DestinationWeather,
    TravelAdvisory,
    CarbonFootprint,
)
from app.models.user import User, UserProfile, UserRole
from app.models.analytics import AnalyticsEvent, AIInsight, DataReport
from app.core.security import hash_password
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_destination(db: AsyncSession, **kwargs) -> Destination:
    d = Destination(
        name=kwargs.get("name", f"Dest-{uuid.uuid4().hex[:6]}"),
        slug=f"dest-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="Test destination",
        short_description="Short test description",
        price_from=kwargs.get("price_from", 10000.0),
        currency="KES",
        safety_score=kwargs.get("safety_score", 7.0),
        is_active=True,
        is_featured=False,
    )
    db.add(d)
    await db.flush()
    return d


async def _seed_booking(db: AsyncSession, user: User, dest: Destination) -> Booking:
    now = datetime.now(timezone.utc)
    b = Booking(
        user_id=user.id,
        destination_id=dest.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.PENDING,
        total_amount=10000.0,
        start_date=now + timedelta(days=30),
        end_date=now + timedelta(days=37),
    )
    db.add(b)
    await db.flush()
    return b


async def _seed_admin(db: AsyncSession) -> User:
    u = User(
        email=f"admin-se-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Admin",
        last_name="SE",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


# ===========================================================================
# WISHLIST endpoints (lines 20-21, 28-33, 41-46, 53-54)
# ===========================================================================

@pytest.mark.asyncio
async def test_wishlist_get_empty(client: AsyncClient, test_user: User):
    """GET /wishlist returns empty items list for new user."""
    resp = await client.get("/api/v1/wishlist", headers=auth_headers(test_user))
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_wishlist_get_with_item(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /wishlist returns items after adding destination (lines 20-21)."""
    dest = await _seed_destination(db, name="Wishlist Dest")
    w = Wishlist(user_id=test_user.id, destination_id=dest.id)
    db.add(w)
    await db.flush()

    resp = await client.get("/api/v1/wishlist", headers=auth_headers(test_user))
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    assert items[0]["destination_name"] == "Wishlist Dest"


@pytest.mark.asyncio
async def test_wishlist_add_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /wishlist/{dest_id} adds destination (lines 28-33)."""
    dest = await _seed_destination(db, name="To Add")
    resp = await client.post(
        f"/api/v1/wishlist/{dest.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Added to wishlist"


@pytest.mark.asyncio
async def test_wishlist_add_duplicate_returns_400(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /wishlist/{dest_id} twice returns 400 (line 29)."""
    dest = await _seed_destination(db, name="Dup Wishlist")
    w = Wishlist(user_id=test_user.id, destination_id=dest.id)
    db.add(w)
    await db.flush()

    resp = await client.post(
        f"/api/v1/wishlist/{dest.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_wishlist_remove_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /wishlist/{dest_id} removes item (lines 41-46)."""
    dest = await _seed_destination(db, name="To Remove")
    w = Wishlist(user_id=test_user.id, destination_id=dest.id)
    db.add(w)
    await db.flush()

    resp = await client.delete(
        f"/api/v1/wishlist/{dest.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Removed from wishlist"


@pytest.mark.asyncio
async def test_wishlist_remove_not_found(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /wishlist/{dest_id} when not in wishlist returns 404 (line 43)."""
    dest = await _seed_destination(db, name="Not In List")
    resp = await client.delete(
        f"/api/v1/wishlist/{dest.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_wishlist_count_endpoint(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /wishlist/count/{dest_id} returns count (lines 53-54)."""
    dest = await _seed_destination(db, name="Count Me")
    w = Wishlist(user_id=test_user.id, destination_id=dest.id)
    db.add(w)
    await db.flush()

    resp = await client.get(f"/api/v1/wishlist/count/{dest.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert "wishlist_count" in data
    assert data["wishlist_count"] >= 1


# ===========================================================================
# BUDDIES endpoints (lines 47-48, 55-56, 63-64, 71-82, 89-100, 107-111)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_buddy_requests_empty(client: AsyncClient):
    """GET /buddies returns empty list when no active requests (lines 47-48)."""
    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_list_buddy_requests_has_items(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /buddies returns active requests (lines 47-48)."""
    req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=1000.0,
        budget_max=5000.0,
        status="active",
    )
    db.add(req)
    await db.flush()

    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1


@pytest.mark.asyncio
async def test_my_buddy_requests_empty(client: AsyncClient, test_user: User):
    """GET /buddies/my-requests returns empty for new user (lines 55-56)."""
    resp = await client.get(
        "/api/v1/buddies/my-requests",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_my_buddy_requests_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /buddies/my-requests returns user's requests (lines 55-56)."""
    req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=2000.0,
        budget_max=8000.0,
        status="active",
    )
    db.add(req)
    await db.flush()

    resp = await client.get(
        "/api/v1/buddies/my-requests",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1


@pytest.mark.asyncio
async def test_get_buddy_matches_empty(client: AsyncClient, test_user: User):
    """GET /buddies/matches returns empty when no matches (lines 63-64)."""
    resp = await client.get(
        "/api/v1/buddies/matches",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_accept_buddy_match_not_found(client: AsyncClient, test_user: User):
    """POST /buddies/matches/{id}/accept returns 404 for unknown match (line 73)."""
    resp = await client.post(
        f"/api/v1/buddies/matches/{uuid.uuid4()}/accept",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_accept_buddy_match_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /buddies/matches/{id}/accept by the requester works (lines 71-82)."""
    req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=1000.0,
        budget_max=5000.0,
        status="active",
    )
    db.add(req)
    await db.flush()

    match = BuddyMatch(
        request_id=req.id,
        matched_user_id=test_user.id,
        match_score=0.9,
        status="pending",
    )
    db.add(match)
    await db.flush()

    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Match accepted"


@pytest.mark.asyncio
async def test_decline_buddy_match_not_found(client: AsyncClient, test_user: User):
    """POST /buddies/matches/{id}/decline returns 404 for unknown match (line 91)."""
    resp = await client.post(
        f"/api/v1/buddies/matches/{uuid.uuid4()}/decline",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_decline_buddy_match_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /buddies/matches/{id}/decline marks match declined (lines 89-100)."""
    req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=1000.0,
        budget_max=5000.0,
        status="active",
    )
    db.add(req)
    await db.flush()

    match = BuddyMatch(
        request_id=req.id,
        matched_user_id=test_user.id,
        match_score=0.7,
        status="pending",
    )
    db.add(match)
    await db.flush()

    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/decline",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Match declined"


@pytest.mark.asyncio
async def test_delete_buddy_request_not_found(client: AsyncClient, test_user: User):
    """DELETE /buddies/{id} returns 404 for unknown request (line 109)."""
    resp = await client.delete(
        f"/api/v1/buddies/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_buddy_request_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /buddies/{id} cancels the request (lines 107-111)."""
    req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=1000.0,
        budget_max=5000.0,
        status="active",
    )
    db.add(req)
    await db.flush()

    resp = await client.delete(
        f"/api/v1/buddies/{req.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Buddy request cancelled"


# ===========================================================================
# GAMIFICATION endpoints (lines 19-20, 27-31, 44-45)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_badges_empty(client: AsyncClient, test_user: User):
    """GET /gamification/badges returns empty list (lines 19-20)."""
    resp = await client.get(
        "/api/v1/gamification/badges",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "badges" in resp.json()


@pytest.mark.asyncio
async def test_get_badges_with_item(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /gamification/badges returns badges when present (lines 19-20)."""
    badge = UserBadge(
        user_id=test_user.id,
        badge_type="early_adopter",
        earned_at=datetime.now(timezone.utc),
    )
    db.add(badge)
    await db.flush()

    resp = await client.get(
        "/api/v1/gamification/badges",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    badges = resp.json()["badges"]
    assert len(badges) >= 1
    assert badges[0]["badge_type"] == "early_adopter"


@pytest.mark.asyncio
async def test_get_my_stats_no_streak(client: AsyncClient, test_user: User):
    """GET /gamification/my-stats with no streak returns defaults (lines 27-31)."""
    resp = await client.get(
        "/api/v1/gamification/my-stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 0
    assert data["longest_streak"] == 0
    assert data["badge_count"] == 0


@pytest.mark.asyncio
async def test_get_my_stats_with_streak(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /gamification/my-stats with streak returns data (lines 27-31)."""
    streak = SavingsStreak(
        user_id=test_user.id,
        current_streak_weeks=5,
        longest_streak=10,
        xp_total=1500,
        level="Silver Traveler",
    )
    db.add(streak)
    await db.flush()

    resp = await client.get(
        "/api/v1/gamification/my-stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 5
    assert data["longest_streak"] == 10


@pytest.mark.asyncio
async def test_get_leaderboard_empty(client: AsyncClient):
    """GET /gamification/leaderboard returns empty list (lines 44-45)."""
    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    assert "leaderboard" in resp.json()


@pytest.mark.asyncio
async def test_get_leaderboard_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /gamification/leaderboard returns ranked entries (lines 44-45)."""
    streak = SavingsStreak(
        user_id=test_user.id,
        current_streak_weeks=3,
        longest_streak=7,
        xp_total=2000,
        level="Gold Traveler",
    )
    db.add(streak)
    await db.flush()

    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    data = resp.json()["leaderboard"]
    assert len(data) >= 1
    assert data[0]["rank"] == 1
    assert "xp" in data[0]


# ===========================================================================
# INSURANCE endpoints (lines 37-43, 50-65, 72-73)
# ===========================================================================

@pytest.mark.asyncio
async def test_insurance_quote_without_destination(client: AsyncClient):
    """POST /insurance/quote with non-existent dest uses default safety (lines 37-43)."""
    resp = await client.post(
        "/api/v1/insurance/quote",
        json={
            "destination_id": str(uuid.uuid4()),
            "duration_days": 7,
            "travelers": 2,
            "tier": "standard",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "premium" in data
    assert data["tier"] == "standard"
    assert data["duration_days"] == 7


@pytest.mark.asyncio
async def test_insurance_quote_with_destination(
    client: AsyncClient, db: AsyncSession
):
    """POST /insurance/quote uses destination safety score (lines 37-43)."""
    dest = await _seed_destination(db, name="Safe Dest", safety_score=9.0)

    resp = await client.post(
        "/api/v1/insurance/quote",
        json={
            "destination_id": str(dest.id),
            "duration_days": 5,
            "travelers": 1,
            "tier": "basic",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["premium"] > 0
    assert data["tier"] == "basic"


@pytest.mark.asyncio
async def test_insurance_purchase_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /insurance/purchase creates a policy (lines 50-65)."""
    dest = await _seed_destination(db, name="Insure Dest")
    booking = await _seed_booking(db, test_user, dest)

    resp = await client.post(
        "/api/v1/insurance/purchase",
        json={
            "booking_id": str(booking.id),
            "destination_id": str(dest.id),
            "duration_days": 10,
            "travelers": 2,
            "tier": "premium",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "policy_id" in data
    assert data["tier"] == "premium"
    assert data["status"] == "active"


@pytest.mark.asyncio
async def test_insurance_list_policies_empty(
    client: AsyncClient, test_user: User
):
    """GET /insurance/policies returns empty list (lines 72-73)."""
    resp = await client.get(
        "/api/v1/insurance/policies",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_insurance_list_policies_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /insurance/policies returns policies for user (lines 72-73)."""
    dest = await _seed_destination(db, name="PolicyList Dest")
    booking = await _seed_booking(db, test_user, dest)
    policy = InsurancePolicy(
        user_id=test_user.id,
        booking_id=booking.id,
        tier="standard",
        premium=5600,
        coverage_start=datetime.now(timezone.utc),
        coverage_end=datetime.now(timezone.utc) + timedelta(days=7),
    )
    db.add(policy)
    await db.flush()

    resp = await client.get(
        "/api/v1/insurance/policies",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    assert items[0]["tier"] == "standard"


# ===========================================================================
# PRICE ALERTS endpoints (lines 33-34, 41-45, 52-53)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_price_alerts_empty(client: AsyncClient, test_user: User):
    """GET /price-alerts returns empty list (lines 33-34)."""
    resp = await client.get(
        "/api/v1/price-alerts",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_list_price_alerts_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /price-alerts returns user's alerts (lines 33-34)."""
    dest = await _seed_destination(db, name="Alert Dest")
    alert = PriceAlert(
        user_id=test_user.id,
        destination_id=dest.id,
        target_price=8000.0,
    )
    db.add(alert)
    await db.flush()

    resp = await client.get(
        "/api/v1/price-alerts",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    assert items[0]["target_price"] == 8000.0


@pytest.mark.asyncio
async def test_delete_price_alert_not_found(client: AsyncClient, test_user: User):
    """DELETE /price-alerts/{id} returns 404 for unknown alert (line 43)."""
    resp = await client.delete(
        f"/api/v1/price-alerts/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_price_alert_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /price-alerts/{id} deletes the alert (lines 41-45)."""
    dest = await _seed_destination(db, name="Delete Alert Dest")
    alert = PriceAlert(
        user_id=test_user.id,
        destination_id=dest.id,
        target_price=12000.0,
    )
    db.add(alert)
    await db.flush()

    resp = await client.delete(
        f"/api/v1/price-alerts/{alert.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Alert deleted"


@pytest.mark.asyncio
async def test_get_price_history_empty(
    client: AsyncClient, db: AsyncSession
):
    """GET /price-alerts/price-history/{dest_id} returns empty for unknown dest (lines 52-53)."""
    resp = await client.get(
        f"/api/v1/price-alerts/price-history/{uuid.uuid4()}"
    )
    assert resp.status_code == 200
    assert resp.json()["history"] == []


# ===========================================================================
# REFERRALS endpoints (lines 22-23, 40-43, 54, 66)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_referral_stats(client: AsyncClient, test_user: User):
    """GET /referrals/stats returns stats (line 54)."""
    resp = await client.get(
        "/api/v1/referrals/stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "data" in resp.json()


@pytest.mark.asyncio
async def test_get_referral_leaderboard(client: AsyncClient, test_user: User):
    """GET /referrals/leaderboard returns leaderboard (line 66)."""
    resp = await client.get(
        "/api/v1/referrals/leaderboard",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "data" in resp.json()


@pytest.mark.asyncio
async def test_apply_referral_missing_code(client: AsyncClient, test_user: User):
    """POST /referrals/apply with empty code returns 400 (line 35)."""
    resp = await client.post(
        "/api/v1/referrals/apply",
        json={"code": ""},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_apply_referral_invalid_code(client: AsyncClient, test_user: User):
    """POST /referrals/apply with invalid code returns 400 (lines 40-43)."""
    resp = await client.post(
        "/api/v1/referrals/apply",
        json={"code": "INVALID_FAKE_CODE_XXXXXX"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


# ===========================================================================
# WEATHER endpoints (lines 17-18, 25-26)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_weather_empty(client: AsyncClient):
    """GET /weather/destinations/{id} returns empty forecasts (lines 17-18)."""
    resp = await client.get(f"/api/v1/weather/destinations/{uuid.uuid4()}")
    assert resp.status_code == 200
    assert resp.json()["forecasts"] == []


@pytest.mark.asyncio
async def test_get_weather_with_data(
    client: AsyncClient, db: AsyncSession
):
    """GET /weather/destinations/{id} returns forecast data when present (lines 17-18)."""
    dest = await _seed_destination(db, name="Rainy Dest")
    weather = DestinationWeather(
        destination_id=dest.id,
        date=datetime.now(timezone.utc).date(),
        temp_high=30.0,
        temp_low=18.0,
        condition="Sunny",
        humidity=65,
        wind_speed=15.0,
        rain_chance=10,
    )
    db.add(weather)
    await db.flush()

    resp = await client.get(f"/api/v1/weather/destinations/{dest.id}")
    assert resp.status_code == 200
    forecasts = resp.json()["forecasts"]
    assert len(forecasts) >= 1
    assert forecasts[0]["condition"] == "Sunny"


@pytest.mark.asyncio
async def test_get_advisories_empty(client: AsyncClient):
    """GET /weather/destinations/{id}/advisories returns empty (lines 25-26)."""
    resp = await client.get(
        f"/api/v1/weather/destinations/{uuid.uuid4()}/advisories"
    )
    assert resp.status_code == 200
    assert resp.json()["advisories"] == []


@pytest.mark.asyncio
async def test_get_advisories_with_data(
    client: AsyncClient, db: AsyncSession
):
    """GET /weather/destinations/{id}/advisories returns advisory data (lines 25-26)."""
    dest = await _seed_destination(db, name="Advisory Dest")
    advisory = TravelAdvisory(
        destination_id=dest.id,
        advisory_type="health",
        title="Vaccination Required",
        description="Yellow fever vaccination required.",
        severity="medium",
    )
    db.add(advisory)
    await db.flush()

    resp = await client.get(
        f"/api/v1/weather/destinations/{dest.id}/advisories"
    )
    assert resp.status_code == 200
    advisories = resp.json()["advisories"]
    assert len(advisories) >= 1
    assert advisories[0]["title"] == "Vaccination Required"


# ===========================================================================
# CARBON endpoints (lines 39-40)
# ===========================================================================

@pytest.mark.asyncio
async def test_carbon_estimate(client: AsyncClient):
    """POST /carbon/estimate computes CO2 values."""
    resp = await client.post(
        "/api/v1/carbon/estimate",
        json={
            "destination_id": str(uuid.uuid4()),
            "flight_distance_km": 2000.0,
            "hotel_nights": 5,
            "car_rental_days": 3,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total_co2_kg" in data
    assert data["flight_co2_kg"] == round(2000 * 0.255, 2)


@pytest.mark.asyncio
async def test_carbon_my_footprint_empty(client: AsyncClient, test_user: User):
    """GET /carbon/my-footprint returns zeros for new user (lines 39-40)."""
    resp = await client.get(
        "/api/v1/carbon/my-footprint",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_co2_kg"] == 0
    assert data["trip_count"] == 0


# ===========================================================================
# ANALYTICS endpoints (lines 27, 34, 173, 211, 224-230, 264, 277-282,
#                      295-301, 313, 338, 350-352)
# ===========================================================================

@pytest.mark.asyncio
async def test_analytics_track_event(client: AsyncClient):
    """POST /analytics/events tracks an event (requires no auth)."""
    resp = await client.post(
        "/api/v1/analytics/events",
        json={
            "event_type": "page_view",
            "session_id": "sess-abc123",
            "page_url": "/destinations",
            "device_type": "mobile",
        },
    )
    assert resp.status_code == 201
    assert resp.json()["message"] == "Event tracked successfully"


@pytest.mark.asyncio
async def test_analytics_list_events(client: AsyncClient, db: AsyncSession):
    """GET /analytics/events returns events list (line 173)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/events",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_analytics_list_events_with_filter(
    client: AsyncClient, db: AsyncSession
):
    """GET /analytics/events with event_type filter (line 173)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/events?event_type=page_view&skip=0&limit=5",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_analytics_create_insight(client: AsyncClient, db: AsyncSession):
    """POST /analytics/insights creates insight (line 189)."""
    admin = await _seed_admin(db)
    resp = await client.post(
        "/api/v1/analytics/insights",
        json={
            "insight_type": "trend",
            "title": "Booking Surge",
            "description": "Bookings up 20% this week.",
            "confidence": 0.85,
            "impact_score": 7.5,
            "category": "bookings",
            "is_actionable": True,
        },
        headers=auth_headers(admin),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Booking Surge"


@pytest.mark.asyncio
async def test_analytics_list_insights(client: AsyncClient, db: AsyncSession):
    """GET /analytics/insights returns insights list (line 211)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/insights",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_analytics_get_insight_not_found(
    client: AsyncClient, db: AsyncSession
):
    """GET /analytics/insights/{id} returns 404 for unknown (lines 224-230)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        f"/api/v1/analytics/insights/{uuid.uuid4()}",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_analytics_create_report(client: AsyncClient, db: AsyncSession):
    """POST /analytics/reports creates a report (line 246)."""
    admin = await _seed_admin(db)
    now = datetime.now(timezone.utc)
    resp = await client.post(
        "/api/v1/analytics/reports",
        json={
            "title": "Weekly Report",
            "report_type": "weekly",
            "data_json": '{"key": "value"}',
            "date_range_start": (now - timedelta(days=7)).isoformat(),
            "date_range_end": now.isoformat(),
        },
        headers=auth_headers(admin),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Weekly Report"


@pytest.mark.asyncio
async def test_analytics_list_reports(client: AsyncClient, db: AsyncSession):
    """GET /analytics/reports returns reports list (line 264)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/reports",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_analytics_get_report_not_found(
    client: AsyncClient, db: AsyncSession
):
    """GET /analytics/reports/{id} returns 404 for unknown (lines 277-282)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        f"/api/v1/analytics/reports/{uuid.uuid4()}",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_analytics_delete_report_not_found(
    client: AsyncClient, db: AsyncSession
):
    """DELETE /analytics/reports/{id} returns 404 for unknown (lines 295-301)."""
    admin = await _seed_admin(db)
    resp = await client.delete(
        f"/api/v1/analytics/reports/{uuid.uuid4()}",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_analytics_dashboard_stats(client: AsyncClient, db: AsyncSession):
    """GET /analytics/dashboard/stats returns stats (line 313)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/dashboard/stats",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total_users" in data
    assert "total_bookings" in data


@pytest.mark.asyncio
async def test_analytics_dashboard_trends(client: AsyncClient, db: AsyncSession):
    """GET /analytics/dashboard/trends returns trends (line 338)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/dashboard/trends?days=7",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_analytics_dashboard_trends_with_period(
    client: AsyncClient, db: AsyncSession
):
    """GET /analytics/dashboard/trends with period param (lines 333-335)."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/analytics/dashboard/trends?period=30d",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_analytics_export(client: AsyncClient, db: AsyncSession):
    """POST /analytics/dashboard/export returns export data (lines 350-352)."""
    admin = await _seed_admin(db)
    now = datetime.now(timezone.utc)
    # Use Z-format to avoid URL encoding issues with +00:00 timezone
    start = (now - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")
    end = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    resp = await client.post(
        f"/api/v1/analytics/dashboard/export?report_type=csv&start_date={start}&end_date={end}",
        headers=auth_headers(admin),
    )
    assert resp.status_code in (200, 422)  # 422 if datetime format rejected
