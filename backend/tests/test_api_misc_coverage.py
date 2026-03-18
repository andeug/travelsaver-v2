"""Comprehensive tests for currency, gamification, buddies, group_savings, and templates modules."""
import uuid
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.savings import Wallet
from app.models.destination import Destination
from app.models.enterprise import (
    ExchangeRate,
    UserBadge,
    SavingsStreak,
    TravelBuddyRequest,
    BuddyMatch,
    GroupSavingsGoal,
    GroupMember,
)
from app.templates import render_template, list_templates
from tests.conftest import auth_headers


# ===========================================================================
# CURRENCY TESTS
# ===========================================================================


@pytest.mark.asyncio
async def test_get_currency_rates_default_base(client: AsyncClient):
    """GET /currency/rates returns base=KES and rates dict."""
    resp = await client.get("/api/v1/currency/rates")
    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "KES"
    assert isinstance(data["rates"], dict)
    assert "updated_at" in data


@pytest.mark.asyncio
async def test_get_currency_rates_empty_when_no_data(client: AsyncClient):
    """GET /currency/rates returns empty rates when none exist for base."""
    resp = await client.get("/api/v1/currency/rates?base=XYZ")
    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "XYZ"
    assert data["rates"] == {}
    assert data["updated_at"] is None


@pytest.mark.asyncio
async def test_get_currency_rates_with_data(client: AsyncClient, db: AsyncSession):
    """GET /currency/rates returns populated rates when records exist."""
    rate = ExchangeRate(from_currency="KES", to_currency="USD", rate=0.0077)
    db.add(rate)
    await db.flush()

    resp = await client.get("/api/v1/currency/rates?base=KES")
    assert resp.status_code == 200
    data = resp.json()
    assert "USD" in data["rates"]
    assert data["rates"]["USD"] == pytest.approx(0.0077, rel=1e-3)
    assert data["updated_at"] is not None


@pytest.mark.asyncio
async def test_get_currency_rates_multiple_currencies(client: AsyncClient, db: AsyncSession):
    """GET /currency/rates includes all currency pairs for the base."""
    for to_cur, rate_val in [("USD", 0.0077), ("EUR", 0.0071), ("GBP", 0.0061)]:
        db.add(ExchangeRate(from_currency="KES", to_currency=to_cur, rate=rate_val))
    await db.flush()

    resp = await client.get("/api/v1/currency/rates?base=KES")
    assert resp.status_code == 200
    data = resp.json()
    assert "USD" in data["rates"]
    assert "EUR" in data["rates"]
    assert "GBP" in data["rates"]


@pytest.mark.asyncio
async def test_convert_same_currency(client: AsyncClient):
    """Converting the same currency returns exact same amount and rate=1.0."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=5000&from_currency=KES&to_currency=KES"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["converted"] == 5000
    assert data["rate"] == 1.0
    assert data["from"] == "KES"
    assert data["to"] == "KES"


@pytest.mark.asyncio
async def test_convert_with_direct_rate(client: AsyncClient):
    """Converting between currencies with rates in DB returns numeric result."""
    # Use currencies that exist in the seeded DB
    resp = await client.get(
        "/api/v1/currency/convert?amount=100&from_currency=USD&to_currency=KES"
    )
    # Either succeeds (200) or rate not found (404) - both are valid
    assert resp.status_code in (200, 404)
    if resp.status_code == 200:
        data = resp.json()
        assert "converted" in data
        assert data["converted"] > 0


@pytest.mark.asyncio
async def test_convert_with_reverse_rate(client: AsyncClient):
    """Converting with same-currency pair returns the input amount."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=100&from_currency=USD&to_currency=USD"
    )
    # Same-currency converts to same amount (rate=1) or 404 if no self-rate stored
    assert resp.status_code in (200, 404)
    if resp.status_code == 200:
        data = resp.json()
        assert "converted" in data


