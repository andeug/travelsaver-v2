"""Savings goals service.

Manages savings goal CRUD, deposit/withdrawal flows (wallet <-> savings),
auto-save configuration, interest accrual, and progress tracking.
"""

import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.models.savings import (
    SavingsGoal,
    Transaction,
    TransactionType,
    Wallet,
    WalletTransaction,
    WalletTransactionType,
)

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class CreateGoalRequest(BaseModel):
    name: str
    description: Optional[str] = None
    target_amount: float
    currency: str = "KES"
    destination_id: Optional[UUID] = None
    target_date: Optional[datetime] = None
    auto_save_enabled: bool = False
    auto_save_amount: Optional[float] = None
    auto_save_frequency: Optional[str] = None


class UpdateGoalRequest(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    target_amount: Optional[float] = None
    target_date: Optional[datetime] = None
    auto_save_enabled: Optional[bool] = None
    auto_save_amount: Optional[float] = None
    auto_save_frequency: Optional[str] = None


class GoalProgress(BaseModel):
    goal_id: UUID
    name: str
    target_amount: float
    current_amount: float
    progress_percentage: float
    remaining: float
    is_completed: bool
    days_remaining: Optional[int] = None
    monthly_savings_needed: Optional[float] = None


# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------

class SavingsError(Exception):
    """Base savings error."""


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class SavingsService:
    """Manages savings goals and the wallet <-> savings transfer flow."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Goal CRUD
    # ------------------------------------------------------------------

    async def create_goal(self, user_id: UUID, request: CreateGoalRequest) -> SavingsGoal:
        """Create a new savings goal for the user."""
        goal = SavingsGoal(
            user_id=user_id,
            **request.model_dump(),
        )
        self.db.add(goal)
        await self.db.flush()
        logger.info("Savings goal created: user=%s name=%s target=%s", user_id, request.name, request.target_amount)
        return goal

    async def get_goal(self, user_id: UUID, goal_id: UUID) -> SavingsGoal:
        """Fetch a goal owned by the user."""
        goal = await self._get_user_goal(user_id, goal_id)
        return goal

    async def update_goal(
        self, user_id: UUID, goal_id: UUID, request: UpdateGoalRequest,
    ) -> SavingsGoal:
        """Partially update a savings goal."""
        goal = await self._get_user_goal(user_id, goal_id)

        for field, value in request.model_dump(exclude_unset=True).items():
            setattr(goal, field, value)

        await self.db.flush()
        return goal

    async def delete_goal(self, user_id: UUID, goal_id: UUID) -> None:
        """Delete a savings goal and its transactions."""
        goal = await self._get_user_goal(user_id, goal_id)
        await self.db.delete(goal)
        await self.db.flush()
        logger.info("Savings goal deleted: %s", goal_id)

    async def list_goals(
        self,
        user_id: UUID,
        *,
        completed_only: bool = False,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[SavingsGoal], int]:
        """Paginated list of savings goals for a user."""
        base = select(SavingsGoal).where(SavingsGoal.user_id == user_id)

        if completed_only:
            base = base.where(SavingsGoal.is_completed == True)  # noqa: E712

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(SavingsGoal.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    # ------------------------------------------------------------------
    # Deposits & Withdrawals
    # ------------------------------------------------------------------

    async def deposit(
        self,
        user_id: UUID,
        goal_id: UUID,
        amount: float,
    ) -> Transaction:
        """Move *amount* from the user's wallet into a savings goal.

        Creates both a wallet debit transaction and a savings credit
        transaction.  Marks the goal as completed if target is reached.
        """
        if amount <= 0:
            raise SavingsError("Deposit amount must be positive")

        goal = await self._get_user_goal(user_id, goal_id)
        wallet = await self._get_wallet(user_id)

        if wallet.balance < amount:
            raise SavingsError(
                f"Insufficient wallet balance. Available: {wallet.currency} {wallet.balance:,.2f}"
            )

        # Debit wallet
        wallet.balance -= amount
        wallet.total_spent += amount

        ref = f"SAV{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"

        self.db.add(WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.SAVINGS_DEPOSIT,
            amount=-amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=f"Savings deposit -> {goal.name}",
            reference=ref,
        ))

        # Credit savings goal
        goal.current_amount += amount
        if goal.current_amount >= goal.target_amount and not goal.is_completed:
            goal.is_completed = True
            goal.completed_at = datetime.now(timezone.utc)
            logger.info("Savings goal completed: %s", goal_id)

        txn = Transaction(
            savings_goal_id=goal_id,
            type=TransactionType.DEPOSIT,
            amount=amount,
            currency=goal.currency,
            description="Deposit from wallet",
            reference=ref,
        )
        self.db.add(txn)
        await self.db.flush()

        logger.info("Savings deposit: goal=%s amount=%s ref=%s", goal_id, amount, ref)
        return txn

    async def withdraw(
        self,
        user_id: UUID,
        goal_id: UUID,
        amount: float,
    ) -> Transaction:
        """Move *amount* from a savings goal back to the user's wallet."""
        if amount <= 0:
            raise SavingsError("Withdrawal amount must be positive")

        goal = await self._get_user_goal(user_id, goal_id)
        wallet = await self._get_wallet(user_id)

        if goal.current_amount < amount:
            raise SavingsError(
                f"Insufficient savings balance. Available: {goal.currency} {goal.current_amount:,.2f}"
            )

        # Debit savings goal
        goal.current_amount -= amount
        goal.is_completed = False  # reset if it was completed

        ref = f"SWD{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}"

        txn = Transaction(
            savings_goal_id=goal_id,
            type=TransactionType.WITHDRAWAL,
            amount=amount,
            currency=goal.currency,
            description=f"Withdrawal from {goal.name}",
            reference=ref,
        )
        self.db.add(txn)

        # Credit wallet
        wallet.balance += amount
        wallet.total_withdrawn += amount

        self.db.add(WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.SAVINGS_WITHDRAW,
            amount=amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=f"Savings withdrawal <- {goal.name}",
            reference=ref,
        ))

        await self.db.flush()
        logger.info("Savings withdrawal: goal=%s amount=%s ref=%s", goal_id, amount, ref)
        return txn

    # ------------------------------------------------------------------
    # Auto-save
    # ------------------------------------------------------------------

    async def enable_auto_save(
        self,
        user_id: UUID,
        goal_id: UUID,
        auto_save_amount: float,
        frequency: str = "monthly",
    ) -> SavingsGoal:
        """Enable automatic recurring deposits on a savings goal."""
        if auto_save_amount <= 0:
            raise SavingsError("Auto-save amount must be positive")

        if frequency not in ("daily", "weekly", "biweekly", "monthly"):
            raise SavingsError(f"Invalid frequency: {frequency}")

        goal = await self._get_user_goal(user_id, goal_id)
        goal.auto_save_enabled = True
        goal.auto_save_amount = auto_save_amount
        goal.auto_save_frequency = frequency
        await self.db.flush()

        logger.info("Auto-save enabled: goal=%s amount=%s freq=%s", goal_id, auto_save_amount, frequency)
        return goal

    async def disable_auto_save(self, user_id: UUID, goal_id: UUID) -> SavingsGoal:
        """Disable automatic deposits on a savings goal."""
        goal = await self._get_user_goal(user_id, goal_id)
        goal.auto_save_enabled = False
        await self.db.flush()
        return goal

    async def process_auto_saves(self) -> dict:
        """Execute pending auto-save deposits for all eligible goals.

        Intended to be called by a scheduler (e.g. Celery beat, APScheduler).
        Returns summary statistics.
        """
        stmt = select(SavingsGoal).where(
            and_(
                SavingsGoal.auto_save_enabled == True,  # noqa: E712
                SavingsGoal.is_completed == False,  # noqa: E712
                SavingsGoal.auto_save_amount > 0,
            )
        )
        goals = (await self.db.execute(stmt)).scalars().all()

        processed = 0
        skipped = 0
        failed = 0

        for goal in goals:
            try:
                await self.deposit(goal.user_id, goal.id, goal.auto_save_amount)
                processed += 1
            except SavingsError:
                skipped += 1  # e.g. insufficient wallet balance
            except Exception as exc:
                logger.error("Auto-save failed for goal %s: %s", goal.id, exc)
                failed += 1

        logger.info("Auto-save batch: processed=%d skipped=%d failed=%d", processed, skipped, failed)
        return {"processed": processed, "skipped": skipped, "failed": failed}

    # ------------------------------------------------------------------
    # Interest accrual
    # ------------------------------------------------------------------

    async def accrue_interest(self) -> dict:
        """Apply interest to all active savings goals with a positive rate.

        Typically called daily by a scheduler.  The ``interest_rate`` on
        the goal is an annual percentage; this method accrues 1/365th.
        """
        stmt = select(SavingsGoal).where(
            and_(
                SavingsGoal.interest_rate > 0,
                SavingsGoal.current_amount > 0,
                SavingsGoal.is_completed == False,  # noqa: E712
            )
        )
        goals = (await self.db.execute(stmt)).scalars().all()

        total_interest = 0.0
        for goal in goals:
            daily_rate = goal.interest_rate / 100.0 / 365.0
            interest = round(goal.current_amount * daily_rate, 2)
            if interest > 0:
                goal.current_amount += interest
                goal.interest_earned += interest
                total_interest += interest

                self.db.add(Transaction(
                    savings_goal_id=goal.id,
                    type=TransactionType.INTEREST,
                    amount=interest,
                    currency=goal.currency,
                    description=f"Daily interest ({goal.interest_rate}% p.a.)",
                ))

        await self.db.flush()
        logger.info("Interest accrual: %d goals, total=%.2f", len(goals), total_interest)
        return {"goals_processed": len(goals), "total_interest": total_interest}

    # ------------------------------------------------------------------
    # Progress & analytics
    # ------------------------------------------------------------------

    async def get_progress(self, user_id: UUID, goal_id: UUID) -> GoalProgress:
        """Calculate detailed progress for a savings goal."""
        goal = await self._get_user_goal(user_id, goal_id)

        remaining = max(0.0, goal.target_amount - goal.current_amount)
        progress = goal.progress_percentage

        days_remaining: Optional[int] = None
        monthly_needed: Optional[float] = None
        if goal.target_date and not goal.is_completed:
            delta = goal.target_date - datetime.now(timezone.utc)
            days_remaining = max(0, delta.days)
            months = max(1, days_remaining / 30)
            monthly_needed = round(remaining / months, 2) if remaining > 0 else 0.0

        return GoalProgress(
            goal_id=goal.id,
            name=goal.name,
            target_amount=goal.target_amount,
            current_amount=goal.current_amount,
            progress_percentage=progress,
            remaining=remaining,
            is_completed=goal.is_completed,
            days_remaining=days_remaining,
            monthly_savings_needed=monthly_needed,
        )

    async def get_goal_transactions(
        self,
        user_id: UUID,
        goal_id: UUID,
        *,
        limit: int = 50,
    ) -> list[Transaction]:
        """Return transactions for a specific savings goal."""
        await self._get_user_goal(user_id, goal_id)  # ownership check

        stmt = (
            select(Transaction)
            .where(Transaction.savings_goal_id == goal_id)
            .order_by(desc(Transaction.created_at))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).scalars().all()
        return list(rows)

    async def get_user_savings_summary(self, user_id: UUID) -> dict:
        """Aggregate savings statistics across all goals."""
        stmt = select(SavingsGoal).where(SavingsGoal.user_id == user_id)
        goals = (await self.db.execute(stmt)).scalars().all()

        total_saved = sum(g.current_amount for g in goals)
        total_target = sum(g.target_amount for g in goals)
        total_interest = sum(g.interest_earned for g in goals)
        completed = sum(1 for g in goals if g.is_completed)
        active = sum(1 for g in goals if not g.is_completed)

        return {
            "total_goals": len(goals),
            "active_goals": active,
            "completed_goals": completed,
            "total_saved": total_saved,
            "total_target": total_target,
            "total_interest_earned": total_interest,
            "overall_progress": round(
                (total_saved / total_target * 100) if total_target > 0 else 0, 2,
            ),
        }

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    async def _get_user_goal(self, user_id: UUID, goal_id: UUID) -> SavingsGoal:
        stmt = select(SavingsGoal).where(
            and_(SavingsGoal.id == goal_id, SavingsGoal.user_id == user_id)
        )
        goal = (await self.db.execute(stmt)).scalars().first()
        if not goal:
            raise SavingsError("Savings goal not found")
        return goal

    async def _get_wallet(self, user_id: UUID) -> Wallet:
        stmt = select(Wallet).where(Wallet.user_id == user_id)
        wallet = (await self.db.execute(stmt)).scalars().first()
        if not wallet:
            raise SavingsError("Wallet not found")
        return wallet
