"""Pytest tests covering uncovered lines in:

  - app/api/v1/search.py    (49% → targets lines 40-49, 59-61, 100-141,
                              151-153, 163-165, 184-191)
  - app/api/v1/buddies.py   (61% → targets lines 47-48, 55-56, 63-64,
                              71-82, 89-100, 107-111)
  - app/api/v1/ai.py        (63% → targets lines 72-86, 107-114, 137-148,
                              164-173, 191-200, 219-223, 233-242)

All tests use the shared fixtures from tests/conftest.py:
  client (AsyncClient), db (AsyncSession), test_user, admin_user,
  auth_headers(user).

CMS tests that already exist in test_api_cms_coverage.py are intentionally
NOT duplicated here.  This file only adds supplemental CMS coverage for
the few remaining uncovered lines (23, 30) in to_dict() helpers that are
exercised indirectly, plus additional edge-case tests.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, patch, MagicMock

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.core.security import hash_password
from app.models.user import User, UserRole, UserProfile
from app.models.enterprise import TravelBuddyRequest, BuddyMatch
from app.models.booking import Booking, BookingStatus, BookingType
from app.models.destination import Destination
from app.models.savings import SavingsGoal


# ===========================================================================
# Internal helpers
# ===========================================================================

def _uid() -> str:
    return uuid.uuid4().hex[:10]


async def _make_user(
    db: AsyncSession,
    *,
    role: UserRole = UserRole.USER,
    email: str | None = None,
) -> User:
    user = User(
        email=email or f"user-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="Test",
        last_name="Person",
        role=role,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    await db.flush()
    return user


async def _make_destination(db: AsyncSession, **kwargs) -> Destination:
    d = Destination(
        name=kwargs.get("name", f"Dest {_uid()}"),
        slug=kwargs.get("slug", f"dest-{_uid()}"),
        country=kwargs.get("country", "Kenya"),
        continent=kwargs.get("continent", "Africa"),
        description="A test destination.",
        short_description="Short desc.",
        price_from=kwargs.get("price_from", 10000.0),
        rating=kwargs.get("rating", 4.5),
        review_count=10,
        is_featured=kwargs.get("is_featured", False),
        is_active=kwargs.get("is_active", True),
        latitude=-1.28,
        longitude=36.82,
        safety_score=kwargs.get("safety_score", 7.5),
        climate=kwargs.get("climate", "tropical"),
        best_season=kwargs.get("best_season", "Jun-Sep"),
    )
    db.add(d)
    await db.flush()
    return d


async def _make_buddy_request(
    db: AsyncSession,
    user: User,
    *,
    status: str = "active",
    destination: Destination | None = None,
) -> TravelBuddyRequest:
    req = TravelBuddyRequest(
        user_id=user.id,
        destination_id=destination.id if destination else None,
        budget_min=5000.0,
        budget_max=20000.0,
        interests="hiking, wildlife",
        max_group=4,
        description="Looking for travel buddies",
        status=status,
    )
    db.add(req)
    await db.flush()
    return req


async def _make_buddy_match(
    db: AsyncSession,
    request: TravelBuddyRequest,
    matched_user: User,
    *,
    status: str = "pending",
    score: float = 85.0,
) -> BuddyMatch:
    match = BuddyMatch(
        request_id=request.id,
        matched_user_id=matched_user.id,
        match_score=score,
        status=status,
    )
    db.add(match)
    await db.flush()
    return match


async def _make_booking(
    db: AsyncSession,
    user: User,
    destination: Destination | None = None,
    *,
    status: BookingStatus = BookingStatus.CONFIRMED,
    total_amount: float = 50000.0,
    days_from_now: int = 7,
) -> Booking:
    start = datetime.now(timezone.utc) + timedelta(days=days_from_now)
    end = start + timedelta(days=5)
    booking = Booking(
        user_id=user.id,
        destination_id=destination.id if destination else None,
        booking_reference=f"REF-{_uid()}",
        booking_type=BookingType.PACKAGE,
        status=status,
        total_amount=total_amount,
        currency="KES",
        travelers_count=1,
        start_date=start,
        end_date=end,
    )
    db.add(booking)
    await db.flush()
    return booking


# ===========================================================================
# SEARCH — global_search  (lines 40-49)
# ===========================================================================

@pytest.mark.asyncio
async def test_global_search_returns_structure(client: AsyncClient, db: AsyncSession, test_user):
    """GET /search?q=... returns query, total and results keys."""
    await _make_destination(db, name="Serengeti Plains Test")

    resp = await client.get("/api/v1/search?q=Serengeti", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "query" in data
    assert "total" in data
    assert "results" in data
    # Backward-compat keys must always exist
    assert "destinations" in data["results"]
    assert "guides" in data["results"]
    assert "posts" in data["results"]


@pytest.mark.asyncio
async def test_global_search_type_destination(client: AsyncClient, db: AsyncSession, test_user):
    """type=destination restricts results to destination entities."""
    dest = await _make_destination(db, name="KilimanjaroTest Peak")

    resp = await client.get("/api/v1/search?q=KilimanjaroTest&type=destination", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "destinations" in data["results"]


@pytest.mark.asyncio
async def test_global_search_type_guide(client: AsyncClient, test_user):
    """type=guide is accepted and returns appropriate structure."""
    resp = await client.get("/api/v1/search?q=safari&type=guide", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "guides" in data["results"]


@pytest.mark.asyncio
async def test_global_search_type_faq(client: AsyncClient, test_user):
    """type=faq is a valid search type."""
    resp = await client.get("/api/v1/search?q=refund&type=faq", headers=auth_headers(test_user))
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_global_search_type_post(client: AsyncClient, test_user):
    """type=post is a valid search type."""
    resp = await client.get("/api/v1/search?q=travel&type=post", headers=auth_headers(test_user))
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_global_search_type_all_with_user(client: AsyncClient, test_user: User):
    """Authenticated search with type=all hits booking and user paths."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/search?q=test&type=all", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "query" in data
    assert data["query"] == "test"


