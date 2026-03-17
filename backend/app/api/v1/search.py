"""Global search endpoint."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.services.search_service import SearchService

router = APIRouter(prefix="/search", tags=["search"])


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
