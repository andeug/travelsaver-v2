"""Extended pytest coverage for app/api/v1/guides.py.

Targets the uncovered lines: 174-175, 182, 191, 194, 197, 200, 203, 206,
212-239, 252-260, 273-286, 303-322, 336-349, 364-400, 410-424, 435-468,
477-487.
"""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole, UserProfile
from app.models.guide import TourismGuide, GuideBooking, GuideReview, GuideStatus
from app.models.communication import NotificationPreference
from app.core.security import hash_password


BASE = "/api/v1/guides"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _make_guide_manager(db: AsyncSession) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"guidemgr-{suffix}@test.com",
        hashed_password=hash_password("Mgr123!xyz"),
        first_name="Guide",
        last_name="Manager",
        role=UserRole.GUIDE_MANAGER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _create_guide(
    db: AsyncSession,
    status: GuideStatus = GuideStatus.AVAILABLE,
    is_verified: bool = True,
    is_featured: bool = False,
    country: str = "Kenya",
    city: str = "Nairobi",
    languages: str = "English, Swahili",
    first_name: str = "John",
    last_name: str = "Safari",
) -> TourismGuide:
    guide = TourismGuide(
        first_name=first_name,
        last_name=last_name,
        email=f"guide-{uuid.uuid4().hex[:8]}@test.com",
        phone="+254700111222",
        bio="Expert safari guide.",
        languages=languages,
        experience_years=8,
        country=country,
        city=city,
        hourly_rate=5000.0,
        daily_rate=30000.0,
        currency="KES",
        status=status,
        rating=4.5,
        review_count=30,
        total_tours=80,
        is_verified=is_verified,
        is_featured=is_featured,
        max_group_size=12,
        provides_transport=True,
    )
    db.add(guide)
    await db.flush()
    return guide


def _guide_payload(**overrides) -> dict:
    base = {
        "first_name": "Alice",
        "last_name": "Explorer",
        "email": f"alice-{uuid.uuid4().hex[:8]}@test.com",
        "phone": "+254700333444",
        "bio": "Mountain trekking specialist.",
        "languages": "English, French",
        "experience_years": 5,
        "country": "Tanzania",
        "city": "Arusha",
        "hourly_rate": 4000.0,
        "daily_rate": 25000.0,
        "currency": "USD",
        "max_group_size": 8,
        "provides_transport": False,
    }
    base.update(overrides)
    return base


# ===========================================================================
# List Guides — lines 174-175, 182, 191, 194, 197, 200, 203, 206, 212-239
# ===========================================================================

@pytest.mark.asyncio
async def test_list_guides_basic(client: AsyncClient, db: AsyncSession):
    """GET /guides returns paginated list with total/items (lines 228-233)."""
    await _create_guide(db)
    resp = await client.get(BASE)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert "skip" in data
    assert "limit" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_search_filter(client: AsyncClient, db: AsyncSession):
    """Search filter matches first_name/last_name/bio (line 182)."""
    await _create_guide(db, first_name="Zebra", last_name="Guide")
    resp = await client.get(f"{BASE}?search=Zebra")
    assert resp.status_code == 200
    data = resp.json()
    names = [item["first_name"] for item in data["items"]]
    assert "Zebra" in names


@pytest.mark.asyncio
async def test_list_guides_search_by_bio(client: AsyncClient, db: AsyncSession):
    """Search by bio text (lines 183-188 ilike bio)."""
    guide = await _create_guide(db)
    # bio contains "safari"
    resp = await client.get(f"{BASE}?search=safari")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_list_guides_filter_country(client: AsyncClient, db: AsyncSession):
    """Filter by country (line 191)."""
    await _create_guide(db, country="Uganda")
    resp = await client.get(f"{BASE}?country=Uganda")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert "Uganda" in item["country"]


