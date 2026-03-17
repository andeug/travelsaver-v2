"""Tests for tourism guide endpoints: list, detail, CRUD, access control."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.guide import TourismGuide, GuideStatus
from app.models.user import User
from tests.conftest import auth_headers


BASE = "/api/v1/guides"


async def _create_guide(db: AsyncSession) -> TourismGuide:
    """Insert a guide directly via the ORM and return it."""
    guide = TourismGuide(
        first_name="John",
        last_name="Safari",
        email=f"guide-{uuid.uuid4().hex[:8]}@test.com",
        phone="+254700111222",
        bio="Expert safari guide with 10 years of experience.",
        languages="English, Swahili",
        experience_years=10,
        country="Kenya",
        city="Nairobi",
        hourly_rate=5000.0,
        daily_rate=30000.0,
        currency="KES",
        status=GuideStatus.AVAILABLE,
        rating=4.7,
        review_count=50,
        total_tours=120,
        is_verified=True,
        is_featured=False,
        max_group_size=12,
        provides_transport=True,
    )
    db.add(guide)
    await db.flush()
    return guide


# ---- GET /guides (list) ---------------------------------------------------

@pytest.mark.asyncio
async def test_list_guides_public(client: AsyncClient, db: AsyncSession):
    """Public endpoint returns a paginated list of guides."""
    await _create_guide(db)
    resp = await client.get(BASE)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_list_guides_empty(client: AsyncClient):
    """Returns empty items list when no guides exist."""
    resp = await client.get(BASE)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


# ---- GET /guides/{guide_id} (detail) --------------------------------------

@pytest.mark.asyncio
async def test_get_guide_detail(client: AsyncClient, db: AsyncSession):
    """Fetch a single guide by ID."""
    guide = await _create_guide(db)
    resp = await client.get(f"{BASE}/{guide.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["first_name"] == "John"
    assert data["last_name"] == "Safari"
    assert data["country"] == "Kenya"
    assert data["hourly_rate"] == 5000.0


@pytest.mark.asyncio
async def test_get_guide_not_found(client: AsyncClient):
    """Requesting a non-existent guide returns 404."""
    random_id = uuid.uuid4()
    resp = await client.get(f"{BASE}/{random_id}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Guide not found"


# ---- POST /guides (create, admin only) ------------------------------------

@pytest.mark.asyncio
async def test_create_guide_as_admin(client: AsyncClient, admin_user: User):
    """Admin can create a new guide."""
    headers = auth_headers(admin_user)
    payload = {
        "first_name": "Alice",
        "last_name": "Trekker",
        "email": f"alice-{uuid.uuid4().hex[:8]}@test.com",
        "phone": "+254700333444",
        "bio": "Mountain trekking specialist.",
        "languages": "English, French",
        "experience_years": 5,
        "country": "Tanzania",
        "city": "Arusha",
        "hourly_rate": 4000.0,
        "daily_rate": 25000.0,
        "currency": "TZS",
        "max_group_size": 8,
        "provides_transport": False,
    }
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["first_name"] == "Alice"
    assert data["last_name"] == "Trekker"
    assert data["country"] == "Tanzania"


@pytest.mark.asyncio
async def test_create_guide_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot create a guide."""
    headers = auth_headers(test_user)
    payload = {
        "first_name": "Bob",
        "last_name": "Guide",
        "email": f"bob-{uuid.uuid4().hex[:8]}@test.com",
        "languages": "English",
        "experience_years": 1,
        "country": "Kenya",
        "city": "Nairobi",
        "hourly_rate": 2000.0,
        "daily_rate": 12000.0,
    }
    resp = await client.post(BASE, json=payload, headers=headers)
    assert resp.status_code == 403


# ---- PUT /guides/{guide_id} (update, admin only) --------------------------

@pytest.mark.asyncio
async def test_update_guide_as_admin(
    client: AsyncClient, admin_user: User, db: AsyncSession
):
    """Admin can update guide fields."""
    guide = await _create_guide(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{guide.id}",
        json={"bio": "Updated bio.", "hourly_rate": 6000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["bio"] == "Updated bio."
    assert data["hourly_rate"] == 6000.0


@pytest.mark.asyncio
async def test_update_guide_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent guide returns 404."""
    headers = auth_headers(admin_user)
    random_id = uuid.uuid4()
    resp = await client.put(
        f"{BASE}/{random_id}",
        json={"bio": "Does not matter"},
        headers=headers,
    )
    assert resp.status_code == 404


# ---- DELETE /guides/{guide_id} (super admin only) -------------------------

@pytest.mark.asyncio
async def test_delete_guide_as_admin(
    client: AsyncClient, admin_user: User, db: AsyncSession
):
    """Super admin can delete a guide."""
    guide = await _create_guide(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=headers)
    assert resp.status_code == 204

    # Verify it's gone
    resp2 = await client.get(f"{BASE}/{guide.id}")
    assert resp2.status_code == 404


@pytest.mark.asyncio
async def test_delete_guide_forbidden_for_regular_user(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Regular user cannot delete a guide."""
    guide = await _create_guide(db)
    headers = auth_headers(test_user)
    resp = await client.delete(f"{BASE}/{guide.id}", headers=headers)
    assert resp.status_code == 403
