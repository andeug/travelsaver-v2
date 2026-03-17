"""Advanced search service with full-text capabilities, filtering, trending, and suggestions."""

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select, or_, func, desc, case, literal
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class ScoredSearchHit(BaseModel):
    """A single search result with relevance score."""
    id: str
    type: str
    title: str
    subtitle: Optional[str] = None
    description: Optional[str] = None
    relevance_score: float = 0.0
    metadata: dict[str, Any] = {}


class AdvancedSearchResponse(BaseModel):
    """Paginated advanced search results."""
    query: str
    entity_type: str
    total: int
    page: int
    page_size: int
    results: list[ScoredSearchHit]


class TrendingSearch(BaseModel):
    query: str
    count: int


class SearchSuggestion(BaseModel):
    id: str
    text: str
    type: str


# ---------------------------------------------------------------------------
# Filters
# ---------------------------------------------------------------------------

class DestinationFilters(BaseModel):
    price_min: Optional[float] = None
    price_max: Optional[float] = None
    continent: Optional[str] = None
    rating_min: Optional[float] = None
    visa_required: Optional[bool] = None
    safety_min: Optional[float] = None
    activities: Optional[list[str]] = None


class BookingFilters(BaseModel):
    status: Optional[str] = None
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None
    amount_min: Optional[float] = None
    amount_max: Optional[float] = None