@pytest.mark.asyncio
async def test_list_guides_filter_city(client: AsyncClient, db: AsyncSession):
    """Filter by city (line 194)."""
    await _create_guide(db, city="Kampala")
    resp = await client.get(f"{BASE}?city=Kampala")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert "Kampala" in item["city"]


@pytest.mark.asyncio
async def test_list_guides_filter_languages(client: AsyncClient, db: AsyncSession):
    """Filter by language (line 197)."""
    await _create_guide(db, languages="Swahili, German")
    resp = await client.get(f"{BASE}?languages=German")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert "German" in item["languages"]


@pytest.mark.asyncio
async def test_list_guides_verified_only(client: AsyncClient, db: AsyncSession):
    """verified_only filter returns only verified guides (line 200)."""
    await _create_guide(db, is_verified=True)
    await _create_guide(db, is_verified=False)
    resp = await client.get(f"{BASE}?verified_only=true")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_verified"] is True


@pytest.mark.asyncio
async def test_list_guides_featured_only(client: AsyncClient, db: AsyncSession):
    """featured_only filter returns only featured guides (line 203)."""
    await _create_guide(db, is_featured=True)
    await _create_guide(db, is_featured=False)
    resp = await client.get(f"{BASE}?featured_only=true")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_featured"] is True


@pytest.mark.asyncio
async def test_list_guides_available_only(client: AsyncClient, db: AsyncSession):
    """available_only filter returns only AVAILABLE guides (line 206)."""
    await _create_guide(db, status=GuideStatus.AVAILABLE)
    await _create_guide(db, status=GuideStatus.ON_LEAVE)
    resp = await client.get(f"{BASE}?available_only=true")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["status"] == "available"


@pytest.mark.asyncio
async def test_list_guides_sort_by_rating(client: AsyncClient, db: AsyncSession):
    """sort_by=rating returns guides sorted by rating desc (lines 215-216)."""
    await _create_guide(db)
    resp = await client.get(f"{BASE}?sort_by=rating")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_sort_by_experience(client: AsyncClient, db: AsyncSession):
    """sort_by=experience applies desc experience ordering (lines 217-218)."""
    await _create_guide(db)
    resp = await client.get(f"{BASE}?sort_by=experience")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_sort_by_hourly_rate(client: AsyncClient, db: AsyncSession):
    """sort_by=hourly_rate applies asc rate ordering (lines 219-220)."""
    await _create_guide(db)
    resp = await client.get(f"{BASE}?sort_by=hourly_rate")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_sort_by_default_created(client: AsyncClient, db: AsyncSession):
    """Default/unknown sort_by falls back to created_at desc (lines 221-222)."""
    await _create_guide(db)
    resp = await client.get(f"{BASE}?sort_by=newest")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_pagination(client: AsyncClient, db: AsyncSession):
    """Pagination params skip/limit are respected (lines 224-226)."""
    for _ in range(5):
        await _create_guide(db)
    resp = await client.get(f"{BASE}?skip=0&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


@pytest.mark.asyncio
async def test_list_guides_empty(client: AsyncClient):
    """GET /guides with no guides returns empty items list."""
    resp = await client.get(BASE)
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)


# ===========================================================================
# Get Guide — lines 252-260
# ===========================================================================

@pytest.mark.asyncio
async def test_get_guide_success(client: AsyncClient, db: AsyncSession):
    """GET /guides/{id} returns guide details (lines 252-260)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(guide.id)
    assert data["first_name"] == guide.first_name
    assert data["last_name"] == guide.last_name
    assert data["hourly_rate"] == guide.hourly_rate
    assert data["country"] == guide.country


@pytest.mark.asyncio
async def test_get_guide_not_found(client: AsyncClient):
    """GET /guides/{id} for missing guide returns 404 (lines 255-258)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


# ===========================================================================
# Create Guide — lines 273-286
# ===========================================================================

@pytest.mark.asyncio
async def test_create_guide_as_admin(client: AsyncClient, admin_user: User):
    """Admin creates a guide successfully (lines 273-286)."""
    headers = auth_headers(admin_user)
    payload = _guide_payload()
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["first_name"] == payload["first_name"]
    assert data["email"] == payload["email"]
    assert data["country"] == payload["country"]


