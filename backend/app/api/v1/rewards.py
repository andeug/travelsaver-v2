"""Enterprise rewards and loyalty endpoints: tiers, redemption, points."""
import json
import logging
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.core.redis import cache_get, cache_set, cache_delete
from app.models.reward import Tier, Reward, UserReward
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/rewards", tags=["rewards"])


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value'):  # Enum
            val = val.value
        elif isinstance(val, uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d


# Request/Response Schemas
class TierCreate(BaseModel):
    name: str
    level: int
    min_savings: float
    cashback_rate: float
    points_multiplier: float = 1.0
    benefits: Optional[str] = None
    color: str = "#CD7F32"
    icon: Optional[str] = None


class TierUpdate(BaseModel):
    cashback_rate: Optional[float] = None
    points_multiplier: Optional[float] = None
    benefits: Optional[str] = None
    is_active: Optional[bool] = None


class RewardCreate(BaseModel):
    name: str
    description: Optional[str] = None
    points_cost: int
    reward_type: str
    value: float = 0.0
    min_tier: str = "bronze"
    quantity_available: int = -1
    expires_at: Optional[datetime] = None


class RewardUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    points_cost: Optional[int] = None
    value: Optional[float] = None
    quantity_available: Optional[int] = None
    is_active: Optional[bool] = None


class UserRewardCreate(BaseModel):
    reward_id: UUID


class TierResponse(BaseModel):
    id: UUID
    name: str
    level: int
    min_savings: float
    cashback_rate: float
    points_multiplier: float
    benefits: Optional[str]
    color: str
    icon: Optional[str]
    is_active: bool

    class Config:
        from_attributes = True


class RewardResponse(BaseModel):
    id: UUID
    name: str
    description: Optional[str]
    points_cost: int
    reward_type: str
    value: float
    min_tier: str
    quantity_available: int
    is_active: bool
    expires_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


class UserRewardResponse(BaseModel):
    id: UUID
    user_id: UUID
    reward_id: UUID
    redeemed_at: datetime
    is_used: bool
    used_at: Optional[datetime]
    code: Optional[str]

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Tiers
@router.post("/tiers", status_code=status.HTTP_201_CREATED)
async def create_tier(
    tier_data: TierCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create reward tier."""
    # Check if tier name exists
    stmt = select(Tier).where(Tier.name == tier_data.name)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Tier with this name already exists",
        )

    tier = Tier(**tier_data.model_dump())
    db.add(tier)
    await db.commit()
    await db.refresh(tier)

    # Invalidate tiers cache
    try:
        await cache_delete("rewards:tiers:all")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return to_dict(tier)


@router.get("/tiers")
async def list_tiers(
    db: AsyncSession = Depends(get_db),
):
    """List all reward tiers."""
    cache_key = "rewards:tiers:all"

    # Check cache (30 min TTL for tiers — rarely change)
    try:
        cached = await cache_get(cache_key)
        if cached:
            return json.loads(cached)
    except Exception:
        logger.debug("Redis unavailable, falling back to DB")

    stmt = select(Tier).order_by(Tier.level)
    result = await db.execute(stmt)
    tiers = result.scalars().all()

    response = [to_dict(t) for t in tiers]

    # Store in cache (30 min)
    try:
        await cache_set(cache_key, json.dumps(response), ttl=1800)
    except Exception:
        logger.debug("Redis unavailable, skipping cache write")

    return response


@router.get("/tiers/{tier_id}")
async def get_tier(
    tier_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get tier details."""
    stmt = select(Tier).where(Tier.id == tier_id)
    result = await db.execute(stmt)
    tier = result.scalars().first()

    if not tier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tier not found",
        )

    return to_dict(tier)


@router.put("/tiers/{tier_id}")
async def update_tier(
    tier_id: UUID,
    update: TierUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update tier."""
    stmt = select(Tier).where(Tier.id == tier_id)
    result = await db.execute(stmt)
    tier = result.scalars().first()

    if not tier:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tier not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(tier, field, value)

    await db.commit()
    await db.refresh(tier)

    # Invalidate tiers cache
    try:
        await cache_delete("rewards:tiers:all")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return to_dict(tier)


# Endpoints - Rewards
@router.post("", status_code=status.HTTP_201_CREATED)
async def create_reward(
    reward_data: RewardCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create reward."""
    reward = Reward(**reward_data.model_dump())
    db.add(reward)
    await db.commit()
    await db.refresh(reward)

    return to_dict(reward)


@router.get("")
async def list_rewards(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    reward_type: Optional[str] = None,
    min_tier: Optional[str] = None,
    available_only: bool = False,
    db: AsyncSession = Depends(get_db),
):
    """List available rewards."""
    stmt = select(Reward).where(Reward.is_active == True)

    if reward_type:
        stmt = stmt.where(Reward.reward_type == reward_type)

    if min_tier:
        stmt = stmt.where(Reward.min_tier == min_tier)

    if available_only:
        stmt = stmt.where(Reward.quantity_available != 0)

    # Count total (apply same filters via subquery)
    count_result = await db.execute(select(func.count()).select_from(stmt.subquery()))
    total = count_result.scalar()

    stmt = stmt.order_by(Reward.points_cost).offset(skip).limit(limit)
    result = await db.execute(stmt)
    rewards = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(r) for r in rewards],
    }


