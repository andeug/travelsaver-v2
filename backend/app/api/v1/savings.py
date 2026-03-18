"""Enterprise savings management endpoints: goals, deposits, withdrawals, auto-save."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.services.savings_service import (
    SavingsService,
    SavingsError,
    CreateGoalRequest,
    UpdateGoalRequest,
)

router = APIRouter(prefix="/savings", tags=["savings"])


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        elif isinstance(val, _uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d


# Request/Response Schemas
class TransactionCreate(BaseModel):
    type: str
    amount: float
    description: Optional[str] = None
    reference: Optional[str] = None


class SavingsGoalCreate(BaseModel):
    name: str
    description: Optional[str] = None
    target_amount: float
    destination_id: Optional[UUID] = None
    target_date: Optional[datetime] = None
    auto_save_enabled: bool = False
    auto_save_amount: Optional[float] = None
    auto_save_frequency: Optional[str] = None


class SavingsGoalUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    target_amount: Optional[float] = None
    target_date: Optional[datetime] = None
    auto_save_enabled: Optional[bool] = None
    auto_save_amount: Optional[float] = None
    auto_save_frequency: Optional[str] = None


class TransactionResponse(BaseModel):
    id: UUID
    savings_goal_id: UUID
    type: str
    amount: float
    currency: str
    description: Optional[str]
    reference: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class SavingsGoalResponse(BaseModel):
    id: UUID
    user_id: UUID
    name: str
    description: Optional[str]
    target_amount: float
    current_amount: float
    currency: str
    destination_id: Optional[UUID]
    target_date: Optional[datetime]
    auto_save_enabled: bool
    auto_save_amount: Optional[float]
    auto_save_frequency: Optional[str]
    interest_earned: float
    is_completed: bool
    progress_percentage: float
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints
@router.post("", response_model=SavingsGoalResponse, status_code=status.HTTP_201_CREATED)
async def create_savings_goal(
    goal_data: SavingsGoalCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new savings goal."""
    service = SavingsService(db)
    request = CreateGoalRequest(**goal_data.model_dump())
    goal = await service.create_goal(current_user.id, request)
    await db.commit()
    await db.refresh(goal)
    return goal


@router.get("", response_model=PaginatedResponse)
async def list_savings_goals(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    completed_only: bool = False,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List user's savings goals."""
    service = SavingsService(db)
    goals, total = await service.list_goals(
        current_user.id,
        completed_only=completed_only,
        skip=skip,
        limit=limit,
    )
    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(g) for g in goals],
    }


@router.get("/{goal_id}", response_model=SavingsGoalResponse)
async def get_savings_goal(
    goal_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get savings goal details."""
    service = SavingsService(db)
    try:
        goal = await service.get_goal(current_user.id, goal_id)
    except SavingsError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )
    return goal


@router.put("/{goal_id}", response_model=SavingsGoalResponse)
async def update_savings_goal(
    goal_id: UUID,
    update: SavingsGoalUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update savings goal."""
    service = SavingsService(db)
    request = UpdateGoalRequest(**update.model_dump(exclude_unset=True))
    try:
        goal = await service.update_goal(current_user.id, goal_id, request)
    except SavingsError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )
    await db.commit()
    await db.refresh(goal)
    return goal


@router.delete("/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_savings_goal(
    goal_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete savings goal."""
    service = SavingsService(db)
    try:
        await service.delete_goal(current_user.id, goal_id)
    except SavingsError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )
    await db.commit()
    return None


@router.post("/{goal_id}/deposit", status_code=status.HTTP_201_CREATED)
async def deposit_to_goal(
    goal_id: UUID,
    amount: float = Query(..., gt=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Deposit funds from wallet to savings goal."""
    service = SavingsService(db)
    try:
        transaction = await service.deposit(current_user.id, goal_id, amount)
    except SavingsError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()
    await db.refresh(transaction)
    return to_dict(transaction)


@router.post("/{goal_id}/withdrawal", status_code=status.HTTP_201_CREATED)
async def withdraw_from_goal(
    goal_id: UUID,
    amount: float = Query(..., gt=0),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Withdraw funds from savings goal."""
    service = SavingsService(db)
    try:
        transaction = await service.withdraw(current_user.id, goal_id, amount)
    except SavingsError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()
    await db.refresh(transaction)
    return to_dict(transaction)


@router.get("/{goal_id}/transactions", response_model=list[TransactionResponse])
async def get_goal_transactions(
    goal_id: UUID,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get transactions for a savings goal."""
    service = SavingsService(db)
    try:
        transactions = await service.get_goal_transactions(
            current_user.id, goal_id, limit=limit,
        )
    except SavingsError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )
    return transactions


@router.post("/{goal_id}/auto-save/enable", status_code=status.HTTP_200_OK)
async def enable_auto_save(
    goal_id: UUID,
    auto_save_amount: float = Query(..., gt=0),
    auto_save_frequency: str = "monthly",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Enable auto-save for a savings goal."""
    service = SavingsService(db)
    try:
        await service.enable_auto_save(
            current_user.id, goal_id,
            auto_save_amount=auto_save_amount,
            frequency=auto_save_frequency,
        )
    except SavingsError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()
    return {"message": "Auto-save enabled successfully"}


@router.post("/{goal_id}/auto-save/disable", status_code=status.HTTP_200_OK)
async def disable_auto_save(
    goal_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Disable auto-save for a savings goal."""
    service = SavingsService(db)
    try:
        await service.disable_auto_save(current_user.id, goal_id)
    except SavingsError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    await db.commit()
    return {"message": "Auto-save disabled successfully"}


# ── Admin savings endpoints ────────────────────────────────────────────────

@router.get("/admin/users/{user_id}")
async def admin_list_user_savings(
    user_id: UUID,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    completed_only: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: list savings goals for a specific user."""
    service = SavingsService(db)
    goals, total = await service.list_goals(
        user_id,
        completed_only=completed_only,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(g) for g in goals]}
