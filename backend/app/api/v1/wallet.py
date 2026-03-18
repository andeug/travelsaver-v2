"""Enterprise wallet management endpoints: top-up, payments, transfers, balance."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from sqlalchemy import select

from app.core.database import get_db
from app.models.user import User, UserRole
from app.models.savings import Wallet
from app.api.deps import get_current_user, require_role
from app.services.wallet_service import (
    WalletService,
    WalletError,
    InsufficientBalanceError,
    WalletInactiveError,
    DailyLimitExceededError,
    MonthlyLimitExceededError,
)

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


def _wallet_error_to_http(e: WalletError) -> HTTPException:
    """Convert a WalletError subclass to the appropriate HTTPException."""
    if isinstance(e, InsufficientBalanceError):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    if isinstance(e, WalletInactiveError):
        return HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e))
    if isinstance(e, (DailyLimitExceededError, MonthlyLimitExceededError)):
        return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))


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
    """Get the authenticated user's wallet details.

    Returns the full wallet record including balance, limits, and lifetime totals.
    If the user does not yet have a wallet, one is automatically created with a
    zero balance. Requires authentication.
    """
    service = WalletService(db)
    wallet = await service.get_or_create_wallet(current_user.id)
    await db.commit()
    return wallet


@router.post("/top-up", response_model=WalletResponse, status_code=status.HTTP_201_CREATED)
async def top_up_wallet(
    request: TopUpRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Top up the wallet balance.

    Add funds to the wallet via the specified payment method (e.g., card, M-Pesa).
    The amount must be greater than zero and within the wallet's daily and monthly
    limits. Returns the updated wallet record. Returns 400 if limits are exceeded
    or the wallet is inactive/frozen. Requires authentication.
    """
    service = WalletService(db)
    try:
        wallet, txn = await service.top_up(
            current_user.id,
            amount=request.amount,
            payment_method=request.payment_method,
        )
    except WalletError as e:
        raise _wallet_error_to_http(e)

    await db.commit()
    await db.refresh(wallet)
    return wallet


