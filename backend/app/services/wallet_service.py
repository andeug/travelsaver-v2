"""Wallet operations service.

Handles wallet creation, top-ups, payments, peer-to-peer transfers,
balance checks, and transaction history with proper limit enforcement.
"""

import logging
import uuid as _uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.user import User, ActivityLog

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class WalletInfo(BaseModel):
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


class TransactionInfo(BaseModel):
    id: UUID
    wallet_id: UUID
    type: str
    amount: float
    balance_after: float
    currency: str
    description: Optional[str]
    reference: Optional[str]
    created_at: datetime


# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------

class WalletError(Exception):
    """Base wallet error."""


class InsufficientBalanceError(WalletError):
    """Raised when wallet balance is too low for an operation."""


class WalletInactiveError(WalletError):
    """Raised when the wallet is inactive or frozen."""


class DailyLimitExceededError(WalletError):
    """Raised when the daily spending limit would be exceeded."""


class MonthlyLimitExceededError(WalletError):
    """Raised when the monthly spending limit would be exceeded."""


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class WalletService:
    """Manages wallet lifecycle and monetary operations.

    All mutating methods flush but do **not** commit; the caller (typically
    the FastAPI ``get_db`` dependency) is responsible for commit/rollback.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Wallet CRUD
    # ------------------------------------------------------------------

    async def get_or_create_wallet(self, user_id: UUID) -> Wallet:
        """Fetch the user's wallet, creating one if it does not exist."""
        stmt = select(Wallet).where(Wallet.user_id == user_id)
        wallet = (await self.db.execute(stmt)).scalars().first()
        if not wallet:
            wallet = Wallet(user_id=user_id)
            self.db.add(wallet)
            await self.db.flush()
            logger.info("Wallet created for user %s", user_id)
        return wallet

    async def get_wallet(self, user_id: UUID) -> Wallet:
        """Fetch wallet; raises if not found."""
        stmt = select(Wallet).where(Wallet.user_id == user_id)
        wallet = (await self.db.execute(stmt)).scalars().first()
        if not wallet:
            raise WalletError("Wallet not found")
        return wallet

    async def get_balance(self, user_id: UUID) -> dict:
        """Return current balance snapshot."""
        wallet = await self.get_or_create_wallet(user_id)
        return {
            "balance": wallet.balance,
            "currency": wallet.currency,
            "is_active": wallet.is_active,
            "is_frozen": wallet.is_frozen,
        }

    # ------------------------------------------------------------------
    # Top-up
    # ------------------------------------------------------------------

    async def top_up(
        self,
        user_id: UUID,
        amount: float,
        payment_method: str = "card",
        reference: Optional[str] = None,
    ) -> tuple[Wallet, WalletTransaction]:
        """Add funds to the wallet.

        Returns the updated wallet and the created transaction.
        """
        if amount <= 0:
            raise WalletError("Top-up amount must be positive")

        wallet = await self.get_or_create_wallet(user_id)
        self._assert_active(wallet)

        wallet.balance += amount
        wallet.total_deposited += amount

        ref = reference or f"TU{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{_uuid.uuid4().hex[:6].upper()}"
        txn = WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.TOP_UP,
            amount=amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=f"Top-up via {payment_method}",
            reference=ref,
        )
        self.db.add(txn)
        await self.db.flush()

        logger.info("Wallet top-up: user=%s amount=%s method=%s", user_id, amount, payment_method)
        return wallet, txn

    # ------------------------------------------------------------------
    # Payment (debit)
    # ------------------------------------------------------------------

    async def pay(
        self,
        user_id: UUID,
        amount: float,
        description: Optional[str] = None,
        reference: Optional[str] = None,
    ) -> tuple[Wallet, WalletTransaction]:
        """Debit *amount* from the wallet for a payment."""
        if amount <= 0:
            raise WalletError("Payment amount must be positive")

        wallet = await self.get_wallet(user_id)
        self._assert_active(wallet)
        self._assert_sufficient_balance(wallet, amount)
        await self._assert_daily_limit(wallet, amount)
        await self._assert_monthly_limit(wallet, amount)

        wallet.balance -= amount
        wallet.total_spent += amount

        ref = reference or f"PAY{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{_uuid.uuid4().hex[:6].upper()}"
        txn = WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.PAYMENT,
            amount=-amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=description or "Payment",
            reference=ref,
        )
        self.db.add(txn)
        await self.db.flush()

        logger.info("Wallet payment: user=%s amount=%s ref=%s", user_id, amount, ref)
        return wallet, txn

    # ------------------------------------------------------------------
    # Transfer
    # ------------------------------------------------------------------

    async def transfer(
        self,
        sender_id: UUID,
        *,
        recipient_id: Optional[UUID] = None,
        recipient_email: Optional[str] = None,
        amount: float,
        description: Optional[str] = None,
    ) -> tuple[WalletTransaction, WalletTransaction]:
        """Transfer funds between two users.

        Resolve recipient by ``recipient_id`` or ``recipient_email``.
        Returns (sender_txn, recipient_txn).
        """
        if amount <= 0:
            raise WalletError("Transfer amount must be positive")

        # Resolve recipient
        if not recipient_id and recipient_email:
            stmt = select(User).where(User.email == recipient_email)
            user = (await self.db.execute(stmt)).scalars().first()
            if not user:
                raise WalletError(f"No user found with email {recipient_email}")
            recipient_id = user.id

        if not recipient_id:
            raise WalletError("Provide recipient_user_id or recipient_email")

        if recipient_id == sender_id:
            raise WalletError("Cannot transfer to yourself")

        # Sender wallet
        sender_wallet = await self.get_wallet(sender_id)
        self._assert_active(sender_wallet)
        self._assert_sufficient_balance(sender_wallet, amount)

        # Recipient wallet (create if needed)
        recipient_wallet = await self.get_or_create_wallet(recipient_id)

        # Execute transfer
        sender_wallet.balance -= amount
        sender_wallet.total_spent += amount
        recipient_wallet.balance += amount
        recipient_wallet.total_deposited += amount

        ref = f"TRF{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{_uuid.uuid4().hex[:6].upper()}"

        sender_txn = WalletTransaction(
            wallet_id=sender_wallet.id,
            type=WalletTransactionType.TRANSFER_OUT,
            amount=-amount,
            balance_after=sender_wallet.balance,
            currency=sender_wallet.currency,
            description=description or "Transfer out",
            reference=ref,
        )
        self.db.add(sender_txn)

        recipient_txn = WalletTransaction(
            wallet_id=recipient_wallet.id,
            type=WalletTransactionType.TRANSFER_IN,
            amount=amount,
            balance_after=recipient_wallet.balance,
            currency=recipient_wallet.currency,
            description=description or "Received transfer",
            reference=ref,
        )
        self.db.add(recipient_txn)
        await self.db.flush()

        logger.info(
            "Wallet transfer: %s -> %s amount=%s ref=%s",
            sender_id, recipient_id, amount, ref,
        )
        return sender_txn, recipient_txn

    # ------------------------------------------------------------------
    # Cashback / refund helpers
    # ------------------------------------------------------------------

    async def credit_cashback(
        self, user_id: UUID, amount: float, description: str, reference: str,
    ) -> WalletTransaction:
        """Credit cashback into the user's wallet."""
        wallet = await self.get_or_create_wallet(user_id)
        wallet.balance += amount
        wallet.total_deposited += amount

        txn = WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.CASHBACK,
            amount=amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=description,
            reference=reference,
        )
        self.db.add(txn)
        await self.db.flush()
        return txn

    async def credit_refund(
        self, user_id: UUID, amount: float, description: str, reference: str,
    ) -> WalletTransaction:
        """Credit a refund into the user's wallet."""
        wallet = await self.get_or_create_wallet(user_id)
        wallet.balance += amount
        wallet.total_withdrawn += amount

        txn = WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.REFUND,
            amount=amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=description,
            reference=reference,
        )
        self.db.add(txn)
        await self.db.flush()
        return txn

    # ------------------------------------------------------------------
    # Admin actions
    # ------------------------------------------------------------------

    async def freeze_wallet(self, user_id: UUID, admin_id: UUID) -> Wallet:
        """Freeze a user's wallet (admin action)."""
        wallet = await self.get_wallet(user_id)
        wallet.is_frozen = True
        self.db.add(ActivityLog(
            user_id=admin_id,
            action="freeze_wallet",
            resource_type="wallet",
            resource_id=str(wallet.id),
        ))
        await self.db.flush()
        logger.warning("Wallet frozen: user=%s by admin=%s", user_id, admin_id)
        return wallet

    async def unfreeze_wallet(self, user_id: UUID, admin_id: UUID) -> Wallet:
        """Unfreeze a user's wallet (admin action)."""
        wallet = await self.get_wallet(user_id)
        wallet.is_frozen = False
        self.db.add(ActivityLog(
            user_id=admin_id,
            action="unfreeze_wallet",
            resource_type="wallet",
            resource_id=str(wallet.id),
        ))
        await self.db.flush()
        logger.info("Wallet unfrozen: user=%s by admin=%s", user_id, admin_id)
        return wallet

    # ------------------------------------------------------------------
    # Transaction history
    # ------------------------------------------------------------------

    async def get_transaction_history(
        self,
        user_id: UUID,
        *,
        transaction_type: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[WalletTransaction], int]:
        """Return paginated transaction history for a user's wallet."""
        wallet = await self.get_wallet(user_id)

        base = select(WalletTransaction).where(WalletTransaction.wallet_id == wallet.id)

        if transaction_type:
            base = base.where(WalletTransaction.type == transaction_type)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(WalletTransaction.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    async def get_daily_spent(self, wallet: Wallet) -> float:
        """Sum of debits from the wallet today (UTC)."""
        today_start = datetime.now(timezone.utc).replace(
            hour=0, minute=0, second=0, microsecond=0,
        )
        stmt = select(func.coalesce(func.sum(func.abs(WalletTransaction.amount)), 0.0)).where(
            and_(
                WalletTransaction.wallet_id == wallet.id,
                WalletTransaction.amount < 0,
                WalletTransaction.created_at >= today_start,
            )
        )
        return float((await self.db.execute(stmt)).scalar() or 0.0)

    async def get_monthly_spent(self, wallet: Wallet) -> float:
        """Sum of debits from the wallet this calendar month (UTC)."""
        now = datetime.now(timezone.utc)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        stmt = select(func.coalesce(func.sum(func.abs(WalletTransaction.amount)), 0.0)).where(
            and_(
                WalletTransaction.wallet_id == wallet.id,
                WalletTransaction.amount < 0,
                WalletTransaction.created_at >= month_start,
            )
        )
        return float((await self.db.execute(stmt)).scalar() or 0.0)

    # ------------------------------------------------------------------
    # Validation helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _assert_active(wallet: Wallet) -> None:
        if not wallet.is_active:
            raise WalletInactiveError("Wallet is inactive")
        if wallet.is_frozen:
            raise WalletInactiveError("Wallet is frozen")

    @staticmethod
    def _assert_sufficient_balance(wallet: Wallet, amount: float) -> None:
        if wallet.balance < amount:
            raise InsufficientBalanceError(
                f"Insufficient balance. Available: {wallet.currency} {wallet.balance:,.2f}"
            )

    async def _assert_daily_limit(self, wallet: Wallet, amount: float) -> None:
        daily_spent = await self.get_daily_spent(wallet)
        if daily_spent + amount > wallet.daily_limit:
            raise DailyLimitExceededError(
                f"Daily limit of {wallet.currency} {wallet.daily_limit:,.2f} would be exceeded"
            )

    async def _assert_monthly_limit(self, wallet: Wallet, amount: float) -> None:
        monthly_spent = await self.get_monthly_spent(wallet)
        if monthly_spent + amount > wallet.monthly_limit:
            raise MonthlyLimitExceededError(
                f"Monthly limit of {wallet.currency} {wallet.monthly_limit:,.2f} would be exceeded"
            )
