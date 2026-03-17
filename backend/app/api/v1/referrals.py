"""Referral system API endpoints."""
import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, get_db
from app.models.user import User
from app.services.referral_service import ReferralService

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/referrals", tags=["Referrals"])


@router.get("/code")
async def get_referral_code(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get the current user's referral code, generating one if needed."""
    service = ReferralService(db)
    code = await service.generate_referral_code(current_user.id)
    await db.commit()
    return {"referral_code": code}


@router.post("/apply")
async def apply_referral(
    data: dict,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Apply a referral code to the current user's account."""
    code = data.get("code", "").strip()
    if not code:
        raise HTTPException(status_code=400, detail="Referral code is required")

    service = ReferralService(db)
    try:
        result = await service.apply_referral(current_user.id, code)
        await db.commit()
        return {"success": True, "message": "Referral applied successfully", "data": result}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/stats")
async def get_referral_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get referral statistics for the current user."""
    service = ReferralService(db)
    stats = await service.get_referral_stats(current_user.id)
    return {"data": stats}


@router.get("/leaderboard")
async def get_referral_leaderboard(
    limit: int = 10,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get top referrers leaderboard."""
    service = ReferralService(db)
    leaderboard = await service.get_referral_leaderboard(limit)
    return {"data": leaderboard}
