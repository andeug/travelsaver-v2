"""Enterprise wallet management endpoints: top-up, payments, transfers, balance."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.user import User
from app.api.deps import get_current_user

router = APIRouter(prefix="/wallet", tags=["wallet"])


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
class WalletTransactionCreate(BaseModel):
    type: str
    amount: float
    description: Optional[str] = None
    reference: Optional[str] = None


class WalletTransactionResponse(BaseModel):
    id: UUID
    wallet_id: UUID
    type: str
    amount: float
    balance_after: float
    currency: str
    description: Optional[str]
    reference: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class WalletResponse(BaseModel):
    id: UUID
    user_id: UUID
    balance: float
    currency: str
    is_active: bool
    is_frozen: bool
    daily_limit: float
    monthly_limit: float
    total_deposited: float
    total_withdrawn: float
    total_spent: float
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class TopUpRequest(BaseModel):
    amount: float = Field(gt=0)
    payment_method: str = "card"


class PaymentRequest(BaseModel):
    amount: float = Field(gt=0)
    description: Optional[str] = None
    reference: Optional[str] = None


class TransferRequest(BaseModel):
    recipient_user_id: Optional[UUID] = None
    recipient_email: Optional[str] = None
    amount: float = Field(gt=0)
    description: Optional[str] = None


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints
@router.get("", response_model=WalletResponse)
async def get_wallet(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get user's wallet details."""
    stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()

    if not wallet:
        # Create wallet if it doesn't exist
        wallet = Wallet(user_id=current_user.id)
        db.add(wallet)
        await db.commit()
        await db.refresh(wallet)

    return wallet


@router.post("/top-up", response_model=WalletResponse, status_code=status.HTTP_201_CREATED)
async def top_up_wallet(
    request: TopUpRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Top-up wallet balance."""
    stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()

    if not wallet:
        wallet = Wallet(user_id=current_user.id)
        db.add(wallet)
        await db.flush()

    if not wallet.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Wallet is inactive",
        )

    if wallet.is_frozen:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Wallet is frozen",
        )

    # Create transaction
    old_balance = wallet.balance
    wallet.balance += request.amount
    wallet.total_deposited += request.amount

    transaction = WalletTransaction(
        wallet_id=wallet.id,
        type=WalletTransactionType.TOP_UP,
        amount=request.amount,
        balance_after=wallet.balance,
        currency=wallet.currency,
        description=f"Top-up via {request.payment_method}",
        reference=f"TU{datetime.now().strftime('%Y%m%d%H%M%S')}",
    )
    db.add(transaction)
    await db.commit()
    await db.refresh(wallet)

    return wallet


@router.post("/pay", response_model=WalletTransactionResponse, status_code=status.HTTP_201_CREATED)
async def pay_from_wallet(
    request: PaymentRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Make a payment from wallet."""
    stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()

    if not wallet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wallet not found",
        )

    if not wallet.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Wallet is inactive",
        )

    if wallet.is_frozen:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Wallet is frozen",
        )

    if wallet.balance < request.amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient balance",
        )

    wallet.balance -= request.amount
    wallet.total_spent += request.amount

    transaction = WalletTransaction(
        wallet_id=wallet.id,
        type=WalletTransactionType.PAYMENT,
        amount=request.amount,
        balance_after=wallet.balance,
        currency=wallet.currency,
        description=request.description or "Payment",
        reference=request.reference or f"PAY{datetime.now().strftime('%Y%m%d%H%M%S')}",
    )
    db.add(transaction)
    await db.commit()
    await db.refresh(transaction)

    return transaction