@pytest.mark.asyncio
async def test_create_guide_as_guide_manager(client: AsyncClient, db: AsyncSession):
    """GUIDE_MANAGER role can create a guide (line 267 require_role check)."""
    manager = await _make_guide_manager(db)
    headers = auth_headers(manager)
    payload = _guide_payload()
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["email"] == payload["email"]


@pytest.mark.asyncio
async def test_create_guide_duplicate_email_conflict(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Creating a guide with duplicate email returns 409 (lines 274-277)."""
    existing = await _create_guide(db)
    headers = auth_headers(admin_user)
    payload = _guide_payload(email=existing.email)
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 409
    assert "already exists" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_create_guide_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot create a guide (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(BASE, json=_guide_payload(), headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_guide_unauthenticated(client: AsyncClient):
    """Unauthenticated guide create returns 401."""
    resp = await client.post(BASE, json=_guide_payload())
    assert resp.status_code == 401


# ===========================================================================
# Update Guide — lines 303-322
# ===========================================================================

@pytest.mark.asyncio
async def test_update_guide_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update guide fields (lines 303-322)."""
    guide = await _create_guide(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Updated bio text.", "hourly_rate": 6500.0, "daily_rate": 35000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["bio"] == "Updated bio text."
    assert data["hourly_rate"] == 6500.0
    assert data["daily_rate"] == 35000.0


@pytest.mark.asyncio
async def test_update_guide_status(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can change guide status (lines 311-313)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"status": "on_leave"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "on_leave"


@pytest.mark.asyncio
async def test_update_guide_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent guide returns 404 (lines 305-309)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{uuid.uuid4()}",
        json={"bio": "Ghost bio"},
        headers=headers,
    )
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_update_guide_as_guide_manager(client: AsyncClient, db: AsyncSession):
    """GUIDE_MANAGER can update a guide."""
    manager = await _make_guide_manager(db)
    guide = await _create_guide(db)
    headers = auth_headers(manager)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"max_group_size": 15},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["max_group_size"] == 15


@pytest.mark.asyncio
async def test_update_guide_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user cannot update a guide (403)."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Hacker bio"},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# Delete Guide — lines 336-349
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_guide_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """SUPER_ADMIN can delete a guide (lines 336-349)."""
    guide = await _create_guide(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=headers)
    assert resp.status_code == 204
    # Verify it is gone
    get_resp = await client.get(f"{BASE}/{guide.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_guide_not_found(client: AsyncClient, admin_user: User):
    """Deleting non-existent guide returns 404 (lines 339-342)."""
    headers = auth_headers(admin_user)
    resp = await client.delete(f"{BASE}/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_delete_guide_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user cannot delete a guide (403)."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_delete_guide_guide_manager_forbidden(
    client: AsyncClient, db: AsyncSession
):
    """GUIDE_MANAGER cannot delete a guide — requires SUPER_ADMIN."""
    manager = await _make_guide_manager(db)
    guide = await _create_guide(db)
    headers = auth_headers(manager)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=headers)
    assert resp.status_code == 403


# ===========================================================================
# Book Guide — lines 364-400
# ===========================================================================

@pytest.mark.asyncio
async def test_book_guide_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """User can book an available guide (lines 364-400)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 30000.0,
            "notes": "Interested in wildlife photography",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["guide_id"] == str(guide.id)
    assert data["user_id"] == str(test_user.id)
    assert data["total_cost"] == 30000.0
    assert data["status"] == "pending"


@pytest.mark.asyncio
async def test_book_guide_booked_status_also_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Guide with BOOKED status can still be booked (lines 374-378 condition)."""
    guide = await _create_guide(db, status=GuideStatus.BOOKED)
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=14)
    end = start + timedelta(hours=8)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 15000.0,
        },
        headers=headers,
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_book_guide_not_available(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking an inactive guide returns 400 (lines 374-378)."""
    guide = await _create_guide(db, status=GuideStatus.INACTIVE)
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 10000.0,
        },
        headers=headers,
    )
    assert resp.status_code == 400
    assert "not available" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_book_guide_on_trip_not_available(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking a guide who is ON_TRIP returns 400."""
    guide = await _create_guide(db, status=GuideStatus.ON_TRIP)
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 5000.0,
        },
        headers=headers,
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_book_guide_not_found(client: AsyncClient, test_user: User):
    """Booking a non-existent guide returns 404 (lines 369-372)."""
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"{BASE}/{uuid.uuid4()}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 5000.0,
        },
        headers=headers,
    )
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_book_guide_increments_total_tours(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking a guide increments total_tours (line 395)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    initial_tours = guide.total_tours
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=3)
    end = start + timedelta(hours=4)
    await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 20000.0,
        },
        headers=headers,
    )
    await db.refresh(guide)
    assert guide.total_tours == initial_tours + 1


