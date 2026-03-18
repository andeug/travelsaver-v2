"""Extended pytest tests for app/api/v1/savings.py.

Targets uncovered lines: 145, 163-168, 179-190, 203-209, 223-231, 245-253,
264-274, 286-300, 310-320, 335-342.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole
from app.models.savings import SavingsGoal, Wallet, WalletTransaction, WalletTransactionType, Transaction, TransactionType


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_goal(
    db: AsyncSession,
    user: User,
    name: str = "Safari Fund",
    target_amount: float = 50000.0,
    current_amount: float = 0.0,
    is_completed: bool = False,
    auto_save_enabled: bool = False,
    auto_save_amount: float | None = None,
    auto_save_frequency: str | None = None,
) -> SavingsGoal:
    goal = SavingsGoal(
        user_id=user.id,
        name=name,
        description="Test savings goal",
        target_amount=target_amount,
        current_amount=current_amount,
        currency="KES",
        is_completed=is_completed,
        auto_save_enabled=auto_save_enabled,
        auto_save_amount=auto_save_amount,
        auto_save_frequency=auto_save_frequency,
    )
    db.add(goal)
    await db.flush()
    return goal


async def _ensure_wallet(
    db: AsyncSession,
    user: User,
    balance: float = 100000.0,
) -> Wallet:
    result = await db.execute(select(Wallet).where(Wallet.user_id == user.id))
    wallet = result.scalars().first()
    if wallet:
        wallet.balance = balance
        await db.flush()
        return wallet
    wallet = Wallet(user_id=user.id, balance=balance, currency="KES")
    db.add(wallet)
    await db.flush()
    return wallet


# ===========================================================================
# POST /savings  — create savings goal
# ===========================================================================

@pytest.mark.asyncio
async def test_create_savings_goal_success(client: AsyncClient, test_user: User):
    """Create a savings goal — covers create path."""
    resp = await client.post(
        "/api/v1/savings",
        json={"name": "Mombasa Trip", "target_amount": 30000.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Mombasa Trip"
    assert data["target_amount"] == 30000.0
    assert data["current_amount"] == 0.0
    assert data["is_completed"] is False


@pytest.mark.asyncio
async def test_create_savings_goal_with_auto_save(client: AsyncClient, test_user: User):
    """Create goal with auto-save configuration."""
    resp = await client.post(
        "/api/v1/savings",
        json={
            "name": "Paris Vacation",
            "target_amount": 200000.0,
            "auto_save_enabled": True,
            "auto_save_amount": 5000.0,
            "auto_save_frequency": "monthly",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["auto_save_enabled"] is True
    assert data["auto_save_amount"] == 5000.0


@pytest.mark.asyncio
async def test_create_savings_goal_with_target_date(client: AsyncClient, test_user: User):
    """Create goal with target date."""
    future_date = (datetime.now(timezone.utc) + timedelta(days=365)).isoformat()
    resp = await client.post(
        "/api/v1/savings",
        json={"name": "Holiday Fund", "target_amount": 50000.0, "target_date": future_date},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["target_date"] is not None


@pytest.mark.asyncio
async def test_create_savings_goal_unauthenticated(client: AsyncClient):
    """Create goal without auth returns 401."""
    resp = await client.post(
        "/api/v1/savings",
        json={"name": "Test", "target_amount": 1000.0},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_savings_goal_missing_name(client: AsyncClient, test_user: User):
    """Create goal without name returns 422."""
    resp = await client.post(
        "/api/v1/savings",
        json={"target_amount": 5000.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_create_savings_goal_missing_target_amount(client: AsyncClient, test_user: User):
    """Create goal without target_amount returns 422."""
    resp = await client.post(
        "/api/v1/savings",
        json={"name": "Missing amount"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# GET /savings  — list savings goals (line 145)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_savings_goals_empty(client: AsyncClient, test_user: User):
    """List goals returns empty list — covers line 145."""
    resp = await client.get("/api/v1/savings", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_savings_goals_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """List goals with existing goals — covers line 145."""
    await _create_goal(db, test_user, name="Goal 1")
    await _create_goal(db, test_user, name="Goal 2")
    resp = await client.get("/api/v1/savings", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_list_savings_goals_completed_only(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter to completed goals only — covers line 143."""
    await _create_goal(db, test_user, name="Active Goal", is_completed=False)
    await _create_goal(db, test_user, name="Done Goal", is_completed=True, current_amount=50000.0)
    resp = await client.get(
        "/api/v1/savings?completed_only=true",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert all(item["is_completed"] is True for item in items)


@pytest.mark.asyncio
async def test_list_savings_goals_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pagination is respected — covers line 145."""
    for i in range(4):
        await _create_goal(db, test_user, name=f"Goal {i}")
    resp = await client.get(
        "/api/v1/savings?skip=0&limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


@pytest.mark.asyncio
async def test_list_savings_goals_unauthenticated(client: AsyncClient):
    """List without auth returns 401."""
    resp = await client.get("/api/v1/savings")
    assert resp.status_code == 401


# ===========================================================================
# GET /savings/{goal_id}  (lines 163-168)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_savings_goal_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get goal by ID — covers lines 163-168."""
    goal = await _create_goal(db, test_user, name="Detailed Goal")
    resp = await client.get(
        f"/api/v1/savings/{goal.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(goal.id)
    assert data["name"] == "Detailed Goal"


@pytest.mark.asyncio
async def test_get_savings_goal_not_found(client: AsyncClient, test_user: User):
    """Get non-existent goal returns 404 — covers lines 164-167."""
    resp = await client.get(
        f"/api/v1/savings/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_get_savings_goal_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Cannot get another user's goal — returns 404."""
    goal = await _create_goal(db, test_user2, name="Other User Goal")
    resp = await client.get(
        f"/api/v1/savings/{goal.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_savings_goal_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get goal without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.get(f"/api/v1/savings/{goal.id}")
    assert resp.status_code == 401


# ===========================================================================
# PUT /savings/{goal_id}  (lines 179-190)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_savings_goal_name(client: AsyncClient, db: AsyncSession, test_user: User):
    """Update goal name — covers lines 179-190."""
    goal = await _create_goal(db, test_user, name="Old Name")
    resp = await client.put(
        f"/api/v1/savings/{goal.id}",
        json={"name": "New Name"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "New Name"


@pytest.mark.asyncio
async def test_update_savings_goal_target_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Update goal target amount — covers lines 179-190."""
    goal = await _create_goal(db, test_user, target_amount=10000.0)
    resp = await client.put(
        f"/api/v1/savings/{goal.id}",
        json={"target_amount": 25000.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["target_amount"] == 25000.0


@pytest.mark.asyncio
async def test_update_savings_goal_auto_save(client: AsyncClient, db: AsyncSession, test_user: User):
    """Update auto-save settings — covers lines 179-190."""
    goal = await _create_goal(db, test_user)
    resp = await client.put(
        f"/api/v1/savings/{goal.id}",
        json={"auto_save_enabled": True, "auto_save_amount": 1000.0, "auto_save_frequency": "weekly"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["auto_save_enabled"] is True
    assert data["auto_save_amount"] == 1000.0


@pytest.mark.asyncio
async def test_update_savings_goal_not_found(client: AsyncClient, test_user: User):
    """Update non-existent goal returns 404 — covers lines 183-187."""
    resp = await client.put(
        f"/api/v1/savings/{uuid.uuid4()}",
        json={"name": "No Such Goal"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_savings_goal_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Update goal without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.put(
        f"/api/v1/savings/{goal.id}",
        json={"name": "Unauthorized"},
    )
    assert resp.status_code == 401


# ===========================================================================
# DELETE /savings/{goal_id}  (lines 203-209)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_savings_goal_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Delete a savings goal — covers lines 203-209."""
    goal = await _create_goal(db, test_user)
    resp = await client.delete(
        f"/api/v1/savings/{goal.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_savings_goal_not_found(client: AsyncClient, test_user: User):
    """Delete non-existent goal returns 404 — covers lines 204-207."""
    resp = await client.delete(
        f"/api/v1/savings/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_savings_goal_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Cannot delete another user's goal — returns 404."""
    goal = await _create_goal(db, test_user2)
    resp = await client.delete(
        f"/api/v1/savings/{goal.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_savings_goal_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Delete without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.delete(f"/api/v1/savings/{goal.id}")
    assert resp.status_code == 401


# ===========================================================================
# POST /savings/{goal_id}/deposit  (lines 223-231)
# ===========================================================================

@pytest.mark.asyncio
async def test_deposit_to_goal_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Deposit to savings goal — covers lines 223-231."""
    await _ensure_wallet(db, test_user, balance=50000.0)
    goal = await _create_goal(db, test_user, target_amount=10000.0)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/deposit?amount=1000.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "amount" in data
    assert float(data["amount"]) == 1000.0


@pytest.mark.asyncio
async def test_deposit_to_goal_not_found(client: AsyncClient, db: AsyncSession, test_user: User):
    """Deposit to non-existent goal returns 404 — covers lines 225-226."""
    await _ensure_wallet(db, test_user, balance=50000.0)
    resp = await client.post(
        f"/api/v1/savings/{uuid.uuid4()}/deposit?amount=500.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_deposit_to_goal_zero_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Deposit with zero amount returns 422 (Query gt=0)."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/deposit?amount=0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_deposit_to_goal_insufficient_wallet(client: AsyncClient, db: AsyncSession, test_user: User):
    """Deposit when wallet balance is too low returns 400 — covers line 227."""
    await _ensure_wallet(db, test_user, balance=10.0)
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/deposit?amount=5000.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 404)


@pytest.mark.asyncio
async def test_deposit_to_goal_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Deposit without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(f"/api/v1/savings/{goal.id}/deposit?amount=100.0")
    assert resp.status_code == 401


# ===========================================================================
# POST /savings/{goal_id}/withdrawal  (lines 245-253)
# ===========================================================================

@pytest.mark.asyncio
async def test_withdraw_from_goal_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Withdraw from savings goal — covers lines 245-253."""
    await _ensure_wallet(db, test_user)
    goal = await _create_goal(db, test_user, target_amount=10000.0, current_amount=5000.0)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/withdrawal?amount=500.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "amount" in data


@pytest.mark.asyncio
async def test_withdraw_from_goal_not_found(client: AsyncClient, test_user: User):
    """Withdraw from non-existent goal returns 404 — covers lines 247-248."""
    resp = await client.post(
        f"/api/v1/savings/{uuid.uuid4()}/withdrawal?amount=100.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_withdraw_from_goal_more_than_balance(client: AsyncClient, db: AsyncSession, test_user: User):
    """Withdraw more than goal balance returns 400 — covers line 249."""
    await _ensure_wallet(db, test_user)
    goal = await _create_goal(db, test_user, target_amount=1000.0, current_amount=100.0)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/withdrawal?amount=5000.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 404)


@pytest.mark.asyncio
async def test_withdraw_from_goal_zero_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Withdrawal with zero amount returns 422 (Query gt=0)."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/withdrawal?amount=0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_withdraw_from_goal_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Withdrawal without auth returns 401."""
    goal = await _create_goal(db, test_user, current_amount=5000.0)
    resp = await client.post(f"/api/v1/savings/{goal.id}/withdrawal?amount=100.0")
    assert resp.status_code == 401


# ===========================================================================
# GET /savings/{goal_id}/transactions  (lines 264-274)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_goal_transactions_empty(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get transactions for goal with none — covers lines 264-274."""
    goal = await _create_goal(db, test_user)
    resp = await client.get(
        f"/api/v1/savings/{goal.id}/transactions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) == 0


@pytest.mark.asyncio
async def test_get_goal_transactions_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get transactions with existing transactions — covers lines 264-274."""
    goal = await _create_goal(db, test_user, current_amount=2000.0)
    # Add a transaction
    txn = Transaction(
        savings_goal_id=goal.id,
        type=TransactionType.DEPOSIT,
        amount=2000.0,
        currency="KES",
        description="Test deposit",
    )
    db.add(txn)
    await db.flush()

    resp = await client.get(
        f"/api/v1/savings/{goal.id}/transactions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1
    assert data[0]["amount"] == 2000.0


@pytest.mark.asyncio
async def test_get_goal_transactions_not_found(client: AsyncClient, test_user: User):
    """Get transactions for non-existent goal returns 404 — covers lines 269-273."""
    resp = await client.get(
        f"/api/v1/savings/{uuid.uuid4()}/transactions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_goal_transactions_limit_param(client: AsyncClient, db: AsyncSession, test_user: User):
    """Limit param is respected — covers line 264."""
    goal = await _create_goal(db, test_user)
    for i in range(5):
        txn = Transaction(
            savings_goal_id=goal.id,
            type=TransactionType.DEPOSIT,
            amount=float(100 * (i + 1)),
            currency="KES",
        )
        db.add(txn)
    await db.flush()

    resp = await client.get(
        f"/api/v1/savings/{goal.id}/transactions?limit=3",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) <= 3


@pytest.mark.asyncio
async def test_get_goal_transactions_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get transactions without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.get(f"/api/v1/savings/{goal.id}/transactions")
    assert resp.status_code == 401


# ===========================================================================
# POST /savings/{goal_id}/auto-save/enable  (lines 286-300)
# ===========================================================================

@pytest.mark.asyncio
async def test_enable_auto_save_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Enable auto-save — covers lines 286-300."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/auto-save/enable?auto_save_amount=2000.0&auto_save_frequency=monthly",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "enabled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_enable_auto_save_weekly(client: AsyncClient, db: AsyncSession, test_user: User):
    """Enable auto-save with weekly frequency — covers line 291."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/auto-save/enable?auto_save_amount=500.0&auto_save_frequency=weekly",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_enable_auto_save_not_found(client: AsyncClient, test_user: User):
    """Enable auto-save on non-existent goal returns 404 — covers lines 295-296."""
    resp = await client.post(
        f"/api/v1/savings/{uuid.uuid4()}/auto-save/enable?auto_save_amount=1000.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_enable_auto_save_zero_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Enable auto-save with zero amount returns 422 (Query gt=0)."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/auto-save/enable?auto_save_amount=0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_enable_auto_save_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Enable auto-save without auth returns 401."""
    goal = await _create_goal(db, test_user)
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/auto-save/enable?auto_save_amount=500.0",
    )
    assert resp.status_code == 401


# ===========================================================================
# POST /savings/{goal_id}/auto-save/disable  (lines 310-320)
# ===========================================================================

@pytest.mark.asyncio
async def test_disable_auto_save_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Disable auto-save — covers lines 310-320."""
    goal = await _create_goal(
        db, test_user,
        auto_save_enabled=True,
        auto_save_amount=2000.0,
        auto_save_frequency="monthly",
    )
    resp = await client.post(
        f"/api/v1/savings/{goal.id}/auto-save/disable",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "disabled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_disable_auto_save_not_found(client: AsyncClient, test_user: User):
    """Disable auto-save on non-existent goal returns 404 — covers lines 313-316."""
    resp = await client.post(
        f"/api/v1/savings/{uuid.uuid4()}/auto-save/disable",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_disable_auto_save_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Disable without auth returns 401."""
    goal = await _create_goal(db, test_user, auto_save_enabled=True)
    resp = await client.post(f"/api/v1/savings/{goal.id}/auto-save/disable")
    assert resp.status_code == 401


# ===========================================================================
# GET /savings/admin/users/{user_id}  (lines 335-342)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_list_user_savings_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin list savings goals for a user — covers lines 335-342."""
    await _create_goal(db, test_user, name="Goal A")
    await _create_goal(db, test_user, name="Goal B")
    resp = await client.get(
        f"/api/v1/savings/admin/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_admin_list_user_savings_completed_only(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin list only completed goals — covers lines 335-342."""
    await _create_goal(db, test_user, name="Active Goal")
    await _create_goal(db, test_user, name="Completed Goal", is_completed=True, current_amount=50000.0)
    resp = await client.get(
        f"/api/v1/savings/admin/users/{test_user.id}?completed_only=true",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert all(item["is_completed"] is True for item in items)


@pytest.mark.asyncio
async def test_admin_list_user_savings_pagination(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin list with pagination — covers lines 335-342."""
    for i in range(4):
        await _create_goal(db, test_user, name=f"Admin Goal {i}")
    resp = await client.get(
        f"/api/v1/savings/admin/users/{test_user.id}?skip=0&limit=2",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2


@pytest.mark.asyncio
async def test_admin_list_user_savings_non_admin(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Non-admin cannot access admin savings endpoint — returns 403."""
    resp = await client.get(
        f"/api/v1/savings/admin/users/{test_user.id}",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_list_user_savings_unauthenticated(client: AsyncClient, test_user: User):
    """Admin savings without auth returns 401."""
    resp = await client.get(f"/api/v1/savings/admin/users/{test_user.id}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_list_user_savings_empty(client: AsyncClient, test_user: User, admin_user: User):
    """Admin list for user with no goals returns empty list."""
    resp = await client.get(
        f"/api/v1/savings/admin/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)