@router.post("/transfer", response_model=WalletTransactionResponse, status_code=status.HTTP_201_CREATED)
async def transfer_funds(
    request: TransferRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Transfer funds to another user (by user ID or email)."""
    # Resolve recipient
    recipient_id = request.recipient_user_id
    if not recipient_id and request.recipient_email:
        recipient_stmt = select(User).where(User.email == request.recipient_email)
        recipient_result = await db.execute(recipient_stmt)
        recipient_user = recipient_result.scalars().first()
        if not recipient_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No user found with email {request.recipient_email}",
            )
        recipient_id = recipient_user.id

    if not recipient_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide recipient_user_id or recipient_email",
        )

    if recipient_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot transfer to yourself",
        )

    # Get sender wallet
    sender_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    sender_result = await db.execute(sender_stmt)
    sender_wallet = sender_result.scalars().first()

    if not sender_wallet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sender wallet not found",
        )

    if not sender_wallet.is_active or sender_wallet.is_frozen:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Sender wallet is inactive or frozen",
        )

    if sender_wallet.balance < request.amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Insufficient balance",
        )

    # Get recipient wallet
    recipient_stmt = select(Wallet).where(Wallet.user_id == recipient_id)
    recipient_result = await db.execute(recipient_stmt)
    recipient_wallet = recipient_result.scalars().first()

    if not recipient_wallet:
        # Create wallet for recipient if not exists
        recipient_wallet = Wallet(user_id=recipient_id)
        db.add(recipient_wallet)
        await db.flush()

    # Process transfer
    sender_wallet.balance -= request.amount
    sender_wallet.total_spent += request.amount
    recipient_wallet.balance += request.amount
    recipient_wallet.total_deposited += request.amount

    # Create transaction record for sender
    transaction = WalletTransaction(
        wallet_id=sender_wallet.id,
        type=WalletTransactionType.TRANSFER_OUT,
        amount=request.amount,
        balance_after=sender_wallet.balance,
        currency=sender_wallet.currency,
        description=request.description or "Transfer",
        reference=f"TRF{datetime.now().strftime('%Y%m%d%H%M%S')}",
    )
    db.add(transaction)

    # Create transaction record for recipient
    recipient_transaction = WalletTransaction(
        wallet_id=recipient_wallet.id,
        type=WalletTransactionType.TRANSFER_IN,
        amount=request.amount,
        balance_after=recipient_wallet.balance,
        currency=recipient_wallet.currency,
        description=request.description or "Received transfer",
        reference=transaction.reference,
    )
    db.add(recipient_transaction)
    await db.commit()
    await db.refresh(transaction)

    return transaction


@router.get("/history", response_model=PaginatedResponse)
async def get_transaction_history(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    transaction_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get wallet transaction history."""
    # Get wallet
    stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()

    if not wallet:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Wallet not found",
        )

    # Build query
    trans_stmt = select(WalletTransaction).where(
        WalletTransaction.wallet_id == wallet.id
    )

    if transaction_type:
        trans_stmt = trans_stmt.where(WalletTransaction.type == transaction_type)

    # Count total
    count_result = await db.execute(
        select(func.count(WalletTransaction.id)).where(
            WalletTransaction.wallet_id == wallet.id
        )
    )
    total = count_result.scalar()

    trans_stmt = (
        trans_stmt
        .order_by(desc(WalletTransaction.created_at))
        .offset(skip)
        .limit(limit)
    )
    trans_result = await db.execute(trans_stmt)
    transactions = trans_result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(t) for t in transactions],
    }


@router.get("/balance", response_model=dict)
async def get_wallet_balance(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get current wallet balance."""
    stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()

    if not wallet:
        wallet = Wallet(user_id=current_user.id)
        db.add(wallet)
        await db.commit()
        await db.refresh(wallet)

    return {
        "balance": wallet.balance,
        "currency": wallet.currency,
        "is_active": wallet.is_active,
        "is_frozen": wallet.is_frozen,
    }


@router.put("/freeze", status_code=status.HTTP_200_OK)
async def freeze_wallet(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Freeze wallet (admin action)."""
    # This would typically require admin role
    # Implementation depends on your security model
    return {"message": "Wallet freeze functionality"}


@router.put("/unfreeze", status_code=status.HTTP_200_OK)
async def unfreeze_wallet(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """Unfreeze wallet (admin action)."""
    return {"message": "Wallet unfreeze functionality"}
