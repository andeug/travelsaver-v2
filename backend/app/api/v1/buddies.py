"""Travel buddy matching endpoints."""
import uuid
import json
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import TravelBuddyRequest, BuddyMatch

router = APIRouter(prefix="/buddies", tags=["buddies"])


class BuddyRequestCreate(BaseModel):
    destination_id: Optional[str] = None
    date_start: Optional[str] = None
    date_end: Optional[str] = None
    budget_min: float = 0
    budget_max: float = 0
    interests: Optional[str] = None
    max_group: int = 4
    description: Optional[str] = None


@router.post("")
async def create_buddy_request(data: BuddyRequestCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    req = TravelBuddyRequest(
        user_id=current_user.id,
        destination_id=uuid.UUID(data.destination_id) if data.destination_id else None,
        budget_min=data.budget_min, budget_max=data.budget_max,
        interests=data.interests, max_group=data.max_group, description=data.description,
    )
    db.add(req)
    await db.flush()
    await db.commit()
    return {"id": str(req.id), "status": "active", "message": "Buddy request created"}


@router.get("")
async def list_buddy_requests(page: int = 1, limit: int = 20, db: AsyncSession = Depends(get_db)):
    stmt = select(TravelBuddyRequest).where(TravelBuddyRequest.status == "active").order_by(desc(TravelBuddyRequest.created_at)).offset((page-1)*limit).limit(limit)
    result = await db.execute(stmt)
    reqs = result.scalars().all()
    return {"items": [{"id": str(r.id), "user_id": str(r.user_id), "destination_id": str(r.destination_id) if r.destination_id else None, "budget_min": r.budget_min, "budget_max": r.budget_max, "interests": r.interests, "max_group": r.max_group, "description": r.description, "status": r.status} for r in reqs]}


@router.get("/my-requests")
async def my_requests(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(TravelBuddyRequest).where(TravelBuddyRequest.user_id == current_user.id).order_by(desc(TravelBuddyRequest.created_at))
    result = await db.execute(stmt)
    reqs = result.scalars().all()
    return {"items": [{"id": str(r.id), "destination_id": str(r.destination_id) if r.destination_id else None, "budget_min": r.budget_min, "budget_max": r.budget_max, "status": r.status} for r in reqs]}


@router.get("/matches")
async def get_matches(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(BuddyMatch).join(TravelBuddyRequest).where(TravelBuddyRequest.user_id == current_user.id).order_by(desc(BuddyMatch.match_score))
    result = await db.execute(stmt)
    matches = result.scalars().all()
    return {"items": [{"id": str(m.id), "request_id": str(m.request_id), "matched_user_id": str(m.matched_user_id), "match_score": m.match_score, "status": m.status} for m in matches]}


@router.post("/matches/{match_id}/accept")
async def accept_match(match_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(BuddyMatch).where(BuddyMatch.id == uuid.UUID(match_id))
    result = await db.execute(stmt)
    match = result.scalars().first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    # Fetch the originating request to determine the requesting user
    req_stmt = select(TravelBuddyRequest).where(TravelBuddyRequest.id == match.request_id)
    req_result = await db.execute(req_stmt)
    buddy_request = req_result.scalars().first()
    requester_id = buddy_request.user_id if buddy_request else None
    if current_user.id != requester_id and current_user.id != match.matched_user_id:
        raise HTTPException(status_code=403, detail="Forbidden")
    match.status = "accepted"
    await db.commit()
    return {"message": "Match accepted"}


@router.post("/matches/{match_id}/decline")
async def decline_match(match_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(BuddyMatch).where(BuddyMatch.id == uuid.UUID(match_id))
    result = await db.execute(stmt)
    match = result.scalars().first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    # Fetch the originating request to determine the requesting user
    req_stmt = select(TravelBuddyRequest).where(TravelBuddyRequest.id == match.request_id)
    req_result = await db.execute(req_stmt)
    buddy_request = req_result.scalars().first()
    requester_id = buddy_request.user_id if buddy_request else None
    if current_user.id != requester_id and current_user.id != match.matched_user_id:
        raise HTTPException(status_code=403, detail="Forbidden")
    match.status = "declined"
    await db.commit()
    return {"message": "Match declined"}


@router.delete("/{request_id}")
async def delete_buddy_request(request_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(TravelBuddyRequest).where(TravelBuddyRequest.id == uuid.UUID(request_id), TravelBuddyRequest.user_id == current_user.id)
    result = await db.execute(stmt)
    req = result.scalars().first()
    if not req:
        raise HTTPException(status_code=404, detail="Request not found")
    req.status = "cancelled"
    await db.commit()
    return {"message": "Buddy request cancelled"}