class GuideFilters(BaseModel):
    specialty: Optional[str] = None
    rating_min: Optional[float] = None
    price_max: Optional[float] = None
    language: Optional[str] = None


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class AdvancedSearchService:
    """Advanced search with relevance scoring, filters, trending, and suggestions.

    Uses SQL ILIKE with weighted scoring across multiple fields.  When the
    database backend supports PostgreSQL ``ts_vector`` / ``ts_rank`` they can
    be swapped in transparently behind the same public API.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # 1. Full-text destination search with relevance scoring
    # ------------------------------------------------------------------

    async def search_destinations(
        self,
        query: str,
        filters: Optional[DestinationFilters] = None,
        *,
        page: int = 1,
        page_size: int = 20,
    ) -> AdvancedSearchResponse:
        """Full-text search on name, description, country, activities with relevance scoring."""
        from app.models.destination import Destination

        if not query or not query.strip():
            return AdvancedSearchResponse(
                query=query, entity_type="destination", total=0,
                page=page, page_size=page_size, results=[],
            )

        q = query.strip()
        pattern = f"%{q}%"

        # Weighted relevance scoring via CASE expressions:
        #   name exact-start match  -> 10
        #   name contains           ->  7
        #   country contains        ->  5
        #   activities contains     ->  3
        #   description contains    ->  1
        score_expr = (
            case((Destination.name.ilike(f"{q}%"), literal(10)), else_=literal(0))
            + case((Destination.name.ilike(pattern), literal(7)), else_=literal(0))
            + case((Destination.country.ilike(pattern), literal(5)), else_=literal(0))
            + case((Destination.activities.ilike(pattern), literal(3)), else_=literal(0))
            + case((Destination.description.ilike(pattern), literal(1)), else_=literal(0))
        ).label("relevance_score")

        base = (
            select(Destination, score_expr)
            .where(Destination.is_active == True)  # noqa: E712
            .where(
                or_(
                    Destination.name.ilike(pattern),
                    Destination.description.ilike(pattern),
                    Destination.country.ilike(pattern),
                    Destination.activities.ilike(pattern),
                )
            )
        )

        # Apply optional filters
        if filters:
            if filters.price_min is not None:
                base = base.where(Destination.price_from >= filters.price_min)
            if filters.price_max is not None:
                base = base.where(Destination.price_from <= filters.price_max)
            if filters.continent:
                base = base.where(Destination.continent.ilike(f"%{filters.continent}%"))
            if filters.rating_min is not None:
                base = base.where(Destination.rating >= filters.rating_min)
            if filters.visa_required is not None:
                base = base.where(Destination.visa_required == filters.visa_required)
            if filters.safety_min is not None:
                base = base.where(Destination.safety_score >= filters.safety_min)
            if filters.activities:
                for act in filters.activities:
                    base = base.where(Destination.activities.ilike(f"%{act}%"))

        # Count total
        count_stmt = select(func.count()).select_from(base.subquery())
        total = (await self.db.execute(count_stmt)).scalar() or 0

        # Order by relevance, then popularity
        offset = (page - 1) * page_size
        rows = (
            await self.db.execute(
                base.order_by(desc("relevance_score"), desc(Destination.popularity_score))
                .offset(offset)
                .limit(page_size)
            )
        ).all()

        results = [
            ScoredSearchHit(
                id=str(dest.id),
                type="destination",
                title=dest.name,
                subtitle=f"{dest.country}, {dest.continent}",
                description=dest.short_description,
                relevance_score=float(score),
                metadata={
                    "price_from": dest.price_from,
                    "currency": dest.currency,
                    "rating": dest.rating,
                    "safety_score": dest.safety_score,
                    "visa_required": dest.visa_required,
                },
            )
            for dest, score in rows
        ]

        return AdvancedSearchResponse(
            query=q, entity_type="destination", total=total,
            page=page, page_size=page_size, results=results,
        )

    # ------------------------------------------------------------------
    # 2. Multi-entity search with advanced filters
    # ------------------------------------------------------------------

    async def search_with_filters(
        self,
        query: str,
        entity_type: str,
        filters: dict[str, Any],
        *,
        page: int = 1,
        page_size: int = 20,
        user_id: Optional[UUID] = None,
    ) -> AdvancedSearchResponse:
        """Search any entity with advanced filters."""
        if entity_type == "destination":
            dest_filters = DestinationFilters(**{k: v for k, v in filters.items() if v is not None})
            return await self.search_destinations(query, dest_filters, page=page, page_size=page_size)
        elif entity_type == "booking":
            return await self._search_bookings_filtered(query, filters, page=page, page_size=page_size, user_id=user_id)
        elif entity_type == "guide":
            return await self._search_guides_filtered(query, filters, page=page, page_size=page_size)
        else:
            # Default: search destinations
            return await self.search_destinations(query, page=page, page_size=page_size)

    # ------------------------------------------------------------------
    # 3. Trending searches
    # ------------------------------------------------------------------

    async def get_trending_searches(self, *, limit: int = 10, days: int = 7) -> list[TrendingSearch]:
        """Return popular search terms from the last N days."""
        from app.models.search_log import SearchLog

        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        stmt = (
            select(
                func.lower(SearchLog.query).label("q"),
                func.count().label("cnt"),
            )
            .where(SearchLog.created_at >= cutoff)
            .group_by(func.lower(SearchLog.query))
            .order_by(desc("cnt"))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).all()
        return [TrendingSearch(query=row.q, count=row.cnt) for row in rows]

    # ------------------------------------------------------------------
    # 4. Search suggestions / autocomplete
    # ------------------------------------------------------------------

    async def get_search_suggestions(self, prefix: str, *, limit: int = 10) -> list[SearchSuggestion]:
        """Autocomplete from destinations + guides + community posts."""
        if not prefix or len(prefix) < 2:
            return []

        p = prefix.strip()
        suggestions: list[SearchSuggestion] = []

        # Destinations
        from app.models.destination import Destination
        dest_stmt = (
            select(Destination.id, Destination.name, Destination.country)
            .where(Destination.is_active == True)  # noqa: E712
            .where(
                or_(
                    Destination.name.ilike(f"{p}%"),
                    Destination.country.ilike(f"{p}%"),
                    Destination.name.ilike(f"%{p}%"),
                )
            )
            .order_by(desc(Destination.popularity_score))
            .limit(limit)
        )
        for row in (await self.db.execute(dest_stmt)).all():
            suggestions.append(SearchSuggestion(
                id=str(row[0]), text=f"{row[1]}, {row[2]}", type="destination",
            ))

        remaining = limit - len(suggestions)
        if remaining <= 0:
            return suggestions[:limit]

        # Guides
        from app.models.guide import TourismGuide
        guide_stmt = (
            select(TourismGuide.id, TourismGuide.first_name, TourismGuide.last_name)
            .where(
                or_(
                    TourismGuide.first_name.ilike(f"{p}%"),
                    TourismGuide.last_name.ilike(f"{p}%"),
                )
            )
            .order_by(desc(TourismGuide.rating))
            .limit(remaining)
        )
        for row in (await self.db.execute(guide_stmt)).all():
            suggestions.append(SearchSuggestion(
                id=str(row[0]), text=f"{row[1]} {row[2]}", type="guide",
            ))

        remaining = limit - len(suggestions)
        if remaining <= 0:
            return suggestions[:limit]

        # Community posts
        from app.models.community import Post
        post_stmt = (
            select(Post.id, Post.title)
            .where(Post.is_approved == True)  # noqa: E712
            .where(Post.title.ilike(f"%{p}%"))
            .order_by(desc(Post.likes_count))
            .limit(remaining)
        )
        for row in (await self.db.execute(post_stmt)).all():
            suggestions.append(SearchSuggestion(
                id=str(row[0]), text=row[1], type="post",
            ))

        return suggestions[:limit]

    # ------------------------------------------------------------------
    # 5. Track search for analytics
    # ------------------------------------------------------------------

    async def track_search(
        self,
        user_id: Optional[UUID],
        query: str,
        results_count: int,
        entity_type: str = "all",
    ) -> None:
        """Log a search query for analytics / trending calculation."""
        from app.models.search_log import SearchLog

        log = SearchLog(
            user_id=user_id,
            query=query.strip().lower(),
            entity_type=entity_type,
            results_count=results_count,
        )
        self.db.add(log)
        # The session commit is handled by the get_db dependency

    # ------------------------------------------------------------------
    # Private: entity-specific filtered searches
    # ------------------------------------------------------------------

    async def _search_bookings_filtered(
        self,
        query: str,
        filters: dict[str, Any],
        *,
        page: int = 1,
        page_size: int = 20,
        user_id: Optional[UUID] = None,
    ) -> AdvancedSearchResponse:
        from app.models.booking import Booking

        q = query.strip() if query else ""
        base = select(Booking)

        if user_id:
            base = base.where(Booking.user_id == user_id)

        if q:
            base = base.where(
                or_(
                    Booking.booking_reference.ilike(f"%{q}%"),
                    Booking.special_requests.ilike(f"%{q}%"),
                )
            )

        # Apply booking-specific filters
        bf = BookingFilters(**{k: v for k, v in filters.items() if v is not None})
        if bf.status:
            base = base.where(Booking.status == bf.status)
        if bf.date_from:
            base = base.where(Booking.start_date >= bf.date_from)
        if bf.date_to:
            base = base.where(Booking.end_date <= bf.date_to)
        if bf.amount_min is not None:
            base = base.where(Booking.total_amount >= bf.amount_min)
        if bf.amount_max is not None:
            base = base.where(Booking.total_amount <= bf.amount_max)

        count_stmt = select(func.count()).select_from(base.subquery())
        total = (await self.db.execute(count_stmt)).scalar() or 0

        offset = (page - 1) * page_size
        rows = (
            await self.db.execute(
                base.order_by(desc(Booking.created_at)).offset(offset).limit(page_size)
            )
        ).scalars().all()

        results = [
            ScoredSearchHit(
                id=str(b.id),
                type="booking",
                title=f"Booking {b.booking_reference}",
                subtitle=b.status.value if hasattr(b.status, "value") else str(b.status),
                relevance_score=0.0,
                metadata={
                    "total_amount": b.total_amount,
                    "currency": b.currency,
                    "start_date": b.start_date.isoformat() if b.start_date else None,
                    "end_date": b.end_date.isoformat() if b.end_date else None,
                },
            )
            for b in rows
        ]

        return AdvancedSearchResponse(
            query=q, entity_type="booking", total=total,
            page=page, page_size=page_size, results=results,
        )

    async def _search_guides_filtered(
        self,
        query: str,
        filters: dict[str, Any],
        *,
        page: int = 1,
        page_size: int = 20,
    ) -> AdvancedSearchResponse:
        from app.models.guide import TourismGuide

        q = query.strip() if query else ""
        pattern = f"%{q}%"

        # Relevance scoring for guides
        score_expr = (
            case((TourismGuide.first_name.ilike(f"{q}%"), literal(10)), else_=literal(0))
            + case((TourismGuide.last_name.ilike(f"{q}%"), literal(8)), else_=literal(0))
            + case((TourismGuide.specializations.ilike(pattern), literal(5)), else_=literal(0))
            + case((TourismGuide.bio.ilike(pattern), literal(1)), else_=literal(0))
        ).label("relevance_score") if q else literal(0).label("relevance_score")

        base = select(TourismGuide, score_expr)

        if q:
            base = base.where(
                or_(
                    TourismGuide.first_name.ilike(pattern),
                    TourismGuide.last_name.ilike(pattern),
                    TourismGuide.specializations.ilike(pattern),
                    TourismGuide.bio.ilike(pattern),
                )
            )

        # Apply guide-specific filters
        gf = GuideFilters(**{k: v for k, v in filters.items() if v is not None})
        if gf.specialty:
            base = base.where(TourismGuide.specializations.ilike(f"%{gf.specialty}%"))
        if gf.rating_min is not None:
            base = base.where(TourismGuide.rating >= gf.rating_min)
        if gf.price_max is not None:
            base = base.where(TourismGuide.daily_rate <= gf.price_max)
        if gf.language:
            base = base.where(TourismGuide.languages.ilike(f"%{gf.language}%"))

        count_stmt = select(func.count()).select_from(base.subquery())
        total = (await self.db.execute(count_stmt)).scalar() or 0

        offset = (page - 1) * page_size
        rows = (
            await self.db.execute(
                base.order_by(desc("relevance_score"), desc(TourismGuide.rating))
                .offset(offset)
                .limit(page_size)
            )
        ).all()

        results = [
            ScoredSearchHit(
                id=str(g.id),
                type="guide",
                title=g.full_name,
                subtitle=f"{g.city}, {g.country}",
                description=g.specializations,
                relevance_score=float(score),
                metadata={
                    "daily_rate": g.daily_rate,
                    "currency": g.currency,
                    "rating": g.rating,
                    "experience_years": g.experience_years,
                    "languages": g.languages,
                },
            )
            for g, score in rows
        ]

        return AdvancedSearchResponse(
            query=q, entity_type="guide", total=total,
            page=page, page_size=page_size, results=results,
        )