# Endpoints - User Rewards (Redemption)
@router.get("/my-rewards")
async def get_my_rewards(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    used_only: Optional[bool] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get current user's redeemed rewards."""
    stmt = select(UserReward).where(UserReward.user_id == current_user.id)

    if used_only is not None:
        stmt = stmt.where(UserReward.is_used == used_only)

    # Count total (apply same filters via subquery)
    count_result = await db.execute(select(func.count()).select_from(stmt.subquery()))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(UserReward.redeemed_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    user_rewards = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(ur) for ur in user_rewards],
    }


@router.get("/balance", response_model=dict)
async def get_points_balance(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get user's points balance."""
    if not current_user.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found",
        )

    return {
        "points_balance": current_user.profile.points_balance,
        "tier": current_user.profile.tier,
        "total_savings": current_user.profile.total_savings,
    }


@router.get("/{reward_id}")
async def get_reward(
    reward_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get reward details."""
    stmt = select(Reward).where(Reward.id == reward_id)
    result = await db.execute(stmt)
    reward = result.scalars().first()

    if not reward:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reward not found",
        )

    return to_dict(reward)


@router.put("/{reward_id}")
async def update_reward(
    reward_id: UUID,
    update: RewardUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update reward."""
    stmt = select(Reward).where(Reward.id == reward_id)
    result = await db.execute(stmt)
    reward = result.scalars().first()

    if not reward:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reward not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(reward, field, value)

    await db.commit()
    await db.refresh(reward)

    return to_dict(reward)


@router.delete("/{reward_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_reward(
    reward_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Delete reward."""
    stmt = select(Reward).where(Reward.id == reward_id)
    result = await db.execute(stmt)
    reward = result.scalars().first()

    if not reward:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reward not found",
        )

    await db.delete(reward)
    await db.commit()

    return None


@router.post("/redeem/{reward_id}", status_code=status.HTTP_201_CREATED)
async def redeem_reward(
    reward_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Redeem a reward using points."""
    # Get reward
    reward_stmt = select(Reward).where(Reward.id == reward_id)
    reward_result = await db.execute(reward_stmt)
    reward = reward_result.scalars().first()

    if not reward:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reward not found",
        )

    if not reward.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This reward is no longer available",
        )

    # Check user tier
    user_profile = current_user.profile
    if not user_profile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User profile not found",
        )

    if user_profile.points_balance < reward.points_cost:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient points to redeem this reward",
        )

    if reward.quantity_available == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This reward is out of stock",
        )

    # Deduct points
    user_profile.points_balance -= reward.points_cost

    # Generate redemption code
    code = f"RWD{datetime.now().strftime('%Y%m%d%H%M%S')}{current_user.id.hex[:6].upper()}"

    # Create user reward
    user_reward = UserReward(
        user_id=current_user.id,
        reward_id=reward_id,
        code=code,
    )
    db.add(user_reward)

    # Update reward quantity
    if reward.quantity_available > 0:
        reward.quantity_available -= 1

    await db.commit()
    await db.refresh(user_reward)

    return to_dict(user_reward)


@router.post("/{user_reward_id}/use", status_code=status.HTTP_200_OK)
async def use_reward(
    user_reward_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark reward as used."""
    stmt = select(UserReward).where(
        UserReward.id == user_reward_id,
        UserReward.user_id == current_user.id,
    )
    result = await db.execute(stmt)
    user_reward = result.scalars().first()

    if not user_reward:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User reward not found",
        )

    if user_reward.is_used:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reward has already been used",
        )

    user_reward.is_used = True
    user_reward.used_at = datetime.now()
    await db.commit()

    return {"message": "Reward marked as used"}
