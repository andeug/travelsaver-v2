"""Unified search service.

Provides cross-entity search across destinations, guides, community posts,
bookings, users, and FAQs.  Supports Elasticsearch when available, falling
back to database ``ILIKE`` queries.
"""

import logging
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_, func, desc

from app.core.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class SearchHit(BaseModel):
    """A single search result."""
    id: str
    type: str
    title: str
    subtitle: Optional[str] = None
    description: Optional[str] = None
    score: float = 0.0
    metadata: dict[str, Any] = {}


class SearchResponse(BaseModel):
    """Aggregated search results."""
    query: str
    total: int
    results: dict[str, list[SearchHit]]


class AutocompleteResponse(BaseModel):
    suggestions: list[dict[str, Any]]


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class SearchService:
    """Unified search across all TravelSaver entities.

    Falls back to SQL ``ILIKE`` when Elasticsearch is not enabled.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def global_search(
        self,
        query: str,
        *,
        entity_type: str = "all",
        limit: int = 10,
        user_id: Optional[UUID] = None,
    ) -> SearchResponse:
        """Search across multiple entity types.

        ``entity_type`` can be ``all``, ``destination``, ``guide``, ``post``,
        ``booking``, ``user``, or ``faq``.
        """
        if not query or not query.strip():
            return SearchResponse(query=query, total=0, results={})

        q = query.strip()
        results: dict[str, list[SearchHit]] = {}

        if entity_type in ("all", "destination"):
            results["destinations"] = await self._search_destinations(q, limit)

        if entity_type in ("all", "guide"):
            results["guides"] = await self._search_guides(q, limit)

        if entity_type in ("all", "post"):
            results["posts"] = await self._search_posts(q, limit)

        if entity_type in ("all", "booking") and user_id:
            results["bookings"] = await self._search_bookings(q, user_id, limit)

        if entity_type in ("all", "faq"):
            results["faqs"] = await self._search_faqs(q, limit)

        if entity_type in ("all", "user") and user_id:
            results["users"] = await self._search_users(q, limit)

        total = sum(len(hits) for hits in results.values())

        logger.info("Search query=%r type=%s total=%d", q, entity_type, total)
        return SearchResponse(query=q, total=total, results=results)

    async def autocomplete(
        self,
        query: str,
        *,
        limit: int = 8,
    ) -> AutocompleteResponse:
        """Fast prefix-based autocomplete for the search bar.

        Searches destination names and guide names only.
        """
        if not query or len(query) < 2:
            return AutocompleteResponse(suggestions=[])

        q = query.strip()
        suggestions: list[dict[str, Any]] = []

        # Destinations
        from app.models.destination import Destination

        stmt = (
            select(Destination.id, Destination.name, Destination.country)
            .where(
                or_(
                    Destination.name.ilike(f"{q}%"),
                    Destination.country.ilike(f"{q}%"),
                )
            )
            .where(Destination.is_active == True)  # noqa: E712
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).all()
        for row in rows:
            suggestions.append({
                "id": str(row[0]),
                "text": f"{row[1]}, {row[2]}",
                "type": "destination",
            })

        # Guides
        from app.models.guide import TourismGuide

        stmt = (
            select(TourismGuide.id, TourismGuide.first_name, TourismGuide.last_name)
            .where(
                or_(
                    TourismGuide.first_name.ilike(f"{q}%"),
                    TourismGuide.last_name.ilike(f"{q}%"),
                )
            )
            .limit(limit - len(suggestions))
        )
        rows = (await self.db.execute(stmt)).all()
        for row in rows:
            suggestions.append({
                "id": str(row[0]),
                "text": f"{row[1]} {row[2]}",
                "type": "guide",
            })

        return AutocompleteResponse(suggestions=suggestions[:limit])

    async def search_destinations(
        self,
        *,
        query: Optional[str] = None,
        country: Optional[str] = None,
        continent: Optional[str] = None,
        climate: Optional[str] = None,
        min_price: Optional[float] = None,
        max_price: Optional[float] = None,
        min_rating: Optional[float] = None,
        tags: Optional[list[str]] = None,
        is_featured: Optional[bool] = None,
        sort_by: str = "popularity",
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list, int]:
        """Advanced destination search with filters and sorting."""
        from app.models.destination import Destination

        base = select(Destination).where(Destination.is_active == True)  # noqa: E712

        if query:
            base = base.where(
                or_(
                    Destination.name.ilike(f"%{query}%"),
                    Destination.country.ilike(f"%{query}%"),
                    Destination.description.ilike(f"%{query}%"),
                    Destination.tags.ilike(f"%{query}%"),
                )
            )
        if country:
            base = base.where(Destination.country.ilike(f"%{country}%"))
        if continent:
            base = base.where(Destination.continent.ilike(f"%{continent}%"))
        if climate:
            base = base.where(Destination.climate.ilike(f"%{climate}%"))
        if min_price is not None:
            base = base.where(Destination.price_from >= min_price)
        if max_price is not None:
            base = base.where(Destination.price_from <= max_price)
        if min_rating is not None:
            base = base.where(Destination.rating >= min_rating)
        if tags:
            for tag in tags:
                base = base.where(Destination.tags.ilike(f"%{tag}%"))
        if is_featured is not None:
            base = base.where(Destination.is_featured == is_featured)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        # Sorting
        order_col = {
            "popularity": desc(Destination.popularity_score),
            "price_asc": Destination.price_from,
            "price_desc": desc(Destination.price_from),
            "rating": desc(Destination.rating),
            "newest": desc(Destination.created_at),
            "name": Destination.name,
        }.get(sort_by, desc(Destination.popularity_score))

        rows = (await self.db.execute(
            base.order_by(order_col).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    # ------------------------------------------------------------------
    # Entity-specific search helpers
    # ------------------------------------------------------------------

    async def _search_destinations(self, q: str, limit: int) -> list[SearchHit]:
        from app.models.destination import Destination

        stmt = (
            select(Destination)
            .where(
                or_(
                    Destination.name.ilike(f"%{q}%"),
                    Destination.country.ilike(f"%{q}%"),
                    Destination.description.ilike(f"%{q}%"),
                )
            )
            .where(Destination.is_active == True)  # noqa: E712
            .order_by(desc(Destination.popularity_score))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(d.id),
                type="destination",
                title=d.name,
                subtitle=f"{d.country}, {d.continent}",
                description=d.short_description,
                score=float(d.rating or 0),
                metadata={"price_from": d.price_from, "currency": d.currency},
            )
            for d in rows
        ]

    async def _search_guides(self, q: str, limit: int) -> list[SearchHit]:
        from app.models.guide import TourismGuide

        stmt = (
            select(TourismGuide)
            .where(
                or_(
                    TourismGuide.first_name.ilike(f"%{q}%"),
                    TourismGuide.last_name.ilike(f"%{q}%"),
                    TourismGuide.specializations.ilike(f"%{q}%"),
                    TourismGuide.bio.ilike(f"%{q}%"),
                )
            )
            .order_by(desc(TourismGuide.rating))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(g.id),
                type="guide",
                title=g.full_name,
                subtitle=f"{g.city}, {g.country}",
                description=g.specializations,
                score=float(g.rating or 0),
                metadata={
                    "daily_rate": g.daily_rate,
                    "experience_years": g.experience_years,
                },
            )
            for g in rows
        ]

    async def _search_posts(self, q: str, limit: int) -> list[SearchHit]:
        from app.models.community import Post

        stmt = (
            select(Post)
            .where(
                or_(
                    Post.title.ilike(f"%{q}%"),
                    Post.content.ilike(f"%{q}%"),
                )
            )
            .where(Post.is_approved == True)  # noqa: E712
            .order_by(desc(Post.created_at))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(p.id),
                type="post",
                title=p.title,
                description=p.content[:200] if p.content else None,
                score=float(p.likes_count or 0),
            )
            for p in rows
        ]

    async def _search_bookings(self, q: str, user_id: UUID, limit: int) -> list[SearchHit]:
        from app.models.booking import Booking

        stmt = (
            select(Booking)
            .where(
                Booking.user_id == user_id,
                or_(
                    Booking.booking_reference.ilike(f"%{q}%"),
                    Booking.special_requests.ilike(f"%{q}%"),
                ),
            )
            .order_by(desc(Booking.created_at))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(b.id),
                type="booking",
                title=f"Booking {b.booking_reference}",
                subtitle=b.status.value if hasattr(b.status, "value") else str(b.status),
                metadata={"total_amount": b.total_amount, "currency": b.currency},
            )
            for b in rows
        ]

    async def _search_faqs(self, q: str, limit: int) -> list[SearchHit]:
        from app.models.support import FAQ

        stmt = (
            select(FAQ)
            .where(
                FAQ.is_published == True,  # noqa: E712
                or_(
                    FAQ.question.ilike(f"%{q}%"),
                    FAQ.answer.ilike(f"%{q}%"),
                ),
            )
            .order_by(desc(FAQ.view_count))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(f.id),
                type="faq",
                title=f.question,
                description=f.answer[:200],
                score=float(f.helpful_count or 0),
                metadata={"category": f.category},
            )
            for f in rows
        ]

    async def _search_users(self, q: str, limit: int) -> list[SearchHit]:
        from app.models.user import User

        stmt = (
            select(User)
            .where(
                or_(
                    User.first_name.ilike(f"%{q}%"),
                    User.last_name.ilike(f"%{q}%"),
                    User.email.ilike(f"%{q}%"),
                )
            )
            .where(User.is_active == True)  # noqa: E712
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        return [
            SearchHit(
                id=str(u.id),
                type="user",
                title=u.full_name,
                subtitle=u.email,
                metadata={"role": u.role.value},
            )
            for u in rows
        ]
