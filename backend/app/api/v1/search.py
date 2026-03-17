"""Global and advanced search endpoints."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.services.search_service import SearchService
from app.services.advanced_search import AdvancedSearchService

router = APIRouter(prefix="/search", tags=["search"])


# ---------------------------------------------------------------------------
# Existing endpoints (backward-compatible)
# ---------------------------------------------------------------------------

@router.get("")
async def global_search(
    q: str = Query(..., min_length=1),
    type: str = Query("all", pattern="^(all|destination|guide|post|booking|faq|user)$"),
    limit: int = 10,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Unified search across all entity types."""
    service = SearchService(db)
    result = await service.global_search(
        q,
        entity_type=type,
        limit=limit,
        user_id=current_user.id if current_user else None,
    )

    # Convert SearchResponse to the original dict format for backward compatibility
    results_dict = {}
    for key, hits in result.results.items():
        results_dict[key] = [hit.model_dump() for hit in hits]

    # Ensure backward-compatible keys exist even if empty
    for key in ("destinations", "guides", "posts"):
        if key not in results_dict:
            results_dict[key] = []

    return {"query": result.query, "total": result.total, "results": results_dict}


@router.get("/autocomplete")
async def autocomplete(
    q: str = Query(..., min_length=2),
    limit: int = Query(8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
):
    """Fast prefix-based autocomplete for the search bar."""
    service = SearchService(db)
    result = await service.autocomplete(q, limit=limit)
    return result.model_dump()


# ---------------------------------------------------------------------------
# Advanced search endpoints
# ---------------------------------------------------------------------------

@router.get("/advanced")
async def advanced_search(
    q: str = Query("", min_length=0),
    entity_type: str = Query("destination", pattern="^(destination|booking|guide)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    # Destination filters
    price_min: Optional[float] = Query(None, ge=0),
    price_max: Optional[float] = Query(None, ge=0),
    continent: Optional[str] = None,
    rating_min: Optional[float] = Query(None, ge=0, le=5),
    visa_required: Optional[bool] = None,
    safety_min: Optional[float] = Query(None, ge=0, le=10),
    activities: Optional[str] = Query(None, description="Comma-separated activity list"),
    # Booking filters
    status: Optional[str] = None,
    date_from: Optional[str] = Query(None, description="ISO date YYYY-MM-DD"),
    date_to: Optional[str] = Query(None, description="ISO date YYYY-MM-DD"),
    amount_min: Optional[float] = None,
    amount_max: Optional[float] = None,
    # Guide filters
    specialty: Optional[str] = None,
    price_max_guide: Optional[float] = Query(None, alias="guide_price_max"),
    language: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Advanced search with full-text scoring and entity-specific filters.

    Supports searching destinations, bookings, and guides with rich filters.
    Results are ranked by relevance score.
    """
    from datetime import datetime as dt

    # Build filter dict based on entity_type
    filters: dict = {}

    if entity_type == "destination":
        filters = {
            "price_min": price_min,
            "price_max": price_max,
            "continent": continent,
            "rating_min": rating_min,
            "visa_required": visa_required,
            "safety_min": safety_min,
            "activities": activities.split(",") if activities else None,
        }
    elif entity_type == "booking":
        filters = {
            "status": status,
            "date_from": dt.fromisoformat(date_from) if date_from else None,
            "date_to": dt.fromisoformat(date_to) if date_to else None,
            "amount_min": amount_min,
            "amount_max": amount_max,
        }
    elif entity_type == "guide":
        filters = {
            "specialty": specialty,
            "rating_min": rating_min,
            "price_max": price_max_guide or price_max,
            "language": language,
        }

    service = AdvancedSearchService(db)
    result = await service.search_with_filters(
        q,
        entity_type,
        filters,
        page=page,
        page_size=page_size,
        user_id=current_user.id if current_user else None,
    )

    return result.model_dump()


@router.get("/trending")
async def trending_searches(
    limit: int = Query(10, ge=1, le=50),
    days: int = Query(7, ge=1, le=90),
    db: AsyncSession = Depends(get_db),
):
    """Return the most popular search queries from the last N days."""
    service = AdvancedSearchService(db)
    trends = await service.get_trending_searches(limit=limit, days=days)
    return {"trending": [t.model_dump() for t in trends]}


@router.get("/suggestions")
async def search_suggestions(
    q: str = Query(..., min_length=2),
    limit: int = Query(10, ge=1, le=30),
    db: AsyncSession = Depends(get_db),
):
    """Autocomplete suggestions from destinations, guides, and posts."""
    service = AdvancedSearchService(db)
    suggestions = await service.get_search_suggestions(q, limit=limit)
    return {"suggestions": [s.model_dump() for s in suggestions]}


class TrackSearchRequest(BaseModel):
    query: str
    entity_type: str = "all"
    results_count: int = 0


@router.post("/track")
async def track_search(
    body: TrackSearchRequest,
    db: AsyncSession = Depends(get_db),
    current_user: Optional[User] = Depends(get_current_user),
):
    """Log a search for analytics and trending calculations.

    Called from the frontend after a search is performed.
    """
    service = AdvancedSearchService(db)
    await service.track_search(
        user_id=current_user.id if current_user else None,
        query=body.query,
        results_count=body.results_count,
        entity_type=body.entity_type,
    )
    return {"status": "tracked"}
