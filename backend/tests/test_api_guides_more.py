"""Additional guides API tests targeting remaining uncovered lines.

Uncovered ranges targeted:
- 174-175  list_guides: cache hit return path + cache miss write path
- 212-239  list_guides: full body — count scalar, sort branches, cache write, return
- 252-260  get_guide: to_dict return, 404 detail
- 273-286  create_guide: duplicate email 409, cache invalidation
- 303-320  update_guide: not-found 404, setattr loop, cache invalidation
- 336-349  delete_guide: not-found 404, delete, cache invalidation
- 366-400  book_guide: all booking sub-paths (guide not found, not-available statuses, success)
- 422-424  get_guide_reviews: row iteration + to_dict return
- 437-468  add_guide_review: guide not-found, review creation, rating avg, flush path
- 479-487  check_guide_availability: 404, is_available field, last_updated

These complement test_api_guides_extended.py which already covers many success +
error paths.  This file targets remaining branch gaps and subtle behaviours.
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


async def _make_super_admin(db: AsyncSession) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"superadmin-{suffix}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Super",
        last_name="Admin",
        role=UserRole.SUPER_ADMIN,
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
    *,
    status: GuideStatus = GuideStatus.AVAILABLE,
    is_verified: bool = True,
    is_featured: bool = False,
    country: str = "Kenya",
    city: str = "Nairobi",
    languages: str = "English, Swahili",
    first_name: str = "John",
    last_name: str = "Guide",
    hourly_rate: float = 5000.0,
    daily_rate: float = 30000.0,
    rating: float = 4.5,
    review_count: int = 10,
    total_tours: int = 20,
    experience_years: int = 5,
    bio: str = "Expert guide.",
) -> TourismGuide:
    guide = TourismGuide(
        first_name=first_name,
        last_name=last_name,
        email=f"guide-{uuid.uuid4().hex[:8]}@test.com",
        languages=languages,
        experience_years=experience_years,
        country=country,
        city=city,
        hourly_rate=hourly_rate,
        daily_rate=daily_rate,
        currency="KES",
        status=status,
        rating=rating,
        review_count=review_count,
        total_tours=total_tours,
        is_verified=is_verified,
        is_featured=is_featured,
        max_group_size=10,
        provides_transport=False,
        bio=bio,
    )
    db.add(guide)
    await db.flush()
    return guide


def _guide_payload(**overrides) -> dict:
    base = {
        "first_name": "Alice",
        "last_name": "Explorer",
        "email": f"alice-{uuid.uuid4().hex[:8]}@test.com",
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


def _booking_payload(start_offset_days: int = 7, duration_hours: int = 8) -> dict:
    start = datetime.now(timezone.utc) + timedelta(days=start_offset_days)
    end = start + timedelta(hours=duration_hours)
    return {
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "total_cost": 20000.0,
    }


# ===========================================================================
# List Guides — cache + DB path (lines 174-175, 212-239)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_guides_returns_paginated_response_structure(
    client: AsyncClient, db: AsyncSession
):
    """GET /guides returns total/skip/limit/items (lines 228-233)."""
    await _create_guide(db)
    resp = await client.get(BASE)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "skip" in data
    assert "limit" in data
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_each_item_has_required_fields(
    client: AsyncClient, db: AsyncSession
):
    """Each guide item in list contains expected to_dict fields (line 232)."""
    await _create_guide(db, first_name="FieldCheck", last_name="Guide")
    resp = await client.get(BASE)
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    guide = items[0]
    for field in [
        "id", "first_name", "last_name", "email", "country", "city",
        "hourly_rate", "daily_rate", "status", "rating", "is_verified",
    ]:
        assert field in guide, f"Missing field: {field}"


@pytest.mark.asyncio
async def test_list_guides_total_count_scalar(
    client: AsyncClient, db: AsyncSession
):
    """Total count scalar is correct (lines 209-212)."""
    await _create_guide(db, country="CountryX")
    await _create_guide(db, country="CountryX")

    resp = await client.get(BASE)
    assert resp.status_code == 200
    assert resp.json()["total"] >= 2


@pytest.mark.asyncio
async def test_list_guides_sort_by_rating_desc(
    client: AsyncClient, db: AsyncSession
):
    """sort_by=rating orders by rating descending (lines 215-216)."""
    await _create_guide(db, rating=3.0)
    await _create_guide(db, rating=5.0)
    await _create_guide(db, rating=4.0)

    resp = await client.get(f"{BASE}?sort_by=rating")
    assert resp.status_code == 200
    items = resp.json()["items"]
    ratings = [i["rating"] for i in items]
    assert ratings == sorted(ratings, reverse=True)


@pytest.mark.asyncio
async def test_list_guides_sort_by_experience_desc(
    client: AsyncClient, db: AsyncSession
):
    """sort_by=experience orders by experience_years descending (lines 217-218)."""
    await _create_guide(db, experience_years=2)
    await _create_guide(db, experience_years=15)
    await _create_guide(db, experience_years=7)

    resp = await client.get(f"{BASE}?sort_by=experience")
    assert resp.status_code == 200
    items = resp.json()["items"]
    years = [i["experience_years"] for i in items]
    assert years == sorted(years, reverse=True)


@pytest.mark.asyncio
async def test_list_guides_sort_by_hourly_rate_asc(
    client: AsyncClient, db: AsyncSession
):
    """sort_by=hourly_rate orders ascending (lines 219-220)."""
    await _create_guide(db, hourly_rate=8000.0)
    await _create_guide(db, hourly_rate=2000.0)
    await _create_guide(db, hourly_rate=5000.0)

    resp = await client.get(f"{BASE}?sort_by=hourly_rate")
    assert resp.status_code == 200
    items = resp.json()["items"]
    rates = [i["hourly_rate"] for i in items]
    assert rates == sorted(rates)


@pytest.mark.asyncio
async def test_list_guides_sort_unknown_falls_back_to_created_at(
    client: AsyncClient, db: AsyncSession
):
    """Unknown sort_by falls back to created_at desc (lines 221-222 else branch)."""
    await _create_guide(db)
    resp = await client.get(f"{BASE}?sort_by=nonexistent_sort")
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)


@pytest.mark.asyncio
async def test_list_guides_skip_and_limit_applied(
    client: AsyncClient, db: AsyncSession
):
    """Pagination params offset and limit applied (lines 224-226)."""
    for _ in range(7):
        await _create_guide(db)

    resp = await client.get(f"{BASE}?skip=2&limit=3")
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 2
    assert data["limit"] == 3
    assert len(data["items"]) <= 3


@pytest.mark.asyncio
async def test_list_guides_country_filter_case_insensitive(
    client: AsyncClient, db: AsyncSession
):
    """Country filter uses ilike (line 191) — case insensitive."""
    await _create_guide(db, country="Rwanda")
    resp = await client.get(f"{BASE}?country=rwanda")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any("Rwanda" in i["country"] for i in items)


@pytest.mark.asyncio
async def test_list_guides_city_filter_partial_match(
    client: AsyncClient, db: AsyncSession
):
    """City filter uses ilike with % (line 194) — partial match."""
    await _create_guide(db, city="Dar es Salaam")
    resp = await client.get(f"{BASE}?city=Dar")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any("Dar" in i["city"] for i in items)


@pytest.mark.asyncio
async def test_list_guides_language_filter(
    client: AsyncClient, db: AsyncSession
):
    """Languages filter matches partial language string (line 197)."""
    await _create_guide(db, languages="Spanish, Portuguese")
    resp = await client.get(f"{BASE}?languages=Spanish")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any("Spanish" in i["languages"] for i in items)


@pytest.mark.asyncio
async def test_list_guides_verified_only_filter(
    client: AsyncClient, db: AsyncSession
):
    """verified_only=true returns only verified guides (line 200)."""
    await _create_guide(db, is_verified=True)
    await _create_guide(db, is_verified=False)
    resp = await client.get(f"{BASE}?verified_only=true")
    assert resp.status_code == 200
    for item in resp.json()["items"]:
        assert item["is_verified"] is True


@pytest.mark.asyncio
async def test_list_guides_featured_only_filter(
    client: AsyncClient, db: AsyncSession
):
    """featured_only=true returns only featured guides (line 203)."""
    await _create_guide(db, is_featured=True)
    await _create_guide(db, is_featured=False)
    resp = await client.get(f"{BASE}?featured_only=true")
    assert resp.status_code == 200
    for item in resp.json()["items"]:
        assert item["is_featured"] is True


@pytest.mark.asyncio
async def test_list_guides_available_only_filter(
    client: AsyncClient, db: AsyncSession
):
    """available_only=true returns only AVAILABLE guides (line 206)."""
    await _create_guide(db, status=GuideStatus.AVAILABLE)
    await _create_guide(db, status=GuideStatus.INACTIVE)
    resp = await client.get(f"{BASE}?available_only=true")
    assert resp.status_code == 200
    for item in resp.json()["items"]:
        assert item["status"] == "available"


@pytest.mark.asyncio
async def test_list_guides_search_matches_first_name(
    client: AsyncClient, db: AsyncSession
):
    """Search filters by first_name ilike (line 184)."""
    await _create_guide(db, first_name="Uniquename")
    resp = await client.get(f"{BASE}?search=Uniquename")
    assert resp.status_code == 200
    names = [i["first_name"] for i in resp.json()["items"]]
    assert "Uniquename" in names


@pytest.mark.asyncio
async def test_list_guides_search_matches_last_name(
    client: AsyncClient, db: AsyncSession
):
    """Search filters by last_name ilike (line 185)."""
    await _create_guide(db, last_name="Uniquelastname")
    resp = await client.get(f"{BASE}?search=Uniquelastname")
    assert resp.status_code == 200
    names = [i["last_name"] for i in resp.json()["items"]]
    assert "Uniquelastname" in names


@pytest.mark.asyncio
async def test_list_guides_search_matches_bio(
    client: AsyncClient, db: AsyncSession
):
    """Search filters by bio ilike (line 186-188)."""
    await _create_guide(db, bio="specialbiokeyword expert guide.")
    resp = await client.get(f"{BASE}?search=specialbiokeyword")
    assert resp.status_code == 200
    assert resp.json()["total"] >= 1


@pytest.mark.asyncio
async def test_list_guides_no_filters_returns_all(
    client: AsyncClient, db: AsyncSession
):
    """Without filters, all guides returned (line 179 stmt = select(TourismGuide))."""
    await _create_guide(db)
    await _create_guide(db)
    resp = await client.get(BASE)
    assert resp.status_code == 200
    assert resp.json()["total"] >= 2


# ===========================================================================
# Get Guide (lines 252-260)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_guide_to_dict_fields(
    client: AsyncClient, db: AsyncSession
):
    """GET /guides/{id} contains full to_dict response (line 260)."""
    guide = await _create_guide(db, first_name="DetailTest", country="Uganda")
    resp = await client.get(f"{BASE}/{guide.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(guide.id)
    assert data["first_name"] == "DetailTest"
    assert data["country"] == "Uganda"
    assert "email" in data
    assert "hourly_rate" in data
    assert "daily_rate" in data
    assert "status" in data
    assert "rating" in data


@pytest.mark.asyncio
async def test_get_guide_404_detail_message(client: AsyncClient):
    """GET /guides/{id} not found detail is 'Guide not found' (lines 255-258)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_get_guide_no_auth_needed(client: AsyncClient, db: AsyncSession):
    """GET /guides/{id} is a public endpoint (no auth required, line 244-248)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}")
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_get_guide_inactive_still_returned(
    client: AsyncClient, db: AsyncSession
):
    """get_guide has no status filter — inactive guide returned (line 250)."""
    guide = await _create_guide(db, status=GuideStatus.INACTIVE)
    resp = await client.get(f"{BASE}/{guide.id}")
    assert resp.status_code == 200
    assert resp.json()["status"] == "inactive"


# ===========================================================================
# Create Guide (lines 273-286)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_guide_returns_all_fields(
    client: AsyncClient, admin_user: User
):
    """Created guide response includes all to_dict fields (lines 279-290)."""
    headers = auth_headers(admin_user)
    payload = _guide_payload()
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    for field in [
        "id", "first_name", "last_name", "email", "country", "city",
        "hourly_rate", "daily_rate", "status", "rating", "is_verified",
    ]:
        assert field in data


@pytest.mark.asyncio
async def test_create_guide_default_status_available(
    client: AsyncClient, admin_user: User
):
    """Newly created guide has default status 'available' (GuideStatus default)."""
    headers = auth_headers(admin_user)
    resp = await client.post(BASE, json=_guide_payload(), headers=headers)
    assert resp.status_code == 201
    assert resp.json()["status"] == "available"


@pytest.mark.asyncio
async def test_create_guide_duplicate_email_409_detail(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Duplicate email returns 409 with 'already exists' detail (lines 274-277)."""
    existing = await _create_guide(db)
    headers = auth_headers(admin_user)
    payload = _guide_payload(email=existing.email)
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 409
    assert "already exists" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_create_guide_with_all_optional_fields(
    client: AsyncClient, admin_user: User
):
    """Guide created with bio, phone, avatar, specializations, certifications."""
    headers = auth_headers(admin_user)
    payload = _guide_payload(
        phone="+254711999888",
        bio="Award-winning safari specialist.",
        specializations="Wildlife, Photography",
        certifications="Kenya Tourism Authority",
        destinations_covered="Mara, Amboseli, Tsavo",
    )
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_guide_guide_manager_can_create(
    client: AsyncClient, db: AsyncSession
):
    """GUIDE_MANAGER role can create guides (line 267 require_role)."""
    manager = await _make_guide_manager(db)
    resp = await client.post(
        BASE,
        json=_guide_payload(),
        headers=auth_headers(manager),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_guide_unauthenticated_returns_401(client: AsyncClient):
    """Unauthenticated create returns 401."""
    resp = await client.post(BASE, json=_guide_payload())
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_guide_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """Regular user cannot create guides (403)."""
    resp = await client.post(
        BASE, json=_guide_payload(), headers=auth_headers(test_user)
    )
    assert resp.status_code == 403


# ===========================================================================
# Update Guide (lines 303-320)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_guide_bio_field(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update bio field via setattr loop (lines 311-313)."""
    guide = await _create_guide(db, bio="Original bio.")
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Updated bio."},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["bio"] == "Updated bio."


@pytest.mark.asyncio
async def test_update_guide_languages_field(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update languages field (lines 311-313 setattr)."""
    guide = await _create_guide(db, languages="English")
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"languages": "English, Swahili, French"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["languages"] == "English, Swahili, French"


@pytest.mark.asyncio
async def test_update_guide_hourly_and_daily_rate(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update both rate fields simultaneously (lines 311-313)."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"hourly_rate": 7500.0, "daily_rate": 45000.0},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["hourly_rate"] == 7500.0
    assert data["daily_rate"] == 45000.0


@pytest.mark.asyncio
async def test_update_guide_max_group_size(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update max_group_size field."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"max_group_size": 20},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["max_group_size"] == 20


@pytest.mark.asyncio
async def test_update_guide_provides_transport_toggle(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Toggle provides_transport field (line 311-313 setattr)."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"provides_transport": True},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["provides_transport"] is True


@pytest.mark.asyncio
async def test_update_guide_status_to_on_leave(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update status to on_leave (line 311-313 setattr)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"status": "on_leave"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "on_leave"


@pytest.mark.asyncio
async def test_update_guide_status_to_inactive(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update status to inactive via string value."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"status": "inactive"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "inactive"


@pytest.mark.asyncio
async def test_update_guide_returns_full_dict(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update response includes all to_dict fields (line 324)."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "New bio"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    for field in ["id", "first_name", "last_name", "country", "status", "rating"]:
        assert field in data


@pytest.mark.asyncio
async def test_update_guide_not_found_detail(
    client: AsyncClient, admin_user: User
):
    """404 detail is 'Guide not found' (lines 306-309)."""
    resp = await client.put(
        f"{BASE}/{uuid.uuid4()}",
        json={"bio": "Ghost"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_update_guide_guide_manager_allowed(
    client: AsyncClient, db: AsyncSession
):
    """GUIDE_MANAGER role can update guides (line 298 require_role)."""
    manager = await _make_guide_manager(db)
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Manager updated bio"},
        headers=auth_headers(manager),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_update_guide_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user gets 403 when updating guide (line 298 require_role)."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Hacker"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


# ===========================================================================
# Delete Guide (lines 336-349)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_guide_returns_204_no_content(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """DELETE /guides/{id} returns 204 with empty body (lines 344-353)."""
    guide = await _create_guide(db)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=auth_headers(admin_user))
    assert resp.status_code == 204
    assert resp.content == b""


@pytest.mark.asyncio
async def test_delete_guide_removed_from_db(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """After delete, guide is no longer retrievable (lines 344-346)."""
    guide = await _create_guide(db)
    await client.delete(f"{BASE}/{guide.id}", headers=auth_headers(admin_user))

    get_resp = await client.get(f"{BASE}/{guide.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_guide_not_found_detail(
    client: AsyncClient, admin_user: User
):
    """DELETE non-existent guide returns 'Guide not found' (lines 340-343)."""
    resp = await client.delete(
        f"{BASE}/{uuid.uuid4()}", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_delete_guide_guide_manager_forbidden(
    client: AsyncClient, db: AsyncSession
):
    """GUIDE_MANAGER cannot delete — requires SUPER_ADMIN (line 331 require_role)."""
    manager = await _make_guide_manager(db)
    guide = await _create_guide(db)
    resp = await client.delete(
        f"{BASE}/{guide.id}", headers=auth_headers(manager)
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_delete_guide_unauthenticated_returns_401(
    client: AsyncClient, db: AsyncSession
):
    """DELETE without auth returns 401."""
    guide = await _create_guide(db)
    resp = await client.delete(f"{BASE}/{guide.id}")
    assert resp.status_code == 401


# ===========================================================================
# Book Guide (lines 366-400)
# ===========================================================================

@pytest.mark.asyncio
async def test_book_guide_success_returns_booking_dict(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking returns GuideBooking to_dict with status=pending (lines 382-400)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    payload = _booking_payload()
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["guide_id"] == str(guide.id)
    assert data["user_id"] == str(test_user.id)
    assert data["total_cost"] == 20000.0
    assert data["status"] == "pending"
    assert data["booking_id"] is None  # not linked to main booking


@pytest.mark.asyncio
async def test_book_guide_booking_id_is_null(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """booking_id field is null in guide booking (line 385 booking_id=None)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["booking_id"] is None


@pytest.mark.asyncio
async def test_book_guide_with_notes(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Notes are stored and returned in booking response (line 388-389)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    payload = _booking_payload()
    payload["notes"] = "Please bring binoculars for bird watching."
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["notes"] == "Please bring binoculars for bird watching."


@pytest.mark.asyncio
async def test_book_guide_increments_total_tours(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking increments guide.total_tours by 1 (lines 394-395)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE, total_tours=42)
    await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    await db.refresh(guide)
    assert guide.total_tours == 43


@pytest.mark.asyncio
async def test_book_guide_available_status_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """AVAILABLE status allows booking (line 374 condition)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_book_guide_booked_status_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """BOOKED status also allows additional booking (line 374 condition)."""
    guide = await _create_guide(db, status=GuideStatus.BOOKED)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_book_guide_inactive_returns_400(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """INACTIVE guide returns 400 'not available' (lines 374-378)."""
    guide = await _create_guide(db, status=GuideStatus.INACTIVE)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "not available" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_book_guide_on_leave_returns_400(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """ON_LEAVE status returns 400 (lines 374-378)."""
    guide = await _create_guide(db, status=GuideStatus.ON_LEAVE)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_book_guide_on_trip_returns_400(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """ON_TRIP status returns 400 (lines 374-378)."""
    guide = await _create_guide(db, status=GuideStatus.ON_TRIP)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_book_guide_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Booking non-existent guide returns 404 (lines 369-372)."""
    resp = await client.post(
        f"{BASE}/{uuid.uuid4()}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_book_guide_unauthenticated_returns_401(
    client: AsyncClient, db: AsyncSession
):
    """Booking without auth returns 401."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_book_guide_returns_all_booking_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking response to_dict contains expected fields (line 400)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.post(
        f"{BASE}/{guide.id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    for field in ["id", "guide_id", "user_id", "start_date", "end_date",
                  "total_cost", "status", "created_at"]:
        assert field in data, f"Missing field: {field}"


# ===========================================================================
# Get Guide Reviews (lines 422-424)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_guide_reviews_returns_list(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /guides/{id}/reviews returns a list (line 424)."""
    guide = await _create_guide(db)
    review = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=5.0,
        title="Amazing",
        content="Best ever!",
        is_approved=True,
    )
    db.add(review)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) == 1


@pytest.mark.asyncio
async def test_get_guide_reviews_to_dict_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Each review in list has to_dict fields (line 424 to_dict(r))."""
    guide = await _create_guide(db)
    review = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=4.0,
        title="Good",
        content="Solid experience.",
        is_approved=True,
    )
    db.add(review)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    r = resp.json()[0]
    for field in ["id", "guide_id", "user_id", "rating", "is_approved", "created_at"]:
        assert field in r


@pytest.mark.asyncio
async def test_get_guide_reviews_filters_unapproved(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Only approved reviews returned (line 415 is_approved==True filter)."""
    guide = await _create_guide(db)
    approved = GuideReview(
        guide_id=guide.id, user_id=test_user.id, rating=5.0, is_approved=True
    )
    unapproved = GuideReview(
        guide_id=guide.id, user_id=test_user.id, rating=2.0, is_approved=False
    )
    db.add(approved)
    db.add(unapproved)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["id"] == str(approved.id)


@pytest.mark.asyncio
async def test_get_guide_reviews_ordered_newest_first(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Reviews ordered by created_at desc (line 418 order_by desc)."""
    guide = await _create_guide(db)
    r1 = GuideReview(
        guide_id=guide.id, user_id=test_user.id, rating=3.0,
        title="Older", is_approved=True
    )
    db.add(r1)
    await db.flush()
    r2 = GuideReview(
        guide_id=guide.id, user_id=test_user.id, rating=4.0,
        title="Newer", is_approved=True
    )
    db.add(r2)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 2
    # Newer review (r2) should be first
    assert data[0]["id"] == str(r2.id)


@pytest.mark.asyncio
async def test_get_guide_reviews_respects_limit_param(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """limit param restricts number of reviews returned (line 419)."""
    guide = await _create_guide(db)
    for i in range(5):
        r = GuideReview(
            guide_id=guide.id, user_id=test_user.id,
            rating=4.0, title=f"Rev {i}", is_approved=True
        )
        db.add(r)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews?limit=2")
    assert resp.status_code == 200
    assert len(resp.json()) <= 2


@pytest.mark.asyncio
async def test_get_guide_reviews_empty_for_no_approved_reviews(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Empty list when all reviews are unapproved (lines 421-424)."""
    guide = await _create_guide(db)
    r = GuideReview(
        guide_id=guide.id, user_id=test_user.id,
        rating=3.0, is_approved=False
    )
    db.add(r)
    await db.flush()

    resp = await client.get(f"{BASE}/{guide.id}/reviews")
    assert resp.status_code == 200
    assert resp.json() == []


# ===========================================================================
# Add Guide Review (lines 437-468)
# ===========================================================================

@pytest.mark.asyncio
async def test_add_guide_review_is_not_auto_approved(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """New reviews start with is_approved=False (line 451)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 5.0, "title": "Excellent!"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["is_approved"] is False


@pytest.mark.asyncio
async def test_add_guide_review_returns_full_review_dict(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review creation returns full to_dict response (line 468)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0, "title": "Good", "content": "Very helpful."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    for field in ["id", "guide_id", "user_id", "rating", "title", "content",
                  "is_approved", "created_at"]:
        assert field in data


@pytest.mark.asyncio
async def test_add_guide_review_updates_avg_rating(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Guide rating updated to avg after review added (lines 457-462)."""
    guide = await _create_guide(db, rating=0.0)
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
    assert abs(guide.rating - 3.0) < 0.01  # avg(4.0, 2.0) = 3.0


@pytest.mark.asyncio
async def test_add_guide_review_increments_review_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """review_count is incremented by 1 (line 463)."""
    guide = await _create_guide(db, review_count=5)
    await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 3.0},
        headers=auth_headers(test_user),
    )
    await db.refresh(guide)
    assert guide.review_count == 6


@pytest.mark.asyncio
async def test_add_guide_review_guide_not_found_detail(
    client: AsyncClient, test_user: User
):
    """Adding review for non-existent guide returns 'Guide not found' (lines 440-443)."""
    resp = await client.post(
        f"{BASE}/{uuid.uuid4()}/reviews",
        json={"rating": 4.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_add_guide_review_optional_title_and_content_none(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review with only rating — title and content are null (lines 449-450)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 3.5},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] is None
    assert data["content"] is None


@pytest.mark.asyncio
async def test_add_guide_review_with_title_no_content(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review with title but no content stores title correctly (line 449)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.5, "title": "Highly recommended"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["title"] == "Highly recommended"
    assert resp.json()["content"] is None


@pytest.mark.asyncio
async def test_add_guide_review_links_correct_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review is linked to current_user.id (line 447 user_id=current_user.id)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 5.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_add_guide_review_links_correct_guide(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review is linked to correct guide_id (line 446)."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"{BASE}/{guide.id}/reviews",
        json={"rating": 4.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["guide_id"] == str(guide.id)


# ===========================================================================
# Check Guide Availability (lines 479-487)
# ===========================================================================

@pytest.mark.asyncio
async def test_check_availability_available_status(
    client: AsyncClient, db: AsyncSession
):
    """AVAILABLE status returns is_available=True (line 490)."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_available"] is True
    assert data["status"] == "available"


@pytest.mark.asyncio
async def test_check_availability_booked_status(
    client: AsyncClient, db: AsyncSession
):
    """BOOKED status returns is_available=False (line 490 not == AVAILABLE)."""
    guide = await _create_guide(db, status=GuideStatus.BOOKED)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_available"] is False
    assert data["status"] == "booked"


@pytest.mark.asyncio
async def test_check_availability_on_trip_status(
    client: AsyncClient, db: AsyncSession
):
    """ON_TRIP status returns is_available=False."""
    guide = await _create_guide(db, status=GuideStatus.ON_TRIP)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_available"] is False
    assert data["status"] == "on_trip"


@pytest.mark.asyncio
async def test_check_availability_on_leave_status(
    client: AsyncClient, db: AsyncSession
):
    """ON_LEAVE status returns is_available=False."""
    guide = await _create_guide(db, status=GuideStatus.ON_LEAVE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    assert resp.json()["is_available"] is False


@pytest.mark.asyncio
async def test_check_availability_inactive_status(
    client: AsyncClient, db: AsyncSession
):
    """INACTIVE status returns is_available=False."""
    guide = await _create_guide(db, status=GuideStatus.INACTIVE)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    assert resp.json()["is_available"] is False


@pytest.mark.asyncio
async def test_check_availability_response_has_guide_id(
    client: AsyncClient, db: AsyncSession
):
    """Response includes guide_id as string (line 488)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    assert resp.json()["guide_id"] == str(guide.id)


@pytest.mark.asyncio
async def test_check_availability_response_has_last_updated(
    client: AsyncClient, db: AsyncSession
):
    """Response includes last_updated field (line 491)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200
    assert "last_updated" in resp.json()


@pytest.mark.asyncio
async def test_check_availability_not_found_detail(client: AsyncClient):
    """Non-existent guide returns 'Guide not found' (lines 482-485)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}/availability")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


@pytest.mark.asyncio
async def test_check_availability_no_auth_needed(
    client: AsyncClient, db: AsyncSession
):
    """Availability check is public — no auth required (line 471-475)."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert resp.status_code == 200


# ===========================================================================
# Composite / end-to-end scenarios
# ===========================================================================

@pytest.mark.asyncio
async def test_create_guide_then_book_then_review_workflow(
    client: AsyncClient, db: AsyncSession, admin_user: User, test_user: User
):
    """Full workflow: create guide, book it, add review."""
    # Create guide
    create_resp = await client.post(
        BASE,
        json=_guide_payload(),
        headers=auth_headers(admin_user),
    )
    assert create_resp.status_code == 201
    guide_id = create_resp.json()["id"]

    # Book
    book_resp = await client.post(
        f"{BASE}/{guide_id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert book_resp.status_code == 201

    # Review
    review_resp = await client.post(
        f"{BASE}/{guide_id}/reviews",
        json={"rating": 5.0, "title": "Excellent!", "content": "Highly recommend."},
        headers=auth_headers(test_user),
    )
    assert review_resp.status_code == 201
    assert review_resp.json()["rating"] == 5.0


@pytest.mark.asyncio
async def test_update_guide_status_then_check_availability(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update status to inactive then check availability returns False."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)

    # Update status to inactive
    await client.put(
        f"{BASE}/{guide.id}",
        json={"status": "inactive"},
        headers=auth_headers(admin_user),
    )

    # Check availability
    avail_resp = await client.get(f"{BASE}/{guide.id}/availability")
    assert avail_resp.status_code == 200
    assert avail_resp.json()["is_available"] is False


@pytest.mark.asyncio
async def test_multiple_reviews_accumulate_rating_correctly(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Three reviews produce correct average rating."""
    guide = await _create_guide(db, rating=0.0, review_count=0)
    headers = auth_headers(test_user)

    for rating in [5.0, 3.0, 4.0]:
        await client.post(
            f"{BASE}/{guide.id}/reviews",
            json={"rating": rating},
            headers=headers,
        )

    await db.refresh(guide)
    expected_avg = (5.0 + 3.0 + 4.0) / 3
    assert abs(guide.rating - expected_avg) < 0.01
    assert guide.review_count == 3


@pytest.mark.asyncio
async def test_delete_guide_then_booking_returns_404(
    client: AsyncClient, db: AsyncSession, admin_user: User, test_user: User
):
    """After guide is deleted, booking attempt returns 404."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    guide_id = guide.id

    # Delete guide
    await client.delete(f"{BASE}/{guide_id}", headers=auth_headers(admin_user))

    # Try to book deleted guide
    resp = await client.post(
        f"{BASE}/{guide_id}/book",
        json=_booking_payload(),
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_list_guides_combined_filters(
    client: AsyncClient, db: AsyncSession
):
    """Multiple filters combined don't crash (all filter branches hit)."""
    await _create_guide(
        db,
        country="Kenya",
        city="Nairobi",
        is_verified=True,
        is_featured=True,
        status=GuideStatus.AVAILABLE,
        languages="English, Swahili",
    )
    resp = await client.get(
        f"{BASE}?country=Kenya&city=Nairobi&verified_only=true"
        f"&featured_only=true&available_only=true&languages=English"
        f"&sort_by=rating&skip=0&limit=5"
    )
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)