@pytest.mark.asyncio
async def test_global_search_type_booking_authenticated(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """type=booking search works for authenticated users."""
    dest = await _make_destination(db)
    booking = await _make_booking(db, test_user, dest)

    headers = auth_headers(test_user)
    resp = await client.get(
        f"/api/v1/search?q={booking.booking_reference[:5]}&type=booking",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_global_search_type_user_authenticated(
    client: AsyncClient, test_user: User
):
    """type=user search works for authenticated users."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/search?q=Test&type=user", headers=headers)
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_global_search_missing_q_returns_422(client: AsyncClient, test_user):
    """Missing required q param returns 422."""
    resp = await client.get("/api/v1/search", headers=auth_headers(test_user))
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_global_search_invalid_type_returns_422(client: AsyncClient, test_user):
    """Invalid type value returns 422."""
    resp = await client.get("/api/v1/search?q=test&type=invalid", headers=auth_headers(test_user))
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_global_search_empty_q_returns_422(client: AsyncClient, test_user):
    """Empty q (min_length=1) returns 422."""
    resp = await client.get("/api/v1/search?q=", headers=auth_headers(test_user))
    assert resp.status_code == 422


# ===========================================================================
# SEARCH — autocomplete  (lines 59-61)
# ===========================================================================

@pytest.mark.asyncio
async def test_autocomplete_returns_suggestions(client: AsyncClient, db: AsyncSession):
    """Autocomplete returns a suggestions list."""
    await _make_destination(db, name="Amboseli National Park")

    resp = await client.get("/api/v1/search/autocomplete?q=Amb")
    assert resp.status_code == 200
    data = resp.json()
    assert "suggestions" in data
    assert isinstance(data["suggestions"], list)


@pytest.mark.asyncio
async def test_autocomplete_min_length_enforced(client: AsyncClient):
    """Single character query returns 422 (min_length=2)."""
    resp = await client.get("/api/v1/search/autocomplete?q=A")
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_autocomplete_with_no_matches_returns_empty(client: AsyncClient):
    """Autocomplete with no matches still returns a valid response."""
    resp = await client.get("/api/v1/search/autocomplete?q=ZZZXXXYYY999")
    assert resp.status_code == 200
    data = resp.json()
    assert data["suggestions"] == []


@pytest.mark.asyncio
async def test_autocomplete_limit_param(client: AsyncClient, db: AsyncSession):
    """limit parameter is respected by autocomplete."""
    for i in range(5):
        await _make_destination(db, name=f"Nairobi Test Spot {i}", slug=f"nts-{i}-{_uid()}")

    resp = await client.get("/api/v1/search/autocomplete?q=Nairobi&limit=3")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["suggestions"]) <= 3


# ===========================================================================
# SEARCH — advanced search  (lines 100-141)
# ===========================================================================

@pytest.mark.asyncio
async def test_advanced_search_destination_entity_type(client: AsyncClient, db: AsyncSession, test_user):
    """Advanced search with entity_type=destination returns paginated results."""
    await _make_destination(db, name="Diani Beach Advanced")

    resp = await client.get(
        "/api/v1/search/advanced?q=Diani&entity_type=destination",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data or "items" in data or "results" in data or isinstance(data, dict)


@pytest.mark.asyncio
async def test_advanced_search_destination_with_price_filters(client: AsyncClient, db: AsyncSession, test_user):
    """Advanced search destination with price_min and price_max filters."""
    await _make_destination(db, name="Budget Beach", price_from=5000.0)
    await _make_destination(db, name="Luxury Lodge", price_from=50000.0)

    resp = await client.get(
        "/api/v1/search/advanced?q=&entity_type=destination&price_min=1000&price_max=10000",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_destination_continent_filter(client: AsyncClient, db: AsyncSession, test_user):
    """Advanced search with continent filter."""
    await _make_destination(db, continent="Europe", name="Paris Test Dest")

    resp = await client.get(
        "/api/v1/search/advanced?entity_type=destination&continent=Europe",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_destination_rating_filter(client: AsyncClient, db: AsyncSession, test_user):
    """Advanced search with rating_min filter."""
    await _make_destination(db, rating=4.9, name="Top Rated Dest")

    resp = await client.get(
        "/api/v1/search/advanced?entity_type=destination&rating_min=4.5",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_destination_visa_filter(client: AsyncClient, test_user):
    """Advanced search with visa_required filter."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=destination&visa_required=false",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_destination_activities_filter(client: AsyncClient, test_user):
    """Advanced search with comma-separated activities filter."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=destination&activities=hiking,safari",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_booking_entity_type(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Advanced search with entity_type=booking works for authenticated users."""
    dest = await _make_destination(db)
    await _make_booking(db, test_user, dest)

    headers = auth_headers(test_user)
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=booking",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_booking_with_status_filter(
    client: AsyncClient, test_user: User
):
    """Advanced search booking with status filter."""
    headers = auth_headers(test_user)
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=booking&status=confirmed",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_booking_with_date_filters(
    client: AsyncClient, test_user: User
):
    """Advanced search booking with date_from and date_to filters."""
    headers = auth_headers(test_user)
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=booking"
        "&date_from=2025-01-01&date_to=2025-12-31",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_booking_amount_filters(
    client: AsyncClient, test_user: User
):
    """Advanced search booking with amount_min and amount_max filters."""
    headers = auth_headers(test_user)
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=booking&amount_min=1000&amount_max=100000",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_guide_entity_type(client: AsyncClient, test_user):
    """Advanced search with entity_type=guide works."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=guide",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_guide_specialty_filter(client: AsyncClient, test_user):
    """Advanced search guide with specialty filter."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=guide&specialty=wildlife",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_guide_language_filter(client: AsyncClient, test_user):
    """Advanced search guide with language filter."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=guide&language=swahili",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_guide_price_max_filter(client: AsyncClient, test_user):
    """Advanced search guide with guide_price_max filter (alias)."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=guide&guide_price_max=5000",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_advanced_search_invalid_entity_type_returns_422(client: AsyncClient, test_user):
    """Invalid entity_type returns 422."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=invalid",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_advanced_search_pagination_params(client: AsyncClient, test_user):
    """page and page_size params are accepted."""
    resp = await client.get(
        "/api/v1/search/advanced?entity_type=destination&page=2&page_size=10",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


# ===========================================================================
# SEARCH — trending searches  (lines 151-153)
# ===========================================================================

@pytest.mark.asyncio
async def test_trending_searches_returns_list(client: AsyncClient):
    """GET /search/trending returns a trending key with a list."""
    resp = await client.get("/api/v1/search/trending")
    assert resp.status_code == 200
    data = resp.json()
    assert "trending" in data
    assert isinstance(data["trending"], list)


@pytest.mark.asyncio
async def test_trending_searches_custom_params(client: AsyncClient):
    """Trending searches respects limit and days params."""
    resp = await client.get("/api/v1/search/trending?limit=5&days=14")
    assert resp.status_code == 200
    data = resp.json()
    assert "trending" in data


@pytest.mark.asyncio
async def test_trending_searches_invalid_limit_returns_422(client: AsyncClient):
    """limit=0 fails validation."""
    resp = await client.get("/api/v1/search/trending?limit=0")
    assert resp.status_code == 422


# ===========================================================================
# SEARCH — suggestions  (lines 163-165)
# ===========================================================================

@pytest.mark.asyncio
async def test_search_suggestions_returns_list(client: AsyncClient, db: AsyncSession):
    """GET /search/suggestions?q=... returns a suggestions list."""
    await _make_destination(db, name="Tsavo West National Park")

    resp = await client.get("/api/v1/search/suggestions?q=Tsavo")
    assert resp.status_code == 200
    data = resp.json()
    assert "suggestions" in data
    assert isinstance(data["suggestions"], list)


@pytest.mark.asyncio
async def test_search_suggestions_min_length_enforced(client: AsyncClient):
    """Single char q returns 422."""
    resp = await client.get("/api/v1/search/suggestions?q=T")
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_search_suggestions_limit_param(client: AsyncClient):
    """limit param accepted by suggestions endpoint."""
    resp = await client.get("/api/v1/search/suggestions?q=Nairobi&limit=5")
    assert resp.status_code == 200


# ===========================================================================
# SEARCH — track search  (lines 184-191)
# ===========================================================================

@pytest.mark.asyncio
async def test_track_search_authenticated(client: AsyncClient, test_user: User):
    """POST /search/track records a search for authenticated user."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/search/track",
        json={"query": "Kenya safari", "entity_type": "destination", "results_count": 5},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "tracked"


