"""Global search endpoint."""
import uuid
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_

from app.core.database import get_db
from app.models.destination import Destination
from app.models.guide import TourismGuide
from app.models.community import Post

router = APIRouter(prefix="/search", tags=["search"])


@router.get("")
async def global_search(
    q: str = Query(..., min_length=1),
    type: str = Query("all", pattern="^(all|destination|guide|post)$"),
    limit: int = 10,
    db: AsyncSession = Depends(get_db),
):
    results = {"destinations": [], "guides": [], "posts": []}

    if type in ("all", "destination"):
        stmt = select(Destination).where(
            or_(Destination.name.ilike(f"%{q}%"), Destination.country.ilike(f"%{q}%"), Destination.description.ilike(f"%{q}%"))
        ).limit(limit)
        dest_result = await db.execute(stmt)
        results["destinations"] = [{"id": str(d.id), "name": d.name, "country": d.country, "type": "destination"} for d in dest_result.scalars().all()]

    if type in ("all", "guide"):
        stmt = select(TourismGuide).where(
            or_(TourismGuide.first_name.ilike(f"%{q}%"), TourismGuide.last_name.ilike(f"%{q}%"), TourismGuide.specializations.ilike(f"%{q}%"), TourismGuide.bio.ilike(f"%{q}%"))
        ).limit(limit)
        guide_result = await db.execute(stmt)
        results["guides"] = [{"id": str(g.id), "name": f"{g.first_name} {g.last_name}", "specialization": g.specializations, "type": "guide"} for g in guide_result.scalars().all()]

    if type in ("all", "post"):
        stmt = select(Post).where(
            or_(Post.title.ilike(f"%{q}%"), Post.content.ilike(f"%{q}%"))
        ).limit(limit)
        post_result = await db.execute(stmt)
        results["posts"] = [{"id": str(p.id), "title": p.title, "type": "post"} for p in post_result.scalars().all()]

    total = len(results["destinations"]) + len(results["guides"]) + len(results["posts"])
    return {"query": q, "total": total, "results": results}
