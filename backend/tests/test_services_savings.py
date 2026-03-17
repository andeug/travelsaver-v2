"""Tests for SavingsService — direct service-layer tests."""
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.savings import SavingsGoal, Transaction, TransactionType, Wallet
from app.models.user import User
from app.services.savings_service import (
    SavingsService,
    CreateGoalRequest,
    SavingsError,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _goal_request(**overrides) -> CreateGoalRequest:
    defaults = dict(
        name="Mombasa Trip",
        target_amount=50000.0,
        currency="KES",
    )
    defaults.update(overrides)
    return CreateGoalRequest(**defaults)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_savings_goal(
    db: AsyncSession, test_user: User,
):
    """create_goal persists a new savings goal with correct defaults."""
    svc = SavingsService(db)
    request = _goal_request(description="Beach vacation fund")
    goal = await svc.create_goal(test_user.id, request)

    assert goal.user_id == test_user.id
    assert goal.name == "Mombasa Trip"
    assert goal.target_amount == 50000.0
    assert goal.current_amount == 0.0
    assert goal.is_completed is False
    assert goal.interest_rate == 0.0


@pytest.mark.asyncio
async def test_deposit_from_wallet(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """deposit moves money from wallet into savings goal."""
    svc = SavingsService(db)
    goal = await svc.create_goal(test_user.id, _goal_request())
    initial_balance = test_wallet.balance

    txn = await svc.deposit(test_user.id, goal.id, 10000.0)

    assert txn.type == TransactionType.DEPOSIT
    assert txn.amount == 10000.0

    await db.refresh(goal)
    assert goal.current_amount == 10000.0

    await db.refresh(test_wallet)
    assert test_wallet.balance == initial_balance - 10000.0


@pytest.mark.asyncio
async def test_withdraw_to_wallet(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """withdraw moves money from savings goal back to wallet."""
    svc = SavingsService(db)
    goal = await svc.create_goal(test_user.id, _goal_request())

    # First deposit
    await svc.deposit(test_user.id, goal.id, 20000.0)
    balance_after_deposit = test_wallet.balance

    # Then withdraw
    txn = await svc.withdraw(test_user.id, goal.id, 5000.0)

    assert txn.type == TransactionType.WITHDRAWAL
    assert txn.amount == 5000.0

    await db.refresh(goal)
    assert goal.current_amount == 15000.0

    await db.refresh(test_wallet)
    assert test_wallet.balance == balance_after_deposit + 5000.0


@pytest.mark.asyncio
async def test_deposit_exceeding_target(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """Depositing more than target marks goal as completed."""
    svc = SavingsService(db)
    goal = await svc.create_goal(test_user.id, _goal_request(target_amount=5000.0))

    await svc.deposit(test_user.id, goal.id, 6000.0)

    await db.refresh(goal)
    assert goal.current_amount == 6000.0
    assert goal.is_completed is True
    assert goal.completed_at is not None


@pytest.mark.asyncio
async def test_interest_accrual(
    db: AsyncSession, test_user: User,
):
    """accrue_interest adds daily interest to goals with positive rates."""
    svc = SavingsService(db)

    # Create a goal with interest rate and some balance (skip wallet for direct setup)
    goal = SavingsGoal(
        user_id=test_user.id,
        name="Interest Test",
        target_amount=100000.0,
        current_amount=50000.0,
        currency="KES",
        interest_rate=10.0,  # 10% p.a.
    )
    db.add(goal)
    await db.flush()

    result = await svc.accrue_interest()

    assert result["goals_processed"] >= 1
    assert result["total_interest"] > 0

    await db.refresh(goal)
    expected_daily = round(50000.0 * (10.0 / 100.0 / 365.0), 2)
    assert abs(goal.current_amount - (50000.0 + expected_daily)) < 0.01
    assert abs(goal.interest_earned - expected_daily) < 0.01


@pytest.mark.asyncio
async def test_auto_save_processing(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """process_auto_saves deposits into eligible goals."""
    svc = SavingsService(db)
    goal = await svc.create_goal(test_user.id, _goal_request(target_amount=100000.0))
    await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=1000.0, frequency="monthly")

    initial_balance = test_wallet.balance
    result = await svc.process_auto_saves()

    assert result["processed"] >= 1

    await db.refresh(goal)
    assert goal.current_amount == 1000.0

    await db.refresh(test_wallet)
    assert test_wallet.balance == initial_balance - 1000.0


@pytest.mark.asyncio
async def test_progress_calculation(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """get_progress returns correct percentage and remaining amount."""
    svc = SavingsService(db)
    target_date = datetime.now(timezone.utc) + timedelta(days=90)
    goal = await svc.create_goal(
        test_user.id,
        _goal_request(target_amount=40000.0, target_date=target_date),
    )

    await svc.deposit(test_user.id, goal.id, 10000.0)

    progress = await svc.get_progress(test_user.id, goal.id)

    assert progress.target_amount == 40000.0
    assert progress.current_amount == 10000.0
    assert progress.progress_percentage == 25.0
    assert progress.remaining == 30000.0
    assert progress.is_completed is False
    assert progress.days_remaining is not None
    assert progress.days_remaining > 0
    assert progress.monthly_savings_needed is not None
    assert progress.monthly_savings_needed > 0