@pytest.mark.asyncio
async def test_book_guide_unauthenticated(client: AsyncClient, db: AsyncSession):
    """Booking without auth returns 401."""
    guide = await _create_guide(db)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 5000.0,
        },
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_book_guide_without_notes(client: AsyncClient, db: AsyncSession, test_user: User):
    """Booking with optional notes=None works (line 389 notes is optional)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    headers = auth_headers(test_user)
    start = datetime.now(timezone.utc) + timedelta(days=5)
    end = start + timedelta(hours=6)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 12000.0,
        },
        headers=headers,
    )
    assert resp.status_code == 201
    assert resp.json()["notes"] is None


# ===========================================================================
# Get Guide Reviews — lines 410-424
# ===========================================================================

@pytest.mark.asyncio
async def test_get_guide_reviews_empty(client: AsyncClient, db: AsyncSession):
    """GET /guides/{id}/reviews returns empty list when no approved reviews (lines 410-424)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) == 0


@pytest.mark.asyncio
async def test_get_guide_reviews_only_approved(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Only approved reviews are returned (lines 413-418 is_approved filter)."""
    guide = await _create_guide(db)
    # Add an approved review directly
    approved = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=4.5,
        title="Great guide",
        content="Excellent experience!",
        is_approved=True,
    )
    db.add(approved)
    # Add an unapproved review
    unapproved = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=3.0,
        title="Pending review",
        content="Waiting for approval.",
        is_approved=False,
    )
    db.add(unapproved)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    for review in data:
        assert review["is_approved"] is True
    ids = [r["id"] for r in data]
    assert str(unapproved.id) not in ids


@pytest.mark.asyncio
async def test_get_guide_reviews_limit(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /guides/{id}/reviews respects limit query param."""
    guide = await _create_guide(db)
    for i in range(5):
        r = GuideReview(
            guide_id=guide.id,
            user_id=test_user.id,
            rating=4.0,
            title=f"Review {i}",
            is_approved=True,
        )
        db.add(r)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews?limit=3")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) <= 3


# ===========================================================================
# Add Guide Review — lines 435-468
# ===========================================================================

@pytest.mark.asyncio
async def test_add_guide_review_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User can add a review for a guide (lines 435-468)."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 5.0, "title": "Amazing!", "content": "Best guide ever!"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["guide_id"] == str(guide.id)
    assert data["user_id"] == str(test_user.id)
    assert data["rating"] == 5.0
    assert data["is_approved"] is False  # starts unapproved


@pytest.mark.asyncio
async def test_add_guide_review_updates_guide_rating(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Adding a review updates the guide's average rating (lines 457-463)."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0, "title": "Good"},
        headers=headers,
    )
    await db.refresh(guide)
    assert guide.rating > 0.0
    assert guide.review_count >= 1


@pytest.mark.asyncio
async def test_add_guide_review_increments_review_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review count is incremented after adding a review (line 463)."""
    guide = await _create_guide(db)
    initial_count = guide.review_count
    headers = auth_headers(test_user)
    await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 3.5, "title": "OK"},
        headers=headers,
    )
    await db.refresh(guide)
    assert guide.review_count == initial_count + 1


@pytest.mark.asyncio
async def test_add_guide_review_guide_not_found(client: AsyncClient, test_user: User):
    """Adding review for non-existent guide returns 404 (lines 439-443)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"{BASE}/{uuid.uuid4()}/reviews",
        json={"rating": 4.0},
        headers=headers,
    )
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_add_guide_review_unauthenticated(client: AsyncClient, db: AsyncSession):
    """Adding review without auth returns 401."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_add_guide_review_no_title_or_content(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review with only rating (optional title/content) works."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] is None
    assert data["content"] is None


# ===========================================================================
# Check Guide Availability — lines 477-487
# ===========================================================================

@pytest.mark.asyncio
async def test_check_guide_availability_available(client: AsyncClient, db: AsyncSession):
    """GET /guides/{id}/availability returns is_available=True for AVAILABLE status (lines 477-492)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["guide_id"] == str(guide.id)
    assert data["status"] == "available"
    assert data["is_available"] is True


