"""Tests for SearchService — direct service-layer tests."""
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.destination import Destination
from app.models.guide import TourismGuide
from app.models.user import User
from app.services.search_service import SearchService


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_destination(db: AsyncSession, **overrides) -> Destination:
    defaults = dict(
        name="Zanzibar Beach",
        slug=f"zanzibar-beach-{uuid.uuid4().hex[:8]}",
        country="Tanzania",
        continent="Africa",
        description="Pristine white sand beaches and turquoise waters.",
        short_description="Beautiful island getaway.",
        price_from=12000.0,
        rating=4.6,
        review_count=80,
        is_featured=False,
        is_active=True,
        latitude=-6.1659,
        longitude=39.2026,
        climate="tropical",
        best_season="Jun-Oct",
        safety_score=7.5,
    )
    defaults.update(overrides)
    d = Destination(**defaults)
    db.add(d)
    await db.flush()
    return d


async def _create_guide(db: AsyncSession, **overrides) -> TourismGuide:
    defaults = dict(
        first_name="Safari",
        last_name="Expert",
        email=f"guide-{uuid.uuid4().hex[:8]}@test.com",
        languages="English, Swahili",
        country="Kenya",
        city="Nairobi",
        hourly_rate=50.0,
        daily_rate=350.0,
        rating=4.7,
        specializations="adventure, wildlife",
        bio="Experienced safari guide.",
    )
    defaults.update(overrides)
    g = TourismGuide(**defaults)
    db.add(g)
    await db.flush()
    return g


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_global_search_destinations(db: AsyncSession):
    """global_search with entity_type=destination finds matching destinations."""
    await _create_destination(db, name="Mount Kenya Lodge")
    svc = SearchService(db)
    result = await svc.global_search("Kenya", entity_type="destination")
    assert result.total >= 1
    assert "destinations" in result.results
    hit = result.results["destinations"][0]
    assert hit.type == "destination"
    assert "Kenya" in hit.title or "Kenya" in (hit.subtitle or "")


@pytest.mark.asyncio
async def test_global_search_guides(db: AsyncSession):
    """global_search with entity_type=guide finds matching guides."""
    await _create_guide(db, first_name="John", last_name="Safari")
    svc = SearchService(db)
    result = await svc.global_search("Safari", entity_type="guide")
    assert result.total >= 1
    assert "guides" in result.results
    hit = result.results["guides"][0]
    assert hit.type == "guide"


@pytest.mark.asyncio
async def test_global_search_multiple_entities(db: AsyncSession):
    """global_search with entity_type=all returns multiple entity buckets."""
    await _create_destination(db, name="Serengeti Plains", description="Vast Serengeti wildlife.")
    await _create_guide(db, first_name="Serengeti", last_name="Guide", email=f"sg-{uuid.uuid4().hex[:8]}@test.com")
    svc = SearchService(db)
    result = await svc.global_search("Serengeti", entity_type="all")
    assert result.total >= 2
    assert "destinations" in result.results
    assert "guides" in result.results


@pytest.mark.asyncio
async def test_autocomplete_results(db: AsyncSession):
    """autocomplete returns suggestions matching prefix."""
    await _create_destination(db, name="Amboseli Park", country="Kenya")
    svc = SearchService(db)
    result = await svc.autocomplete("Amb")
    assert len(result.suggestions) >= 1
    assert result.suggestions[0]["type"] == "destination"
    assert "Amboseli" in result.suggestions[0]["text"]


@pytest.mark.asyncio
async def test_search_empty_query(db: AsyncSession):
    """global_search with empty query returns zero results."""
    svc = SearchService(db)
    result = await svc.global_search("")
    assert result.total == 0
    assert result.results == {}

    result2 = await svc.global_search("   ")
    assert result2.total == 0


@pytest.mark.asyncio
async def test_search_pagination(db: AsyncSession):
    """search_destinations respects skip/limit for pagination."""
    for i in range(5):
        await _create_destination(
            db,
            name=f"PageDest {i}",
            slug=f"pagedest-{i}-{uuid.uuid4().hex[:8]}",
            description="Pagination test destination.",
        )

    svc = SearchService(db)
    rows, total = await svc.search_destinations(query="PageDest", limit=2, skip=0)
    assert len(rows) <= 2
    assert total >= 5

    rows2, _ = await svc.search_destinations(query="PageDest", limit=2, skip=2)
    assert len(rows2) <= 2
    # The two pages should not overlap
    ids1 = {r.id for r in rows}
    ids2 = {r.id for r in rows2}
    assert ids1.isdisjoint(ids2)
