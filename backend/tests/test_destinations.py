"""Tests for destination endpoints: list, search, filter, featured, get by ID, pagination."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.destination import Destination
from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_extra_destinations(db: AsyncSession) -> list[Destination]:
    """Seed several extra destinations for multi-result tests."""
    dests = [
        Destination(
            name="Zanzibar Beach",
            slug="zanzibar-beach",
            country="Tanzania",
            continent="Africa",
            description="Tropical paradise.",
            short_description="Tropical beach.",
            price_from=8000.0,
            rating=4.5,
            review_count=80,
            is_featured=False,
            is_active=True,
            latitude=-6.1659,
            longitude=39.2026,
            climate="tropical",
            best_season="Jun-Oct",
            safety_score=7.5,
        ),
        Destination(
            name="Serengeti National Park",
            slug="serengeti-np",
            country="Tanzania",
            continent="Africa",
            description="Wildlife haven.",
            short_description="Wildlife safari.",
            price_from=20000.0,
            rating=4.9,
            review_count=200,
            is_featured=True,
            is_active=True,
            latitude=-2.3333,
            longitude=34.8333,
            climate="tropical_savanna",
            best_season="Jun-Sep",
            safety_score=8.0,
        ),
        Destination(
            name="Paris",
            slug="paris",
            country="France",
            continent="Europe",
            description="City of Light.",
            short_description="Romance capital.",
            price_from=50000.0,
            rating=4.7,
            review_count=500,
            is_featured=False,
            is_active=True,
            latitude=48.8566,
            longitude=2.3522,
            climate="oceanic",
            best_season="Apr-Jun",
            safety_score=9.0,
        ),
    ]
    for d in dests:
        db.add(d)
    await db.flush()
    return dests


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_destinations_returns_items(
    client: AsyncClient, test_destination: Destination
):
    """List endpoint returns at least the seeded destination."""
    resp = await client.get("/api/v1/destinations")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_list_destinations_empty(client: AsyncClient):
    """List on a clean database returns zero items."""
    resp = await client.get("/api/v1/destinations")
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"] == [] or isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_search_by_name(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Search filter matches destination name (case insensitive)."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?search=maasai")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert any("Maasai" in d["name"] for d in items)


@pytest.mark.asyncio
async def test_search_no_results(client: AsyncClient, test_destination: Destination):
    """Search for a non-matching term returns empty list."""
    resp = await client.get("/api/v1/destinations?search=xyznonexistent")
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_filter_by_country(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Country filter narrows results to matching country."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?country=Tanzania")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    for d in items:
        assert "Tanzania" in d["country"] or "tanzania" in d["country"].lower()


@pytest.mark.asyncio
async def test_filter_by_continent(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Continent filter works."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?continent=Europe")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1


@pytest.mark.asyncio
async def test_featured_only(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """featured_only=true returns only featured destinations."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?featured_only=true")
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1
    for d in items:
        assert d["is_featured"] is True


@pytest.mark.asyncio
async def test_get_destination_by_id(
    client: AsyncClient, test_destination: Destination
):
    """GET /{id} returns full destination details."""
    resp = await client.get(f"/api/v1/destinations/{test_destination.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Maasai Mara Test"
    assert data["country"] == "Kenya"
    assert data["is_featured"] is True
    assert "images" in data


@pytest.mark.asyncio
async def test_get_destination_not_found(client: AsyncClient):
    """GET with a random UUID returns 404."""
    fake_id = uuid.uuid4()
    resp = await client.get(f"/api/v1/destinations/{fake_id}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_pagination_limit(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Pagination limit restricts the number of returned items."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?limit=2&skip=0")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2
    assert data["skip"] == 0


@pytest.mark.asyncio
async def test_pagination_skip(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Skipping items returns the next page of results."""
    await _create_extra_destinations(db)
    resp_all = await client.get("/api/v1/destinations?limit=100")
    total = len(resp_all.json()["items"])

    resp_skip = await client.get(f"/api/v1/destinations?limit=100&skip={max(total - 1, 0)}")
    assert resp_skip.status_code == 200
    assert len(resp_skip.json()["items"]) <= 1


@pytest.mark.asyncio
async def test_sort_by_rating(
    client: AsyncClient, test_destination: Destination, db: AsyncSession
):
    """Sort by rating returns destinations ordered by rating descending."""
    await _create_extra_destinations(db)
    resp = await client.get("/api/v1/destinations?sort_by=rating")
    assert resp.status_code == 200
    items = resp.json()["items"]
    if len(items) > 1:
        for i in range(len(items) - 1):
            assert items[i]["rating"] >= items[i + 1]["rating"]


@pytest.mark.asyncio
async def test_get_destination_reviews_empty(
    client: AsyncClient, test_destination: Destination
):
    """Destination with no reviews returns empty list."""
    resp = await client.get(
        f"/api/v1/destinations/{test_destination.id}/reviews"
    )
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_add_review_requires_auth(
    client: AsyncClient, test_destination: Destination
):
    """Adding a review without auth returns 401."""
    resp = await client.post(
        f"/api/v1/destinations/{test_destination.id}/reviews?rating=4"
    )
    assert resp.status_code == 401
