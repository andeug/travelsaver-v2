"""HTTP-level tests for the destinations API."""
import uuid

import pytest
from httpx import AsyncClient

from app.models.destination import Destination
from app.models.user import User
from sqlalchemy.ext.asyncio import AsyncSession
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_destination(db: AsyncSession, **overrides) -> Destination:
    defaults = dict(
        name="Lake Nakuru",
        slug=f"lake-nakuru-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="Famous flamingo lake and wildlife sanctuary.",
        short_description="Flamingo paradise.",
        price_from=9000.0,
        rating=4.3,
        review_count=45,
        is_featured=False,
        is_active=True,
        safety_score=7.0,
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
async def test_list_destinations(client: AsyncClient):
    """GET /destinations returns paginated list."""
    resp = await client.get("/api/v1/destinations")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data
    assert data["total"] >= 0


@pytest.mark.asyncio
async def test_get_destination_by_id(client: AsyncClient, db: AsyncSession):
    """GET /destinations/{id} returns the destination."""
    dest = await _seed_destination(db)
    await db.commit()

    resp = await client.get(f"/api/v1/destinations/{dest.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == dest.name
    assert data["country"] == "Kenya"


@pytest.mark.asyncio
async def test_search_destinations(client: AsyncClient, db: AsyncSession):
    """GET /destinations?search= filters by search term."""
    await _seed_destination(db, name="UniqueSearchPlace999")
    await db.commit()

    resp = await client.get("/api/v1/destinations", params={"search": "UniqueSearchPlace999"})
    assert resp.status_code == 200
    data = resp.json()
    names = [item["name"] for item in data["items"]]
    assert "UniqueSearchPlace999" in names


@pytest.mark.asyncio
async def test_featured_destinations(client: AsyncClient, db: AsyncSession):
    """GET /destinations?featured_only=true returns only featured."""
    await _seed_destination(db, name="FeaturedSpot", is_featured=True)
    await db.commit()

    resp = await client.get("/api/v1/destinations", params={"featured_only": "true"})
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_featured"] is True


@pytest.mark.asyncio
async def test_create_destination_requires_admin(client: AsyncClient, test_user: User):
    """POST /destinations with non-admin user returns 403."""
    headers = auth_headers(test_user)
    payload = {
        "name": "No Access",
        "slug": f"no-access-{uuid.uuid4().hex[:8]}",
        "country": "Kenya",
        "continent": "Africa",
        "description": "Should be denied.",
        "price_from": 5000.0,
    }
    resp = await client.post("/api/v1/destinations", json=payload, headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_and_get_destination(client: AsyncClient, admin_user: User):
    """POST /destinations creates; GET retrieves it."""
    headers = auth_headers(admin_user)
    slug = f"admin-created-{uuid.uuid4().hex[:8]}"
    payload = {
        "name": "Admin Created",
        "slug": slug,
        "country": "Tanzania",
        "continent": "Africa",
        "description": "Created by admin test.",
        "short_description": "Admin test destination.",
        "price_from": 12000.0,
    }
    resp = await client.post("/api/v1/destinations", json=payload, headers=headers)
    assert resp.status_code == 201
    dest_id = resp.json()["id"]

    get_resp = await client.get(f"/api/v1/destinations/{dest_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["slug"] == slug


@pytest.mark.asyncio
async def test_destination_reviews(client: AsyncClient, db: AsyncSession, test_user: User):
    """POST review then GET reviews for a destination."""
    dest = await _seed_destination(db)
    await db.commit()

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/destinations/{dest.id}/reviews",
        params={"rating": 4.5, "title": "Great place", "content": "Loved it!"},
        headers=headers,
    )
    assert resp.status_code == 201

    # Reviews require approval, so listing approved reviews may be empty
    reviews_resp = await client.get(f"/api/v1/destinations/{dest.id}/reviews")
    assert reviews_resp.status_code == 200
    assert isinstance(reviews_resp.json(), list)
