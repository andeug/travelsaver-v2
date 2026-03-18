"""Tests for app/services/advanced_search.py — covers search, suggestions, trending, filters."""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
import pytest_asyncio
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.destination import Destination
from app.models.guide import TourismGuide, GuideStatus
from app.models.community import Post
from app.models.search_log import SearchLog
from app.models.user import User
from app.services.advanced_search import (
    AdvancedSearchService,
    AdvancedSearchResponse,
    ScoredSearchHit,
    TrendingSearch,
    SearchSuggestion,
    DestinationFilters,
    BookingFilters,
    GuideFilters,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_destination(name: str, country: str = "Kenya", continent: str = "Africa",
                       price_from: float = 10000.0, rating: float = 4.0,
                       safety_score: float = 7.0, is_active: bool = True,
                       activities: str = "") -> Destination:
    return Destination(
        name=name,
        slug=f"dest-{uuid.uuid4().hex[:8]}",
        country=country,
        continent=continent,
        description=f"{name} is a wonderful place.",
        short_description=f"Visit {name}.",
        price_from=price_from,
        rating=rating,
        review_count=10,
        is_active=is_active,
        is_featured=False,
        safety_score=safety_score,
        activities=activities or f"hiking,safari,{name.lower()}",
    )


def _make_guide(first_name: str, last_name: str, specialty: str = "Wildlife",
                rating: float = 4.5) -> TourismGuide:
    return TourismGuide(
        first_name=first_name,
        last_name=last_name,
        bio=f"Expert {specialty} guide",
        specializations=specialty,
        status=GuideStatus.AVAILABLE,
        rating=rating,
        experience_years=5,
        languages="English,Swahili",
        email=f"{first_name.lower()}.{last_name.lower()}@guide.com",
        country="Kenya",
        city="Nairobi",
        hourly_rate=2000.0,
        daily_rate=12000.0,
    )


def _make_post(title: str, is_approved: bool = True) -> Post:
    return Post(
        title=title,
        content=f"Content about {title}",
        is_approved=is_approved,
        likes_count=5,
    )


def _make_search_log(query: str, entity_type: str = "all", results_count: int = 5,
                     days_ago: int = 0) -> SearchLog:
    return SearchLog(
        query=query,
        entity_type=entity_type,
        results_count=results_count,
        created_at=datetime.now(timezone.utc) - timedelta(days=days_ago),
    )


# ---------------------------------------------------------------------------
# search_destinations
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_search_destinations_empty_query(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("")
    assert isinstance(result, AdvancedSearchResponse)
    assert result.total == 0
    assert result.results == []


@pytest.mark.asyncio
async def test_search_destinations_whitespace_query(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("   ")
    assert result.total == 0


@pytest.mark.asyncio
async def test_search_destinations_finds_by_name(db: AsyncSession):
    dest = _make_destination("Serengeti National Park")
    db.add(dest)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("Serengeti")
    assert result.total >= 1
    titles = [r.title for r in result.results]
    assert "Serengeti National Park" in titles


@pytest.mark.asyncio
async def test_search_destinations_finds_by_country(db: AsyncSession):
    dest = _make_destination("Nairobi City", country="Kenya")
    db.add(dest)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("Kenya")
    assert result.total >= 1


@pytest.mark.asyncio
async def test_search_destinations_inactive_excluded(db: AsyncSession):
    inactive = _make_destination("Hidden Gem", is_active=False)
    db.add(inactive)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("Hidden Gem")
    assert result.total == 0


@pytest.mark.asyncio
async def test_search_destinations_pagination(db: AsyncSession):
    for i in range(5):
        db.add(_make_destination(f"Paginated Dest {i}"))
    await db.flush()

    svc = AdvancedSearchService(db)
    page1 = await svc.search_destinations("Paginated Dest", page=1, page_size=3)
    page2 = await svc.search_destinations("Paginated Dest", page=2, page_size=3)
    assert page1.page == 1
    assert page2.page == 2
    assert len(page1.results) <= 3


@pytest.mark.asyncio
async def test_search_destinations_with_price_min_filter(db: AsyncSession):
    cheap = _make_destination("Budget Safari", price_from=5000.0)
    expensive = _make_destination("Luxury Safari", price_from=50000.0)
    db.add(cheap)
    db.add(expensive)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(price_min=30000.0)
    result = await svc.search_destinations("Safari", filters=filters)
    for r in result.results:
        assert r.metadata["price_from"] >= 30000.0


@pytest.mark.asyncio
async def test_search_destinations_with_price_max_filter(db: AsyncSession):
    cheap = _make_destination("Budget Retreat", price_from=5000.0)
    pricey = _make_destination("Premium Retreat", price_from=80000.0)
    db.add(cheap)
    db.add(pricey)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(price_max=20000.0)
    result = await svc.search_destinations("Retreat", filters=filters)
    for r in result.results:
        assert r.metadata["price_from"] <= 20000.0


@pytest.mark.asyncio
async def test_search_destinations_with_rating_filter(db: AsyncSession):
    good = _make_destination("Good Destination", rating=4.5)
    bad = _make_destination("Poor Destination", rating=2.0)
    db.add(good)
    db.add(bad)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(rating_min=4.0)
    result = await svc.search_destinations("Destination", filters=filters)
    for r in result.results:
        assert r.metadata["rating"] >= 4.0


@pytest.mark.asyncio
async def test_search_destinations_with_continent_filter(db: AsyncSession):
    africa = _make_destination("African Destination", continent="Africa")
    europe = _make_destination("European Destination", continent="Europe", country="France")
    db.add(africa)
    db.add(europe)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(continent="Africa")
    result = await svc.search_destinations("Destination", filters=filters)
    names = [r.title for r in result.results]
    assert "African Destination" in names


@pytest.mark.asyncio
async def test_search_destinations_with_safety_filter(db: AsyncSession):
    safe = _make_destination("Safe Destination", safety_score=9.0)
    unsafe = _make_destination("Risky Destination", safety_score=3.0)
    db.add(safe)
    db.add(unsafe)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(safety_min=8.0)
    result = await svc.search_destinations("Destination", filters=filters)
    for r in result.results:
        assert r.metadata["safety_score"] >= 8.0


@pytest.mark.asyncio
async def test_search_destinations_with_activities_filter(db: AsyncSession):
    hiking = _make_destination("Hiking Paradise", activities="hiking,camping")
    beach = _make_destination("Beach Resort", activities="swimming,surfing")
    db.add(hiking)
    db.add(beach)
    await db.flush()

    svc = AdvancedSearchService(db)
    filters = DestinationFilters(activities=["hiking"])
    result = await svc.search_destinations("hiking", filters=filters)
    names = [r.title for r in result.results]
    assert "Hiking Paradise" in names


@pytest.mark.asyncio
async def test_search_destinations_hit_has_metadata(db: AsyncSession):
    dest = _make_destination("Metadata Test Dest", price_from=25000.0, rating=4.7)
    db.add(dest)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_destinations("Metadata Test Dest")
    assert result.total >= 1
    hit = result.results[0]
    assert "price_from" in hit.metadata
    assert "rating" in hit.metadata
    assert "safety_score" in hit.metadata
    assert hit.type == "destination"


# ---------------------------------------------------------------------------
# search_with_filters
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_search_with_filters_destination_entity(db: AsyncSession):
    db.add(_make_destination("Filter Test Destination"))
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_with_filters("Filter Test", "destination", {})
    assert isinstance(result, AdvancedSearchResponse)
    assert result.entity_type == "destination"


@pytest.mark.asyncio
async def test_search_with_filters_unknown_entity_defaults_to_destination(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.search_with_filters("test", "unknown_entity", {})
    assert isinstance(result, AdvancedSearchResponse)


@pytest.mark.asyncio
async def test_search_with_filters_booking_entity(db: AsyncSession, test_user):
    from app.models.booking import Booking, BookingStatus, BookingType
    from datetime import datetime, timezone, timedelta

    b = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.CONFIRMED,
        total_amount=10000.0,
        currency="KES",
        booking_reference=f"BK{uuid.uuid4().hex[:10].upper()}",
        start_date=datetime.now(timezone.utc) + timedelta(days=10),
        end_date=datetime.now(timezone.utc) + timedelta(days=17),
        travelers_count=2,
    )
    db.add(b)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc.search_with_filters("", "booking", {}, user_id=test_user.id)
    assert isinstance(result, AdvancedSearchResponse)
    assert result.entity_type == "booking"
    assert result.total >= 1


@pytest.mark.asyncio
async def test_search_with_filters_guide_entity(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.search_with_filters("guide", "guide", {})
    assert isinstance(result, AdvancedSearchResponse)


# ---------------------------------------------------------------------------
# get_trending_searches
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_trending_searches_empty(db: AsyncSession):
    svc = AdvancedSearchService(db)
    results = await svc.get_trending_searches(limit=5, days=7)
    assert isinstance(results, list)


@pytest.mark.asyncio
async def test_get_trending_searches_with_data(db: AsyncSession):
    for _ in range(3):
        db.add(_make_search_log("nairobi safari", days_ago=1))
    for _ in range(2):
        db.add(_make_search_log("mombasa beach", days_ago=2))
    await db.flush()

    svc = AdvancedSearchService(db)
    results = await svc.get_trending_searches(limit=10, days=7)
    assert len(results) >= 2
    assert all(isinstance(r, TrendingSearch) for r in results)
    # Most popular should be first
    counts = [r.count for r in results]
    assert counts == sorted(counts, reverse=True)


@pytest.mark.asyncio
async def test_get_trending_searches_old_queries_excluded(db: AsyncSession):
    db.add(_make_search_log("old query", days_ago=10))
    await db.flush()

    svc = AdvancedSearchService(db)
    results = await svc.get_trending_searches(limit=10, days=7)
    query_texts = [r.query for r in results]
    assert "old query" not in query_texts


# ---------------------------------------------------------------------------
# get_search_suggestions
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_search_suggestions_too_short(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.get_search_suggestions("a")
    assert result == []


@pytest.mark.asyncio
async def test_get_search_suggestions_empty(db: AsyncSession):
    svc = AdvancedSearchService(db)
    result = await svc.get_search_suggestions("")
    assert result == []


@pytest.mark.asyncio
async def test_get_search_suggestions_destinations(db: AsyncSession):
    dest = _make_destination("Kilimanjaro Trek", country="Tanzania")
    db.add(dest)
    await db.flush()

    svc = AdvancedSearchService(db)
    suggestions = await svc.get_search_suggestions("Kilim")
    assert len(suggestions) >= 1
    texts = [s.text for s in suggestions]
    assert any("Kilimanjaro" in t for t in texts)
    assert all(isinstance(s, SearchSuggestion) for s in suggestions)


@pytest.mark.asyncio
async def test_get_search_suggestions_guides(db: AsyncSession):
    guide = _make_guide("Samuel", "Mukono")
    db.add(guide)
    await db.flush()

    svc = AdvancedSearchService(db)
    suggestions = await svc.get_search_suggestions("Sa")
    guide_suggs = [s for s in suggestions if s.type == "guide"]
    assert len(guide_suggs) >= 1
    assert any("Samuel" in s.text for s in guide_suggs)


@pytest.mark.asyncio
async def test_get_search_suggestions_community_posts(db: AsyncSession, test_user):
    post = _make_post("Amazing Safari Adventure")
    post.user_id = test_user.id
    db.add(post)
    await db.flush()

    svc = AdvancedSearchService(db)
    suggestions = await svc.get_search_suggestions("Amazing")
    post_suggs = [s for s in suggestions if s.type == "post"]
    assert len(post_suggs) >= 1


@pytest.mark.asyncio
async def test_get_search_suggestions_unapproved_posts_excluded(db: AsyncSession, test_user):
    unapproved = _make_post("Unapproved Banana Post", is_approved=False)
    unapproved.user_id = test_user.id
    db.add(unapproved)
    await db.flush()

    svc = AdvancedSearchService(db)
    suggestions = await svc.get_search_suggestions("Banana")
    post_suggs = [s for s in suggestions if s.type == "post"]
    texts = [s.text for s in post_suggs]
    assert "Unapproved Banana Post" not in texts


@pytest.mark.asyncio
async def test_get_search_suggestions_respects_limit(db: AsyncSession):
    for i in range(15):
        db.add(_make_destination(f"Limiter Dest {i}"))
    await db.flush()

    svc = AdvancedSearchService(db)
    suggestions = await svc.get_search_suggestions("Limiter", limit=5)
    assert len(suggestions) <= 5


# ---------------------------------------------------------------------------
# track_search
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_track_search_no_user(db: AsyncSession):
    svc = AdvancedSearchService(db)
    # Should not raise
    await svc.track_search(None, "nairobi", results_count=3)
    await db.flush()
    # Verify a SearchLog was added
    from sqlalchemy import select
    count = (await db.execute(
        select(SearchLog).where(SearchLog.query == "nairobi")
    )).scalars().all()
    assert len(count) >= 1


@pytest.mark.asyncio
async def test_track_search_with_user(db: AsyncSession, test_user):
    svc = AdvancedSearchService(db)
    await svc.track_search(test_user.id, "Safari Tours", results_count=10, entity_type="destination")
    await db.flush()

    from sqlalchemy import select
    logs = (await db.execute(
        select(SearchLog).where(SearchLog.query == "safari tours")
    )).scalars().all()
    assert len(logs) >= 1
    assert logs[0].entity_type == "destination"


@pytest.mark.asyncio
async def test_track_search_lowercases_query(db: AsyncSession):
    svc = AdvancedSearchService(db)
    await svc.track_search(None, "UPPERCASE QUERY", results_count=0)
    await db.flush()

    from sqlalchemy import select
    logs = (await db.execute(
        select(SearchLog).where(SearchLog.query == "uppercase query")
    )).scalars().all()
    assert len(logs) >= 1


# ---------------------------------------------------------------------------
# Model classes / DTOs
# ---------------------------------------------------------------------------

def test_scored_search_hit_defaults():
    hit = ScoredSearchHit(id="abc", type="destination", title="Test")
    assert hit.relevance_score == 0.0
    assert hit.metadata == {}
    assert hit.subtitle is None
    assert hit.description is None


def test_advanced_search_response_structure():
    resp = AdvancedSearchResponse(
        query="test",
        entity_type="destination",
        total=5,
        page=1,
        page_size=20,
        results=[],
    )
    assert resp.query == "test"
    assert resp.entity_type == "destination"
    assert resp.total == 5


def test_trending_search_model():
    t = TrendingSearch(query="nairobi", count=42)
    assert t.query == "nairobi"
    assert t.count == 42


def test_search_suggestion_model():
    s = SearchSuggestion(id="x", text="Nairobi, Kenya", type="destination")
    assert s.type == "destination"


def test_destination_filters_all_none():
    f = DestinationFilters()
    assert f.price_min is None
    assert f.activities is None


def test_destination_filters_with_values():
    f = DestinationFilters(price_min=1000, price_max=50000, continent="Africa",
                           rating_min=4.0, visa_required=False, safety_min=7.0,
                           activities=["hiking"])
    assert f.price_min == 1000
    assert f.activities == ["hiking"]


def test_booking_filters_model():
    f = BookingFilters(status="confirmed", amount_min=5000.0)
    assert f.status == "confirmed"
    assert f.amount_min == 5000.0


def test_guide_filters_model():
    f = GuideFilters(specialty="Wildlife", rating_min=4.0, price_max=10000.0, language="English")
    assert f.specialty == "Wildlife"
    assert f.language == "English"


# ---------------------------------------------------------------------------
# _search_bookings_filtered edge cases
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_search_bookings_filtered_with_filters(db: AsyncSession, test_user):
    from app.models.booking import Booking, BookingStatus, BookingType
    from datetime import datetime, timezone, timedelta

    b = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.CONFIRMED,
        total_amount=15000.0,
        currency="KES",
        booking_reference=f"BK{uuid.uuid4().hex[:10].upper()}",
        special_requests="window seat",
        start_date=datetime.now(timezone.utc) + timedelta(days=5),
        end_date=datetime.now(timezone.utc) + timedelta(days=12),
        travelers_count=1,
    )
    db.add(b)
    await db.flush()

    svc = AdvancedSearchService(db)
    # Search by special_requests text
    result = await svc._search_bookings_filtered(
        "window seat", {}, user_id=test_user.id
    )
    assert result.total >= 1
    assert result.entity_type == "booking"


@pytest.mark.asyncio
async def test_search_bookings_filtered_status_filter(db: AsyncSession, test_user):
    from app.models.booking import Booking, BookingStatus, BookingType
    from datetime import datetime, timezone, timedelta

    b = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.PENDING,
        total_amount=5000.0,
        currency="KES",
        booking_reference=f"BK{uuid.uuid4().hex[:10].upper()}",
        start_date=datetime.now(timezone.utc) + timedelta(days=5),
        end_date=datetime.now(timezone.utc) + timedelta(days=10),
        travelers_count=1,
    )
    db.add(b)
    await db.flush()

    svc = AdvancedSearchService(db)
    result = await svc._search_bookings_filtered(
        "", {"status": "pending", "amount_min": 1000.0, "amount_max": 10000.0},
        user_id=test_user.id
    )
    assert result.total >= 1
