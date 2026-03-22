"""Travel insurance endpoints."""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import InsurancePolicy
from app.models.destination import Destination

router = APIRouter(prefix="/insurance", tags=["insurance"])


class InsuranceQuoteRequest(BaseModel):
    destination_id: str
    duration_days: int
    travelers: int = 1
    tier: str = "standard"


class InsurancePurchaseRequest(BaseModel):
    booking_id: str
    destination_id: str
    duration_days: int
    travelers: int = 1
    tier: str = "standard"


@router.post("/quote")
async def get_quote(data: InsuranceQuoteRequest, db: AsyncSession = Depends(get_db)):
    stmt = select(Destination).where(Destination.id == uuid.UUID(data.destination_id))
    result = await db.execute(stmt)
    dest = result.scalars().first()
    safety = dest.safety_score if dest else 8.0
    risk_factor = (10 - safety) * 0.1 + 0.5
    rates = {"basic": 500, "standard": 800, "premium": 1200}
    base_rate = rates.get(data.tier, 800)
    premium = round(base_rate * risk_factor * data.duration_days * data.travelers)
    return {"tier": data.tier, "premium": premium, "currency": "KES", "duration_days": data.duration_days, "travelers": data.travelers, "risk_factor": round(risk_factor, 2), "coverage": {"basic": "Medical only", "standard": "Medical + Cancellation", "premium": "All-inclusive"}.get(data.tier, "Standard")}


@router.post("/purchase")
async def purchase_insurance(data: InsurancePurchaseRequest, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(Destination).where(Destination.id == uuid.UUID(data.destination_id))
    result = await db.execute(stmt)
    dest = result.scalars().first()
    safety = dest.safety_score if dest else 8.0
    risk_factor = (10 - safety) * 0.1 + 0.5
    rates = {"basic": 500, "standard": 800, "premium": 1200}
    base_rate = rates.get(data.tier, 800)
    premium = round(base_rate * risk_factor * data.duration_days * data.travelers)
    from datetime import datetime, timezone, timedelta
    policy = InsurancePolicy(
        booking_id=uuid.UUID(data.booking_id), user_id=current_user.id,
        tier=data.tier, premium=premium,
        coverage_start=datetime.now(timezone.utc),
        coverage_end=datetime.now(timezone.utc) + timedelta(days=data.duration_days),
    )
    db.add(policy)
    await db.flush()
    await db.commit()
    return {"policy_id": str(policy.id), "premium": premium, "tier": data.tier, "status": "active"}


@router.get("/policies")
async def list_policies(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    # Admin/staff see all policies; regular users see only their own
    if current_user.is_staff:
        stmt = select(InsurancePolicy).order_by(InsurancePolicy.created_at.desc()).limit(100)
    else:
        stmt = select(InsurancePolicy).where(InsurancePolicy.user_id == current_user.id)
    result = await db.execute(stmt)
    policies = result.scalars().all()
    return {"items": [{"id": str(p.id), "user_id": str(p.user_id), "booking_id": str(p.booking_id), "tier": p.tier, "premium": p.premium, "status": p.status, "claim_count": p.claim_count, "coverage_start": p.coverage_start.isoformat() if p.coverage_start else None, "coverage_end": p.coverage_end.isoformat() if p.coverage_end else None, "created_at": p.created_at.isoformat() if p.created_at else None} for p in policies]}
