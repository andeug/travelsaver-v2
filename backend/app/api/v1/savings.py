"""Enterprise savings management endpoints: goals, deposits, withdrawals, auto-save."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.core.database import get_db
from app.models.savings import SavingsGoal, Transaction, TransactionType, Wallet, WalletTransaction, WalletTransactionType
from app.models.user import User
from app.api.deps import get_current_user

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
    goal = SavingsGoal(
        user_id=current_user.id,
        **goal_data.model_dump(),
    )
    db.add(goal)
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
    stmt = select(SavingsGoal).where(SavingsGoal.user_id == current_user.id)

    if completed_only:
        stmt = stmt.where(SavingsGoal.is_completed == True)

    # Count total
    count_result = await db.execute(
        select(func.count(SavingsGoal.id)).where(SavingsGoal.user_id == current_user.id)
    )
    total = count_result.scalar()

    stmt = stmt.order_by(desc(SavingsGoal.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    goals = result.scalars().all()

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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(goal, field, value)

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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    await db.delete(goal)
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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    # Get user's wallet and check balance
    wallet_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    wallet = (await db.execute(wallet_stmt)).scalars().first()

    if not wallet:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wallet not found")

    if wallet.balance < amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient wallet balance. Available: KES {wallet.balance:,.2f}",
        )

    # Debit wallet
    wallet.balance -= amount
    wallet.total_spent += amount
    ref = f"SAV{datetime.now().strftime('%Y%m%d%H%M%S')}"

    wallet_txn = WalletTransaction(
        wallet_id=wallet.id,
        type=WalletTransactionType.SAVINGS_DEPOSIT,
        amount=amount,
        balance_after=wallet.balance,
        currency=wallet.currency,
        description=f"Savings deposit → {goal.name}",
        reference=ref,
    )
    db.add(wallet_txn)

    # Credit savings goal
    transaction = Transaction(
        savings_goal_id=goal_id,
        type=TransactionType.DEPOSIT,
        amount=amount,
        currency=goal.currency,
        description=f"Deposit from wallet",
        reference=ref,
    )
    db.add(transaction)

    goal.current_amount += amount
    if goal.current_amount >= goal.target_amount:
        goal.is_completed = True
        goal.completed_at = datetime.now()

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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    if goal.current_amount < amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient savings balance. Available: KES {goal.current_amount:,.2f}",
        )

    # Get user's wallet
    wallet_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    wallet = (await db.execute(wallet_stmt)).scalars().first()

    if not wallet:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wallet not found")

    # Debit savings goal
    goal.current_amount -= amount
    goal.is_completed = False  # Reset completion status

    ref = f"SWD{datetime.now().strftime('%Y%m%d%H%M%S')}"

    # Create savings transaction
    transaction = Transaction(
        savings_goal_id=goal_id,
        type=TransactionType.WITHDRAWAL,
        amount=amount,
        currency=goal.currency,
        description=f"Withdrawal from {goal.name}",
        reference=ref,
    )
    db.add(transaction)

    # Credit wallet
    wallet.balance += amount
    wallet.total_withdrawn += amount

    wallet_txn = WalletTransaction(
        wallet_id=wallet.id,
        type=WalletTransactionType.SAVINGS_WITHDRAW,
        amount=amount,
        balance_after=wallet.balance,
        currency=wallet.currency,
        description=f"Savings withdrawal ← {goal.name}",
        reference=ref,
    )
    db.add(wallet_txn)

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
    # Verify ownership
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    stmt = (
        select(Transaction)
        .where(Transaction.savings_goal_id == goal_id)
        .order_by(desc(Transaction.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    transactions = result.scalars().all()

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
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    goal.auto_save_enabled = True
    goal.auto_save_amount = auto_save_amount
    goal.auto_save_frequency = auto_save_frequency

    await db.commit()

    return {"message": "Auto-save enabled successfully"}


@router.post("/{goal_id}/auto-save/disable", status_code=status.HTTP_200_OK)
async def disable_auto_save(
    goal_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Disable auto-save for a savings goal."""
    stmt = select(SavingsGoal).where(
        and_(
            SavingsGoal.id == goal_id,
            SavingsGoal.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    goal = result.scalars().first()

    if not goal:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Savings goal not found",
        )

    goal.auto_save_enabled = False

    await db.commit()

    return {"message": "Auto-save disabled successfully"}
