"""Wishlist/favorites endpoints."""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import Wishlist
from app.models.destination import Destination

router = APIRouter(prefix="/wishlist", tags=["wishlist"])


@router.get("")
async def get_wishlist(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(Wishlist, Destination.name, Destination.country).join(Destination, Wishlist.destination_id == Destination.id).where(Wishlist.user_id == current_user.id)
    result = await db.execute(stmt)
    items = result.all()
    return {"items": [{"id": str(w[0].id), "destination_id": str(w[0].destination_id), "destination_name": w[1], "country": w[2], "added_at": w[0].created_at.isoformat() if w[0].created_at else None} for w in items]}


@router.post("/{destination_id}")
async def add_to_wishlist(destination_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    dest_id = uuid.UUID(destination_id)
    existing = await db.execute(select(Wishlist).where(Wishlist.user_id == current_user.id, Wishlist.destination_id == dest_id))
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Already in wishlist")
    item = Wishlist(user_id=current_user.id, destination_id=dest_id)
    db.add(item)
    await db.commit()
    return {"message": "Added to wishlist"}


@router.delete("/{destination_id}")
async def remove_from_wishlist(destination_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    dest_id = uuid.UUID(destination_id)
    stmt = select(Wishlist).where(Wishlist.user_id == current_user.id, Wishlist.destination_id == dest_id)
    result = await db.execute(stmt)
    item = result.scalars().first()
    if not item:
        raise HTTPException(status_code=404, detail="Not in wishlist")
    await db.delete(item)
    await db.commit()
    return {"message": "Removed from wishlist"}


@router.get("/count/{destination_id}")
async def wishlist_count(destination_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(func.count()).select_from(Wishlist).where(Wishlist.destination_id == uuid.UUID(destination_id))
    result = await db.execute(stmt)
    count = result.scalar() or 0
    return {"destination_id": destination_id, "wishlist_count": count}