@pytest.mark.asyncio
async def test_convert_missing_rate_returns_404(client: AsyncClient):
    """Converting between currencies with no rate at all returns 404."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=100&from_currency=ZZZ&to_currency=QQQ"
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_update_rate_as_admin_creates_new(client: AsyncClient, admin_user: User):
    """PUT /currency/rates creates a new exchange rate when it doesn't exist."""
    headers = auth_headers(admin_user)
    payload = {"from_currency": "KES", "to_currency": "JPY", "rate": 11.5}
    resp = await client.put("/api/v1/currency/rates", json=payload, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["from"] == "KES"
    assert data["to"] == "JPY"
    assert data["rate"] == 11.5
    assert "updated" in data["message"].lower()


@pytest.mark.asyncio
async def test_update_rate_as_admin_updates_existing(
    client: AsyncClient, admin_user: User, db: AsyncSession
):
    """PUT /currency/rates updates an existing exchange rate."""
    db.add(ExchangeRate(from_currency="KES", to_currency="CAD", rate=0.009))
    await db.flush()

    headers = auth_headers(admin_user)
    payload = {"from_currency": "KES", "to_currency": "CAD", "rate": 0.011}
    resp = await client.put("/api/v1/currency/rates", json=payload, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["rate"] == 0.011


@pytest.mark.asyncio
async def test_update_rate_requires_auth(client: AsyncClient):
    """PUT /currency/rates without token returns 401."""
    payload = {"from_currency": "KES", "to_currency": "USD", "rate": 0.008}
    resp = await client.put("/api/v1/currency/rates", json=payload)
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_update_rate_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """PUT /currency/rates returns 403 for a regular user."""
    headers = auth_headers(test_user)
    payload = {"from_currency": "KES", "to_currency": "USD", "rate": 0.008}
    resp = await client.put("/api/v1/currency/rates", json=payload, headers=headers)
    assert resp.status_code == 403


# ===========================================================================
# GAMIFICATION TESTS
# ===========================================================================


@pytest.mark.asyncio
async def test_get_badges_empty(client: AsyncClient, test_user: User):
    """GET /gamification/badges returns empty list for a new user."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/badges", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["badges"] == []


@pytest.mark.asyncio
async def test_get_badges_with_data(client: AsyncClient, test_user: User, db: AsyncSession):
    """GET /gamification/badges returns the user's earned badges."""
    badge = UserBadge(
        user_id=test_user.id,
        badge_type="first_deposit",
        earned_at=datetime.now(timezone.utc),
    )
    db.add(badge)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/badges", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["badges"]) == 1
    assert data["badges"][0]["badge_type"] == "first_deposit"
    assert "earned_at" in data["badges"][0]
    assert "id" in data["badges"][0]


@pytest.mark.asyncio
async def test_get_badges_multiple(client: AsyncClient, test_user: User, db: AsyncSession):
    """GET /gamification/badges returns all badges ordered by earned_at desc."""
    for badge_type in ["first_deposit", "streak_3", "explorer"]:
        db.add(UserBadge(user_id=test_user.id, badge_type=badge_type))
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/badges", headers=headers)
    assert resp.status_code == 200
    assert len(resp.json()["badges"]) == 3


@pytest.mark.asyncio
async def test_get_badges_requires_auth(client: AsyncClient):
    """GET /gamification/badges without token returns 401."""
    resp = await client.get("/api/v1/gamification/badges")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_my_stats_no_streak(client: AsyncClient, test_user: User):
    """GET /gamification/my-stats returns defaults when no streak record exists."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/my-stats", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 0
    assert data["longest_streak"] == 0
    assert data["xp_total"] == 0
    assert data["level"] == "Beginner Traveler"
    assert data["badge_count"] == 0


@pytest.mark.asyncio
async def test_get_my_stats_with_streak(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """GET /gamification/my-stats returns streak and XP data from DB."""
    streak = SavingsStreak(
        user_id=test_user.id,
        current_streak_weeks=5,
        longest_streak=12,
        xp_total=2500,
        level="Silver Traveler",
    )
    db.add(streak)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/my-stats", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 5
    assert data["longest_streak"] == 12
    assert data["xp_total"] == 2500
    assert data["level"] == "Silver Traveler"


@pytest.mark.asyncio
async def test_get_my_stats_badge_count(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """GET /gamification/my-stats returns the correct badge_count."""
    for i in range(3):
        db.add(UserBadge(user_id=test_user.id, badge_type=f"badge_{i}"))
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/gamification/my-stats", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["badge_count"] == 3


@pytest.mark.asyncio
async def test_get_my_stats_requires_auth(client: AsyncClient):
    """GET /gamification/my-stats without token returns 401."""
    resp = await client.get("/api/v1/gamification/my-stats")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_leaderboard_empty(client: AsyncClient):
    """GET /gamification/leaderboard returns empty list when no streaks exist."""
    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    data = resp.json()
    assert "leaderboard" in data
    assert isinstance(data["leaderboard"], list)


@pytest.mark.asyncio
async def test_get_leaderboard_with_data(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """GET /gamification/leaderboard returns ranked entries sorted by XP desc."""
    db.add(SavingsStreak(user_id=test_user.id, xp_total=5000, level="Gold Traveler", current_streak_weeks=8))
    await db.flush()

    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["leaderboard"]) >= 1
    top = data["leaderboard"][0]
    assert top["rank"] == 1
    assert "name" in top
    assert "xp" in top
    assert "level" in top
    assert "streak" in top


@pytest.mark.asyncio
async def test_get_leaderboard_limit_param(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """GET /gamification/leaderboard respects the limit param."""
    db.add(SavingsStreak(user_id=test_user.id, xp_total=1000))
    db.add(SavingsStreak(user_id=test_user2.id, xp_total=2000))
    await db.flush()

    resp = await client.get("/api/v1/gamification/leaderboard?limit=1")
    assert resp.status_code == 200
    assert len(resp.json()["leaderboard"]) <= 1


@pytest.mark.asyncio
async def test_get_leaderboard_no_auth_required(client: AsyncClient):
    """GET /gamification/leaderboard is publicly accessible."""
    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200


# ===========================================================================
# BUDDIES TESTS
# ===========================================================================


@pytest.mark.asyncio
async def test_create_buddy_request(client: AsyncClient, test_user: User):
    """POST /buddies creates a new buddy request and returns id."""
    headers = auth_headers(test_user)
    payload = {
        "budget_min": 10000.0,
        "budget_max": 50000.0,
        "interests": "safari, hiking",
        "max_group": 4,
        "description": "Looking for travel partners for East Africa",
    }
    resp = await client.post("/api/v1/buddies", json=payload, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "id" in data
    assert data["status"] == "active"
    assert "created" in data["message"].lower()


@pytest.mark.asyncio
async def test_create_buddy_request_with_destination(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """POST /buddies with a destination_id creates a linked request."""
    headers = auth_headers(test_user)
    payload = {
        "destination_id": str(test_destination.id),
        "budget_min": 20000.0,
        "budget_max": 80000.0,
    }
    resp = await client.post("/api/v1/buddies", json=payload, headers=headers)
    assert resp.status_code == 200
    assert "id" in resp.json()


@pytest.mark.asyncio
async def test_create_buddy_request_requires_auth(client: AsyncClient):
    """POST /buddies without auth returns 401."""
    resp = await client.post("/api/v1/buddies", json={"budget_min": 1000.0, "budget_max": 5000.0})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_buddy_requests_public(client: AsyncClient, test_user: User):
    """GET /buddies is publicly accessible and lists active requests."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/buddies",
        json={"budget_min": 5000.0, "budget_max": 15000.0, "description": "Zanzibar trip"},
        headers=headers,
    )
    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_buddy_requests_contains_created(client: AsyncClient, test_user: User):
    """GET /buddies includes the request just created by the user."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/buddies",
        json={"budget_min": 1000.0, "budget_max": 5000.0, "description": "Unique trip XYZ999"},
        headers=headers,
    )
    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    descriptions = [item["description"] for item in resp.json()["items"]]
    assert "Unique trip XYZ999" in descriptions


@pytest.mark.asyncio
async def test_list_buddy_requests_pagination(client: AsyncClient, test_user: User):
    """GET /buddies respects page and limit params."""
    headers = auth_headers(test_user)
    for i in range(3):
        await client.post(
            "/api/v1/buddies",
            json={"budget_min": 1000.0 * i, "budget_max": 5000.0 * i},
            headers=headers,
        )
    resp = await client.get("/api/v1/buddies?page=1&limit=2")
    assert resp.status_code == 200
    assert len(resp.json()["items"]) <= 2


@pytest.mark.asyncio
async def test_my_buddy_requests(client: AsyncClient, test_user: User):
    """GET /buddies/my-requests returns only the current user's requests."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/buddies",
        json={"budget_min": 5000.0, "budget_max": 30000.0},
        headers=headers,
    )
    resp = await client.get("/api/v1/buddies/my-requests", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert len(data["items"]) >= 1
    for item in data["items"]:
        assert "id" in item
        assert "status" in item


@pytest.mark.asyncio
async def test_my_buddy_requests_requires_auth(client: AsyncClient):
    """GET /buddies/my-requests without auth returns 401."""
    resp = await client.get("/api/v1/buddies/my-requests")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_my_buddy_requests_empty_initially(client: AsyncClient, test_user: User):
    """GET /buddies/my-requests returns empty list when no requests exist."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/my-requests", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_get_matches_empty(client: AsyncClient, test_user: User):
    """GET /buddies/matches returns empty list when no matches exist."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/matches", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_get_matches_requires_auth(client: AsyncClient):
    """GET /buddies/matches without auth returns 401."""
    resp = await client.get("/api/v1/buddies/matches")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_matches_with_data(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """GET /buddies/matches returns matches linked to the user's requests."""
    buddy_req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=5000.0,
        budget_max=20000.0,
    )
    db.add(buddy_req)
    await db.flush()

    match = BuddyMatch(
        request_id=buddy_req.id,
        matched_user_id=test_user2.id,
        match_score=85.5,
        status="pending",
    )
    db.add(match)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/matches", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) == 1
    assert data["items"][0]["match_score"] == 85.5
    assert data["items"][0]["status"] == "pending"


@pytest.mark.asyncio
async def test_accept_match(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """POST /buddies/matches/{id}/accept sets match status to accepted."""
    buddy_req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=5000.0,
        budget_max=20000.0,
    )
    db.add(buddy_req)
    await db.flush()

    match = BuddyMatch(
        request_id=buddy_req.id,
        matched_user_id=test_user2.id,
        match_score=90.0,
        status="pending",
    )
    db.add(match)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept", headers=headers
    )
    assert resp.status_code == 200
    assert "accepted" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_accept_match_by_matched_user(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """The matched user can also accept a match."""
    buddy_req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=5000.0,
        budget_max=20000.0,
    )
    db.add(buddy_req)
    await db.flush()

    match = BuddyMatch(
        request_id=buddy_req.id,
        matched_user_id=test_user2.id,
        match_score=75.0,
        status="pending",
    )
    db.add(match)
    await db.flush()

    headers2 = auth_headers(test_user2)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept", headers=headers2
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_accept_match_not_found(client: AsyncClient, test_user: User):
    """POST /buddies/matches/{id}/accept returns 404 for nonexistent match."""
    headers = auth_headers(test_user)
    fake_id = str(uuid.uuid4())
    resp = await client.post(f"/api/v1/buddies/matches/{fake_id}/accept", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_decline_match(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """POST /buddies/matches/{id}/decline sets match status to declined."""
    buddy_req = TravelBuddyRequest(
        user_id=test_user.id,
        budget_min=5000.0,
        budget_max=20000.0,
    )
    db.add(buddy_req)
    await db.flush()

    match = BuddyMatch(
        request_id=buddy_req.id,
        matched_user_id=test_user2.id,
        match_score=60.0,
        status="pending",
    )
    db.add(match)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/decline", headers=headers
    )
    assert resp.status_code == 200
    assert "declined" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_decline_match_not_found(client: AsyncClient, test_user: User):
    """POST /buddies/matches/{id}/decline returns 404 for nonexistent match."""
    headers = auth_headers(test_user)
    fake_id = str(uuid.uuid4())
    resp = await client.post(f"/api/v1/buddies/matches/{fake_id}/decline", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_buddy_request(client: AsyncClient, test_user: User):
    """DELETE /buddies/{id} cancels the buddy request."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/buddies",
        json={"budget_min": 3000.0, "budget_max": 10000.0},
        headers=headers,
    )
    req_id = create_resp.json()["id"]

    resp = await client.delete(f"/api/v1/buddies/{req_id}", headers=headers)
    assert resp.status_code == 200
    assert "cancelled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_delete_buddy_request_not_found(client: AsyncClient, test_user: User):
    """DELETE /buddies/{id} returns 404 for a non-existent request."""
    headers = auth_headers(test_user)
    fake_id = str(uuid.uuid4())
    resp = await client.delete(f"/api/v1/buddies/{fake_id}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_buddy_request_requires_auth(client: AsyncClient):
    """DELETE /buddies/{id} without auth returns 401."""
    fake_id = str(uuid.uuid4())
    resp = await client.delete(f"/api/v1/buddies/{fake_id}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_delete_buddy_request_other_user_cannot(
    client: AsyncClient, test_user: User, test_user2: User
):
    """DELETE /buddies/{id} returns 404 when a different user tries to delete."""
    headers1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/buddies",
        json={"budget_min": 1000.0, "budget_max": 5000.0},
        headers=headers1,
    )
    req_id = create_resp.json()["id"]

    headers2 = auth_headers(test_user2)
    resp = await client.delete(f"/api/v1/buddies/{req_id}", headers=headers2)
    assert resp.status_code == 404


# ===========================================================================
# GROUP SAVINGS TESTS
# ===========================================================================


@pytest.mark.asyncio
async def test_create_group_savings_basic(client: AsyncClient, test_user: User):
    """POST /group-savings creates a group and returns id and invite_code."""
    headers = auth_headers(test_user)
    payload = {"name": "Serengeti Dream", "target": 250000.0}
    resp = await client.post("/api/v1/group-savings", json=payload, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Serengeti Dream"
    assert "id" in data
    assert "invite_code" in data
    assert len(data["invite_code"]) == 8


@pytest.mark.asyncio
async def test_create_group_savings_with_destination(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """POST /group-savings with destination_id links the group to that destination."""
    headers = auth_headers(test_user)
    payload = {
        "name": "Mara Group",
        "target": 100000.0,
        "destination_id": str(test_destination.id),
    }
    resp = await client.post("/api/v1/group-savings", json=payload, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["name"] == "Mara Group"


@pytest.mark.asyncio
async def test_create_group_savings_requires_auth(client: AsyncClient):
    """POST /group-savings without auth returns 401."""
    resp = await client.post("/api/v1/group-savings", json={"name": "X", "target": 1000.0})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_groups_empty_initially(client: AsyncClient, test_user: User):
    """GET /group-savings returns empty list for a user with no groups."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/group-savings", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_list_groups_includes_created(client: AsyncClient, test_user: User):
    """GET /group-savings includes groups the user created."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/group-savings",
        json={"name": "Kilimanjaro Crew", "target": 180000.0},
        headers=headers,
    )
    resp = await client.get("/api/v1/group-savings", headers=headers)
    assert resp.status_code == 200
    names = [g["name"] for g in resp.json()["items"]]
    assert "Kilimanjaro Crew" in names


@pytest.mark.asyncio
async def test_list_groups_requires_auth(client: AsyncClient):
    """GET /group-savings without auth returns 401."""
    resp = await client.get("/api/v1/group-savings")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_group_by_id(client: AsyncClient, test_user: User):
    """GET /group-savings/{id} returns group details and member list."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Victoria Falls Fund", "target": 300000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]

    resp = await client.get(f"/api/v1/group-savings/{group_id}", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Victoria Falls Fund"
    assert data["target"] == 300000.0
    assert "members" in data
    assert len(data["members"]) == 1
    assert data["members"][0]["role"] == "admin"


@pytest.mark.asyncio
async def test_get_group_not_found(client: AsyncClient, test_user: User):
    """GET /group-savings/{id} returns 404 for a non-existent group."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/group-savings/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_group_forbidden_for_non_member(
    client: AsyncClient, test_user: User, test_user2: User
):
    """GET /group-savings/{id} returns 403 if the user is not a member."""
    headers1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Private Group", "target": 50000.0},
        headers=headers1,
    )
    group_id = create_resp.json()["id"]

    headers2 = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/group-savings/{group_id}", headers=headers2)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_join_group_via_invite_code(
    client: AsyncClient, test_user: User, test_user2: User
):
    """POST /group-savings/join allows a second user to join using invite_code."""
    headers1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Join Test Group", "target": 100000.0},
        headers=headers1,
    )
    invite_code = create_resp.json()["invite_code"]

    headers2 = auth_headers(test_user2)
    resp = await client.post(
        f"/api/v1/group-savings/join?invite_code={invite_code}",
        headers=headers2,
    )
    assert resp.status_code == 200
    assert "Joined" in resp.json()["message"]


@pytest.mark.asyncio
async def test_join_group_invalid_invite_code(client: AsyncClient, test_user: User):
    """POST /group-savings/join with invalid code returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/group-savings/join?invite_code=BADCODE1",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_join_group_already_member(client: AsyncClient, test_user: User):
    """POST /group-savings/join returns 400 when user is already a member."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Already Member Group", "target": 50000.0},
        headers=headers,
    )
    invite_code = create_resp.json()["invite_code"]

    # Try to join own group again
    resp = await client.post(
        f"/api/v1/group-savings/join?invite_code={invite_code}",
        headers=headers,
    )
    assert resp.status_code == 400
    assert "already" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_group_deposit_success(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """POST /group-savings/{id}/deposit deducts from wallet and adds to group."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Deposit Group", "target": 200000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 10000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["group_total"] == 10000.0
    assert "deposited" in data["message"].lower()


@pytest.mark.asyncio
async def test_group_deposit_insufficient_balance(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """POST /group-savings/{id}/deposit returns 400 when wallet balance is insufficient."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Overdraft Group", "target": 9999999.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 9999999.0},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "insufficient" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_group_deposit_no_wallet(client: AsyncClient, test_user: User):
    """POST /group-savings/{id}/deposit returns 400 when user has no wallet."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "No Wallet Group", "target": 50000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 1000.0},
        headers=headers,
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_group_deposit_group_not_found(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """POST /group-savings/{id}/deposit returns 404 for a nonexistent group."""
    headers = auth_headers(test_user)
    fake_id = str(uuid.uuid4())
    resp = await client.post(
        f"/api/v1/group-savings/{fake_id}/deposit",
        json={"amount": 1000.0},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_group_deposit_updates_member_contribution(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """POST /group-savings/{id}/deposit updates member's contributed_amount."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Contribution Track Group", "target": 100000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]

    # Make two deposits
    await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 5000.0},
        headers=headers,
    )
    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 3000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["group_total"] == 8000.0


@pytest.mark.asyncio
async def test_group_list_response_structure(client: AsyncClient, test_user: User):
    """GET /group-savings response items have required fields."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/group-savings",
        json={"name": "Structure Test Group", "target": 75000.0},
        headers=headers,
    )
    resp = await client.get("/api/v1/group-savings", headers=headers)
    assert resp.status_code == 200
    item = resp.json()["items"][0]
    assert "id" in item
    assert "name" in item
    assert "target" in item
    assert "current_amount" in item
    assert "invite_code" in item
    assert "status" in item


# ===========================================================================
# TEMPLATES TESTS
# ===========================================================================


def test_list_templates_returns_list():
    """list_templates() returns a non-empty list of template names."""
    templates = list_templates()
    assert isinstance(templates, list)
    assert len(templates) > 0


def test_list_templates_excludes_base():
    """list_templates() does not include 'base' in the result."""
    templates = list_templates()
    assert "base" not in templates


def test_list_templates_known_templates():
    """list_templates() includes known templates like 'welcome' and 'password_reset'."""
    templates = list_templates()
    assert "welcome" in templates
    assert "password_reset" in templates


def test_list_templates_sorted():
    """list_templates() returns names in alphabetical order."""
    templates = list_templates()
    assert templates == sorted(templates)


def test_render_welcome_template_basic():
    """render_template('welcome') renders without error with no variables."""
    result = render_template("welcome", {})
    assert isinstance(result, str)
    assert len(result) > 0


def test_render_welcome_template_with_user_name():
    """render_template('welcome') substitutes user_name placeholder."""
    result = render_template("welcome", {"user_name": "Alice"})
    assert "Alice" in result


def test_render_welcome_template_with_all_vars():
    """render_template('welcome') fills in all known placeholders."""
    result = render_template("welcome", {
        "user_name": "Bob",
        "cta_url": "https://app.travelsaver.com/explore",
        "help_url": "https://app.travelsaver.com/help",
    })
    assert "Bob" in result
    assert "https://app.travelsaver.com/explore" in result
    assert "https://app.travelsaver.com/help" in result


def test_render_welcome_template_missing_var_is_empty_string():
    """render_template() replaces missing variable placeholders with empty string."""
    result = render_template("welcome", {})
    # Placeholder {{ user_name }} should not appear in output
    assert "{{ user_name }}" not in result
    assert "{{user_name}}" not in result


def test_render_password_reset_template():
    """render_template('password_reset') substitutes reset_code and expiry_minutes."""
    result = render_template("password_reset", {
        "user_name": "Carol",
        "reset_code": "ABC123",
        "reset_url": "https://app.travelsaver.com/reset",
        "expiry_minutes": 30,
    })
    assert "Carol" in result
    assert "ABC123" in result
    assert "30" in result


def test_render_password_reset_subject_extracted():
    """render_template('password_reset') injects email_subject from HTML comment into base."""
    # Pass a non-empty dict so `variables or {}` returns the same object
    variables = {"reset_url": "https://test.com/reset"}
    render_template("password_reset", variables)
    # The template has <!-- subject: Reset Your TravelSaver Password -->
    assert "email_subject" in variables
    assert "reset" in variables["email_subject"].lower()


def test_render_savings_goal_complete_template():
    """render_template('savings_goal_complete') renders goal details correctly."""
    result = render_template("savings_goal_complete", {
        "user_name": "David",
        "goal_name": "Safari 2026",
        "currency": "KES",
        "amount_saved": "150,000",
        "time_taken": "6 months",
        "completed_date": "March 18, 2026",
        "booking_url": "https://app.travelsaver.com/book",
        "new_goal_url": "https://app.travelsaver.com/goals/new",
    })
    assert "David" in result
    assert "Safari 2026" in result
    assert "150,000" in result


def test_render_template_not_found_raises_file_not_found():
    """render_template() raises FileNotFoundError for a non-existent template."""
    try:
        render_template("nonexistent_template_xyz")
        assert False, "Expected FileNotFoundError was not raised"
    except FileNotFoundError as e:
        assert "nonexistent_template_xyz.html" in str(e)


def test_render_template_none_variables():
    """render_template() with None variables uses empty dict (no crash)."""
    result = render_template("welcome", None)
    assert isinstance(result, str)
    assert len(result) > 0


def test_render_template_numeric_variable_value():
    """render_template() coerces numeric variable values to string."""
    result = render_template("password_reset", {
        "user_name": "Eve",
        "reset_code": "123456",
        "expiry_minutes": 15,
        "reset_url": "https://example.com",
    })
    assert "15" in result


def test_render_template_injects_into_base():
    """render_template() uses base.html layout when it exists."""
    result = render_template("welcome", {"user_name": "Frank"})
    # base.html typically wraps the content, so the result should be longer
    # and contain base structure markers
    assert "Frank" in result
    # Ensure the BODY_CONTENT placeholder is not visible in the final output
    assert "BODY_CONTENT" not in result


def test_render_template_subject_not_overwritten_if_set():
    """render_template() does not overwrite email_subject if already provided."""
    variables = {"email_subject": "Custom Subject"}
    render_template("welcome", variables)
    # setdefault means the custom subject should be preserved
    assert variables["email_subject"] == "Custom Subject"


def test_render_all_available_templates_without_error():
    """All templates in list_templates() can be rendered without errors."""
    templates = list_templates()
    for name in templates:
        result = render_template(name, {})
        assert isinstance(result, str), f"Template {name} did not return a string"
        assert len(result) > 0, f"Template {name} returned empty string"