@pytest.mark.asyncio
async def test_check_guide_availability_on_leave(client: AsyncClient, db: AsyncSession):
    """Availability check returns is_available=False for ON_LEAVE (line 490-491)."""
    guide = await _create_guide(db, status=GuideStatus.ON_LEAVE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "on_leave"
    assert data["is_available"] is False


@pytest.mark.asyncio
async def test_check_guide_availability_inactive(client: AsyncClient, db: AsyncSession):
    """Availability check returns is_available=False for INACTIVE."""
    guide = await _create_guide(db, status=GuideStatus.INACTIVE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "inactive"
    assert data["is_available"] is False


@pytest.mark.asyncio
async def test_check_guide_availability_not_found(client: AsyncClient):
    """Availability check for non-existent guide returns 404 (lines 482-485)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}/availability")
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_check_guide_availability_includes_last_updated(
    client: AsyncClient, db: AsyncSession
):
    """Availability response includes last_updated field (line 491)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert "last_updated" in data
    # Can be None or ISO string
    if data["last_updated"] is not None:
        assert isinstance(data["last_updated"], str)


# ===========================================================================
# Additional edge-case / combined tests
# ===========================================================================

@pytest.mark.asyncio
async def test_create_then_list_guide_appears(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """A newly created guide can be fetched by ID."""
    headers = auth_headers(admin_user)
    payload = _guide_payload()
    create_resp = await client.post(BASE, json=payload, headers=headers)
    assert create_resp.status_code == 201
    guide_id = create_resp.json()["id"]

    # Fetch the guide by its ID to confirm it exists
    get_resp = await client.get(f"{BASE}/{guide_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == guide_id


@pytest.mark.asyncio
async def test_update_guide_provides_transport(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin can toggle provides_transport field."""
    guide = await _create_guide(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"provides_transport": False},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["provides_transport"] is False


@pytest.mark.asyncio
async def test_multiple_reviews_average_rating(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Multiple reviews correctly average the guide rating."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0},
        headers=headers,
    )
    await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 2.0},
        headers=headers,
    )
    await db.refresh(guide)
    # avg of 4.0 and 2.0 = 3.0
    assert abs(guide.rating - 3.0) < 0.01


@pytest.mark.asyncio
async def test_list_guides_all_filters_combined(client: AsyncClient, db: AsyncSession):
    """All filter params combined don't raise errors."""
    await _create_guide(db, country="Kenya", city="Nairobi", is_verified=True, is_featured=True)
    resp = await client.get(
        f"{BASE}?country=Kenya&city=Nairobi&verified_only=true&featured_only=true&available_only=true&sort_by=rating&skip=0&limit=10"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