@router.post("/pay", response_model=WalletTransactionResponse, status_code=status.HTTP_201_CREATED)
async def pay_from_wallet(
    request: PaymentRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Make a payment from the wallet.

    Deduct the specified amount from the wallet balance. An optional description
    and external reference can be attached to the transaction for reconciliation.
    Returns 400 if the balance is insufficient or limits are exceeded, 403 if the
    wallet is frozen. Requires authentication.
    """
    service = WalletService(db)
    try:
        wallet, txn = await service.pay(
            current_user.id,
            amount=request.amount,
            description=request.description,
            reference=request.reference,
        )
    except WalletError as e:
        raise _wallet_error_to_http(e)

    await db.commit()
    await db.refresh(txn)
    return txn


@router.post("/transfer", response_model=WalletTransactionResponse, status_code=status.HTTP_201_CREATED)
async def transfer_funds(
    request: TransferRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Transfer funds to another user's wallet.

    Send money to another TravelSaver user identified by either their user ID or
    email address (at least one must be provided). Both sender and recipient wallets
    must be active and unfrozen. Returns the sender's transaction record on success.
    Returns 400 if the balance is insufficient or limits are exceeded.
    Requires authentication.
    """
    service = WalletService(db)
    try:
        sender_txn, recipient_txn = await service.transfer(
            current_user.id,
            recipient_id=request.recipient_user_id,
            recipient_email=request.recipient_email,
            amount=request.amount,
            description=request.description,
        )
    except WalletError as e:
        raise _wallet_error_to_http(e)

    await db.commit()
    await db.refresh(sender_txn)
    return sender_txn


@router.get("/history", response_model=PaginatedResponse)
async def get_transaction_history(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    transaction_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get paginated wallet transaction history.

    Returns a paginated list of transactions for the authenticated user's wallet.
    Optionally filter by transaction type (top_up, payment, transfer_in, transfer_out,
    refund). Results are ordered by creation date descending. Requires authentication.
    """
    service = WalletService(db)
    try:
        transactions, total = await service.get_transaction_history(
            current_user.id,
            transaction_type=transaction_type,
            skip=skip,
            limit=limit,
        )
    except WalletError as e:
        raise _wallet_error_to_http(e)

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
    """Get a lightweight wallet balance snapshot.

    Returns the current balance, currency, active status, and remaining daily/monthly
    transaction allowances without the full wallet record. Requires authentication.
    """
    service = WalletService(db)
    balance_info = await service.get_balance(current_user.id)
    await db.commit()
    return balance_info


@router.put("/freeze", status_code=status.HTTP_200_OK)
async def freeze_wallet(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Freeze the wallet to prevent all transactions.

    Once frozen, no top-ups, payments, or transfers can be made until the wallet is
    unfrozen. Intended for administrative or fraud-prevention use. Requires authentication.
    """
    service = WalletService(db)
    try:
        wallet = await service.freeze_wallet(current_user.id, admin_id=current_user.id)
    except WalletError as e:
        raise _wallet_error_to_http(e)

    await db.commit()
    return {"message": "Wallet frozen successfully"}


@router.put("/unfreeze", status_code=status.HTTP_200_OK)
async def unfreeze_wallet(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Unfreeze the wallet to re-enable transactions.

    Restores normal wallet functionality after a freeze. Requires authentication.
    """
    service = WalletService(db)
    try:
        wallet = await service.unfreeze_wallet(current_user.id, admin_id=current_user.id)
    except WalletError as e:
        raise _wallet_error_to_http(e)

    await db.commit()
    return {"message": "Wallet unfrozen successfully"}


# ── Admin wallet management endpoints ────────────────────────────────────────

@router.post("/admin/{wallet_id}/freeze", status_code=status.HTTP_200_OK)
async def admin_freeze_wallet(
    wallet_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: freeze a specific wallet by wallet ID."""
    stmt = select(Wallet).where(Wallet.id == wallet_id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()
    if not wallet:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wallet not found")
    service = WalletService(db)
    try:
        await service.freeze_wallet(wallet.user_id, admin_id=current_user.id)
    except WalletError as e:
        raise _wallet_error_to_http(e)
    await db.commit()
    return {"message": "Wallet frozen successfully", "wallet_id": str(wallet_id)}


@router.post("/admin/{wallet_id}/unfreeze", status_code=status.HTTP_200_OK)
async def admin_unfreeze_wallet(
    wallet_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: unfreeze a specific wallet by wallet ID."""
    stmt = select(Wallet).where(Wallet.id == wallet_id)
    result = await db.execute(stmt)
    wallet = result.scalars().first()
    if not wallet:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wallet not found")
    service = WalletService(db)
    try:
        await service.unfreeze_wallet(wallet.user_id, admin_id=current_user.id)
    except WalletError as e:
        raise _wallet_error_to_http(e)
    await db.commit()
    return {"message": "Wallet unfrozen successfully", "wallet_id": str(wallet_id)}


@router.get("/admin/users/{user_id}", status_code=status.HTTP_200_OK)
async def admin_get_user_wallet(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: get wallet details for a specific user."""
    service = WalletService(db)
    wallet = await service.get_or_create_wallet(user_id)
    await db.commit()
    return to_dict(wallet)


@router.get("/admin/users/{user_id}/history", status_code=status.HTTP_200_OK)
async def admin_get_user_wallet_history(
    user_id: UUID,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    transaction_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: get transaction history for a specific user's wallet."""
    service = WalletService(db)
    try:
        transactions, total = await service.get_transaction_history(
            user_id,
            transaction_type=transaction_type,
            skip=skip,
            limit=limit,
        )
    except WalletError as e:
        raise _wallet_error_to_http(e)

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(t) for t in transactions],
    }


class AdminAdjustWalletRequest(BaseModel):
    wallet_id: str
    amount: float
    reason: str


@router.post("/admin/adjust", status_code=status.HTTP_200_OK)
async def admin_adjust_wallet(
    request: AdminAdjustWalletRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: adjust a wallet balance by wallet ID."""
    import uuid as _uuid_mod
    try:
        wid = _uuid_mod.UUID(request.wallet_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid wallet_id")
    stmt = select(Wallet).where(Wallet.id == wid)
    result = await db.execute(stmt)
    wallet = result.scalars().first()
    if not wallet:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Wallet not found")
    wallet.balance += request.amount
    await db.commit()
    return {"message": f"Balance adjusted by {request.amount:,.2f}", "new_balance": wallet.balance, "wallet_id": str(wid)}