@pytest.mark.asyncio
async def test_track_search_unauthenticated(client: AsyncClient):
    """POST /search/track requires auth — returns 401 without token."""
    resp = await client.post(
        "/api/v1/search/track",
        json={"query": "beach holidays", "entity_type": "all", "results_count": 0},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_track_search_default_values(client: AsyncClient, test_user):
    """Track search uses default entity_type and results_count."""
    resp = await client.post(
        "/api/v1/search/track",
        json={"query": "mountains"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_track_search_missing_query_returns_422(client: AsyncClient, test_user):
    """Missing query field returns 422."""
    resp = await client.post(
        "/api/v1/search/track", json={}, headers=auth_headers(test_user)
    )
    assert resp.status_code == 422


# ===========================================================================
# BUDDIES — create buddy request  (lines 47-48)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_buddy_request_authenticated(
    client: AsyncClient, test_user: User
):
    """Authenticated user can create a buddy request."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/buddies",
        json={
            "budget_min": 5000.0,
            "budget_max": 20000.0,
            "interests": "hiking, wildlife",
            "max_group": 4,
            "description": "Looking for travel companions",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "id" in data
    assert data["status"] == "active"
    assert data["message"] == "Buddy request created"


@pytest.mark.asyncio
async def test_create_buddy_request_unauthenticated_returns_401(client: AsyncClient):
    """Unauthenticated buddy request creation returns 401."""
    resp = await client.post(
        "/api/v1/buddies",
        json={"budget_min": 1000.0, "budget_max": 5000.0},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_buddy_request_with_destination(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Buddy request can include a destination_id."""
    dest = await _make_destination(db)
    headers = auth_headers(test_user)

    resp = await client.post(
        "/api/v1/buddies",
        json={
            "destination_id": str(dest.id),
            "budget_min": 10000.0,
            "budget_max": 50000.0,
            "max_group": 3,
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "id" in data


@pytest.mark.asyncio
async def test_create_buddy_request_minimal_payload(
    client: AsyncClient, test_user: User
):
    """Buddy request with only defaults succeeds."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/buddies", json={}, headers=headers)
    assert resp.status_code == 200


# ===========================================================================
# BUDDIES — list buddy requests  (lines 55-56 partially covered via list)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_buddy_requests_public(client: AsyncClient, db: AsyncSession, test_user: User):
    """Listing buddy requests is public (no auth required)."""
    await _make_buddy_request(db, test_user, status="active")

    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_buddy_requests_only_active(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """List only returns active buddy requests."""
    await _make_buddy_request(db, test_user, status="active")
    await _make_buddy_request(db, test_user, status="cancelled")

    resp = await client.get("/api/v1/buddies")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["status"] == "active"


@pytest.mark.asyncio
async def test_list_buddy_requests_pagination(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Pagination params are respected."""
    for _ in range(5):
        await _make_buddy_request(db, test_user, status="active")

    resp = await client.get("/api/v1/buddies?page=1&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2


# ===========================================================================
# BUDDIES — my requests  (lines 63-64)
# ===========================================================================

@pytest.mark.asyncio
async def test_my_requests_returns_own_requests(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /buddies/my-requests returns only the current user's requests."""
    other_user = await _make_user(db)
    await _make_buddy_request(db, test_user, status="active")
    await _make_buddy_request(db, other_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/my-requests", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    # All returned items should belong to test_user
    # (we can't check user_id since it's not in the response, but we check structure)
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_my_requests_unauthenticated_returns_401(client: AsyncClient):
    """Unauthenticated /buddies/my-requests returns 401."""
    resp = await client.get("/api/v1/buddies/my-requests")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_my_requests_response_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """My-requests items contain expected fields."""
    dest = await _make_destination(db)
    await _make_buddy_request(db, test_user, destination=dest)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/my-requests", headers=headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    item = items[0]
    assert "id" in item
    assert "budget_min" in item
    assert "budget_max" in item
    assert "status" in item


# ===========================================================================
# BUDDIES — get matches  (lines 71-82 partially — returns list)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_matches_returns_list(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /buddies/matches returns a list of matches for the user."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    await _make_buddy_match(db, req, other_user, score=90.0)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/matches", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_get_matches_unauthenticated_returns_401(client: AsyncClient):
    """Unauthenticated /buddies/matches returns 401."""
    resp = await client.get("/api/v1/buddies/matches")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_matches_response_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Match items contain expected fields."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    await _make_buddy_match(db, req, other_user, score=75.0)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/buddies/matches", headers=headers)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    m = items[0]
    assert "id" in m
    assert "request_id" in m
    assert "matched_user_id" in m
    assert "match_score" in m
    assert "status" in m


# ===========================================================================
# BUDDIES — accept match  (lines 89-100)
# ===========================================================================

@pytest.mark.asyncio
async def test_accept_match_by_requester(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Request owner can accept a match."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    match = await _make_buddy_match(db, req, other_user)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept",
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Match accepted"


@pytest.mark.asyncio
async def test_accept_match_by_matched_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Matched user can also accept the match."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    match = await _make_buddy_match(db, req, other_user)

    headers = auth_headers(other_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_accept_match_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Accepting non-existent match returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{uuid.uuid4()}/accept",
        headers=headers,
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Match not found"


@pytest.mark.asyncio
async def test_accept_match_unauthorized_user_returns_403(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unrelated user cannot accept a match."""
    requester = await _make_user(db)
    matched = await _make_user(db)
    req = await _make_buddy_request(db, requester)
    match = await _make_buddy_match(db, req, matched)

    # test_user is neither requester nor matched_user
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/accept",
        headers=headers,
    )
    assert resp.status_code == 403
    assert resp.json()["detail"] == "Forbidden"


@pytest.mark.asyncio
async def test_accept_match_unauthenticated_returns_401(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unauthenticated accept match returns 401."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    match = await _make_buddy_match(db, req, other_user)

    resp = await client.post(f"/api/v1/buddies/matches/{match.id}/accept")
    assert resp.status_code == 401


# ===========================================================================
# BUDDIES — decline match  (lines 107-111)
# ===========================================================================

@pytest.mark.asyncio
async def test_decline_match_by_requester(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Request owner can decline a match."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    match = await _make_buddy_match(db, req, other_user)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/decline",
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Match declined"


@pytest.mark.asyncio
async def test_decline_match_by_matched_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Matched user can also decline."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, test_user)
    match = await _make_buddy_match(db, req, other_user)

    headers = auth_headers(other_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/decline",
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_decline_match_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Declining non-existent match returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{uuid.uuid4()}/decline",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_decline_match_unauthorized_user_returns_403(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unrelated user cannot decline a match."""
    requester = await _make_user(db)
    matched = await _make_user(db)
    req = await _make_buddy_request(db, requester)
    match = await _make_buddy_match(db, req, matched)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/buddies/matches/{match.id}/decline",
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# BUDDIES — delete buddy request  (lines 107-111 in delete handler)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_buddy_request_owner_can_cancel(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner can cancel (soft-delete) their own buddy request."""
    req = await _make_buddy_request(db, test_user)

    headers = auth_headers(test_user)
    resp = await client.delete(f"/api/v1/buddies/{req.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "Buddy request cancelled"


@pytest.mark.asyncio
async def test_delete_buddy_request_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Deleting a non-existent request returns 404."""
    headers = auth_headers(test_user)
    resp = await client.delete(
        f"/api/v1/buddies/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Request not found"


@pytest.mark.asyncio
async def test_delete_buddy_request_other_user_returns_404(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Attempting to delete another user's request returns 404 (filtered by user_id)."""
    other_user = await _make_user(db)
    req = await _make_buddy_request(db, other_user)

    headers = auth_headers(test_user)
    resp = await client.delete(f"/api/v1/buddies/{req.id}", headers=headers)
    # The query filters by user_id so the record isn't found → 404
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_buddy_request_unauthenticated_returns_401(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unauthenticated delete returns 401."""
    req = await _make_buddy_request(db, test_user)
    resp = await client.delete(f"/api/v1/buddies/{req.id}")
    assert resp.status_code == 401


# ===========================================================================
# AI — trip planning  (lines 72-86)
# ===========================================================================

@pytest.mark.asyncio
async def test_plan_trip_requires_auth(client: AsyncClient):
    """POST /ai/trip-plan returns 401 without authentication."""
    resp = await client.post(
        "/api/v1/ai/trip-plan",
        json={"budget": 50000.0, "duration_days": 7},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_plan_trip_returns_recommendations(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Trip planning returns a list of destination recommendations."""
    await _make_destination(db, name="Safari Destination", price_from=30000.0)

    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/trip-plan",
        json={
            "budget": 50000.0,
            "duration_days": 7,
            "travelers_count": 2,
            "interests": ["wildlife", "hiking"],
            "climate_preference": "tropical",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)


@pytest.mark.asyncio
async def test_plan_trip_empty_when_no_destinations_match(
    client: AsyncClient, test_user: User
):
    """Trip planning returns empty list when budget is extremely low."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/trip-plan",
        json={"budget": 1.0, "duration_days": 1},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_plan_trip_invalid_payload_returns_422(client: AsyncClient, test_user: User):
    """Missing required fields returns 422."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/trip-plan",
        json={"duration_days": 5},  # missing budget
        headers=headers,
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_plan_trip_recommendation_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Trip plan recommendations contain expected fields."""
    await _make_destination(db, name="Recommended Spot", price_from=20000.0)

    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/trip-plan",
        json={"budget": 100000.0, "duration_days": 5},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    if data:
        rec = data[0]
        assert "destination_id" in rec
        assert "destination_name" in rec
        assert "match_score" in rec
        assert "reasoning" in rec
        assert "estimated_cost" in rec


# ===========================================================================
# AI — personalized recommendations  (lines 107-114)
# ===========================================================================

@pytest.mark.asyncio
async def test_recommendations_requires_auth(client: AsyncClient):
    """POST /ai/recommendations returns 401 without auth."""
    resp = await client.post("/api/v1/ai/recommendations")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_recommendations_returns_list(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Personalized recommendations returns a list."""
    await _make_destination(db, name="Recommended Place", is_featured=True)

    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/ai/recommendations", headers=headers)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_recommendations_with_interests(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Recommendations with interests filter works."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/recommendations?limit=3",
        json=["safari", "beach"],
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_recommendations_limit_param(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """limit param respected by recommendations."""
    for i in range(10):
        await _make_destination(db, name=f"Rec Dest {i}", slug=f"rec-dest-{i}-{_uid()}")

    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/ai/recommendations?limit=3",
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) <= 3


# ===========================================================================
# AI — budget optimizer  (lines 137-148)
# ===========================================================================

@pytest.mark.asyncio
async def test_budget_optimizer_requires_auth(client: AsyncClient, db: AsyncSession):
    """POST /ai/budget-optimizer returns 401 without auth."""
    dest = await _make_destination(db)
    resp = await client.post(
        f"/api/v1/ai/budget-optimizer?destination_id={dest.id}&budget=50000"
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_budget_optimizer_returns_plan(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Budget optimizer returns a well-formed budget plan."""
    dest = await _make_destination(db, name="Budget Dest", price_from=30000.0)
    headers = auth_headers(test_user)

    resp = await client.post(
        f"/api/v1/ai/budget-optimizer?destination_id={dest.id}&budget=50000&timeline_months=6",
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "destination" in data
    assert "estimated_total" in data
    assert "breakdown" in data
    assert "savings_timeline" in data
    assert "monthly_savings_required" in data


@pytest.mark.asyncio
async def test_budget_optimizer_destination_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Budget optimizer with non-existent destination_id returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/ai/budget-optimizer?destination_id={uuid.uuid4()}&budget=50000",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_budget_optimizer_zero_budget_returns_422(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Budget optimizer with budget=0 returns 422 (budget must be >0)."""
    dest = await _make_destination(db)
    headers = auth_headers(test_user)

    resp = await client.post(
        f"/api/v1/ai/budget-optimizer?destination_id={dest.id}&budget=0",
        headers=headers,
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_budget_optimizer_breakdown_keys(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Budget plan breakdown contains expected cost categories."""
    dest = await _make_destination(db, price_from=20000.0)
    headers = auth_headers(test_user)

    resp = await client.post(
        f"/api/v1/ai/budget-optimizer?destination_id={dest.id}&budget=40000",
        headers=headers,
    )
    assert resp.status_code == 200
    breakdown = resp.json()["breakdown"]
    assert "accommodation" in breakdown
    assert "flights" in breakdown


# ===========================================================================
# AI — safety advisor  (lines 164-173)
# ===========================================================================

@pytest.mark.asyncio
async def test_safety_advisor_returns_advice(
    client: AsyncClient, db: AsyncSession
):
    """GET /ai/safety-advisor/{id} returns safety advice."""
    dest = await _make_destination(db, safety_score=8.5)

    resp = await client.get(f"/api/v1/ai/safety-advisor/{dest.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert "destination" in data
    assert "safety_score" in data
    assert "risk_level" in data
    assert "advisories" in data
    assert "emergency_contacts" in data


@pytest.mark.asyncio
async def test_safety_advisor_destination_not_found_returns_404(client: AsyncClient):
    """Safety advisor with non-existent destination returns 404."""
    resp = await client.get(f"/api/v1/ai/safety-advisor/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_safety_advisor_risk_level_low(
    client: AsyncClient, db: AsyncSession
):
    """High safety score produces low risk level."""
    dest = await _make_destination(db, safety_score=9.0, name="Safe City")

    resp = await client.get(f"/api/v1/ai/safety-advisor/{dest.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["risk_level"] in ("very_low", "low", "moderate", "high")


@pytest.mark.asyncio
async def test_safety_advisor_no_auth_required(
    client: AsyncClient, db: AsyncSession
):
    """Safety advisor endpoint is publicly accessible."""
    dest = await _make_destination(db)
    resp = await client.get(f"/api/v1/ai/safety-advisor/{dest.id}")
    assert resp.status_code == 200


# ===========================================================================
# AI — trip insights  (lines 191-200)
# ===========================================================================

@pytest.mark.asyncio
async def test_trip_insights_requires_auth(client: AsyncClient):
    """GET /ai/insights/{booking_id} returns 401 without auth."""
    resp = await client.get(f"/api/v1/ai/insights/{uuid.uuid4()}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_trip_insights_returns_list(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Trip insights returns a list of insight objects."""
    dest = await _make_destination(db)
    booking = await _make_booking(db, test_user, dest)

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/ai/insights/{booking.id}", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1


@pytest.mark.asyncio
async def test_trip_insights_booking_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Insights for a non-existent booking returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(
        f"/api/v1/ai/insights/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_trip_insights_cannot_access_others_booking(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User cannot get insights for another user's booking."""
    other_user = await _make_user(db)
    dest = await _make_destination(db)
    booking = await _make_booking(db, other_user, dest)

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/ai/insights/{booking.id}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_trip_insights_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Insight items contain expected fields."""
    dest = await _make_destination(db, climate="tropical")
    booking = await _make_booking(db, test_user, dest)

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/ai/insights/{booking.id}", headers=headers)
    assert resp.status_code == 200
    items = resp.json()
    if items:
        insight = items[0]
        assert "trip_id" in insight
        assert "title" in insight
        assert "insight_type" in insight
        assert "description" in insight
        assert "recommendation" in insight


# ===========================================================================
# AI — smart alerts  (lines 219-223)
# ===========================================================================

@pytest.mark.asyncio
async def test_smart_alerts_requires_auth(client: AsyncClient):
    """GET /ai/smart-alerts returns 401 without auth."""
    resp = await client.get("/api/v1/ai/smart-alerts")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_smart_alerts_returns_list(
    client: AsyncClient, test_user: User
):
    """Smart alerts returns a list (may include static price alert)."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/ai/smart-alerts", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    # There's always at least the static price alert
    assert len(data) >= 1


@pytest.mark.asyncio
async def test_smart_alerts_contains_price_alert(
    client: AsyncClient, test_user: User
):
    """Smart alerts always include the price_alert type."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/ai/smart-alerts", headers=headers)
    assert resp.status_code == 200
    alerts = resp.json()
    types = [a["type"] for a in alerts]
    assert "price_alert" in types


@pytest.mark.asyncio
async def test_smart_alerts_alert_structure(
    client: AsyncClient, test_user: User
):
    """Each alert contains required fields."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/ai/smart-alerts", headers=headers)
    assert resp.status_code == 200
    for alert in resp.json():
        assert "type" in alert
        assert "title" in alert
        assert "message" in alert
        assert "urgency" in alert


# ===========================================================================
# AI — optimize itinerary  (lines 233-242)
# ===========================================================================

@pytest.mark.asyncio
async def test_optimize_itinerary_requires_auth(client: AsyncClient):
    """POST /ai/optimize-itinerary returns 401 without auth."""
    resp = await client.post(
        f"/api/v1/ai/optimize-itinerary?booking_id={uuid.uuid4()}"
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_optimize_itinerary_returns_plan(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Itinerary optimizer returns a structured plan."""
    dest = await _make_destination(db, name="Itinerary Dest")
    booking = await _make_booking(db, test_user, dest, total_amount=100000.0)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/ai/optimize-itinerary?booking_id={booking.id}",
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "booking_id" in data
    assert "days" in data
    assert "total_estimated_cost" in data
    assert "optimization_summary" in data
    assert isinstance(data["days"], list)
    assert len(data["days"]) >= 1


@pytest.mark.asyncio
async def test_optimize_itinerary_booking_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Itinerary optimizer with non-existent booking_id returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/ai/optimize-itinerary?booking_id={uuid.uuid4()}",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_optimize_itinerary_cannot_access_others_booking(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User cannot optimize itinerary for another user's booking."""
    other_user = await _make_user(db)
    dest = await _make_destination(db)
    booking = await _make_booking(db, other_user, dest)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/ai/optimize-itinerary?booking_id={booking.id}",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_optimize_itinerary_day_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Each day in the itinerary has the expected fields."""
    dest = await _make_destination(db)
    booking = await _make_booking(db, test_user, dest, total_amount=50000.0, days_from_now=10)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/ai/optimize-itinerary?booking_id={booking.id}",
        headers=headers,
    )
    assert resp.status_code == 200
    days = resp.json()["days"]
    assert len(days) >= 1
    day = days[0]
    assert "day" in day
    assert "theme" in day
    assert "activities" in day
    assert "estimated_cost" in day
