"""Extended pytest tests for app/api/v1/wallet.py.

Targets uncovered lines: 138-139, 162-167, 191-196, 225-227, 252-255,
275-276, 289-296, 308-315, 327-338, 348-359, 369-372, 385-396, 417-429.
"""
from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _ensure_wallet(
    db: AsyncSession,
    user: User,
    balance: float = 10000.0,
    is_frozen: bool = False,
    is_active: bool = True,
) -> Wallet:
    result = await db.execute(select(Wallet).where(Wallet.user_id == user.id))
    wallet = result.scalars().first()
    if wallet:
        wallet.balance = balance
        wallet.is_frozen = is_frozen
        wallet.is_active = is_active
        await db.flush()
        return wallet
    wallet = Wallet(
        user_id=user.id,
        balance=balance,
        currency="KES",
        is_active=is_active,
        is_frozen=is_frozen,
        daily_limit=500_000.0,
        monthly_limit=5_000_000.0,
    )
    db.add(wallet)
    await db.flush()
    return wallet


async def _add_txn(
    db: AsyncSession, wallet: Wallet, txn_type: WalletTransactionType, amount: float
) -> WalletTransaction:
    txn = WalletTransaction(
        wallet_id=wallet.id,
        type=txn_type,
        amount=amount,
        balance_after=wallet.balance,
        currency=wallet.currency,
        description="Test transaction",
    )
    db.add(txn)
    await db.flush()
    return txn


# ===========================================================================
# GET /wallet  — get wallet (lines 138-139)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /wallet returns or creates wallet — covers lines 138-139."""
    resp = await client.get("/api/v1/wallet", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data
    assert "currency" in data
    assert "is_active" in data


@pytest.mark.asyncio
async def test_get_wallet_creates_if_missing(client: AsyncClient, test_user: User):
    """Wallet is auto-created if missing — covers get_or_create_wallet path."""
    # First call should create it
    resp = await client.get("/api/v1/wallet", headers=auth_headers(test_user))
    assert resp.status_code == 200
    # Second call should return same wallet
    resp2 = await client.get("/api/v1/wallet", headers=auth_headers(test_user))
    assert resp2.status_code == 200
    assert resp.json()["id"] == resp2.json()["id"]


@pytest.mark.asyncio
async def test_get_wallet_unauthenticated(client: AsyncClient):
    """GET /wallet without auth returns 401."""
    resp = await client.get("/api/v1/wallet")
    assert resp.status_code == 401


# ===========================================================================
# POST /wallet/top-up  (lines 162-167)
# ===========================================================================

@pytest.mark.asyncio
async def test_top_up_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Top up wallet — covers lines 162-167."""
    await _ensure_wallet(db, test_user)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 1000.0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "balance" in data


@pytest.mark.asyncio
async def test_top_up_wallet_mpesa(client: AsyncClient, db: AsyncSession, test_user: User):
    """Top up via M-Pesa payment_method — covers line 162."""
    await _ensure_wallet(db, test_user)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 500.0, "payment_method": "mpesa"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_top_up_wallet_zero_amount(client: AsyncClient, test_user: User):
    """Top-up with zero amount returns 422 (Field gt=0)."""
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_top_up_wallet_negative_amount(client: AsyncClient, test_user: User):
    """Top-up with negative amount returns 422."""
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": -100.0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_top_up_wallet_frozen(client: AsyncClient, db: AsyncSession, test_user: User):
    """Top-up on frozen wallet returns 403 — covers WalletInactiveError path."""
    await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 1000.0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 403)


@pytest.mark.asyncio
async def test_top_up_wallet_unauthenticated(client: AsyncClient):
    """Top-up without auth returns 401."""
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 500.0},
    )
    assert resp.status_code == 401


# ===========================================================================
# POST /wallet/pay  (lines 191-196)
# ===========================================================================

@pytest.mark.asyncio
async def test_pay_from_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pay from wallet — covers lines 191-196."""
    await _ensure_wallet(db, test_user, balance=5000.0)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 100.0, "description": "Test payment"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "amount" in data
    assert "balance_after" in data


@pytest.mark.asyncio
async def test_pay_from_wallet_with_reference(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pay with description and reference — covers line 191."""
    await _ensure_wallet(db, test_user, balance=5000.0)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 50.0, "description": "Booking deposit", "reference": "BK12345"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_pay_from_wallet_insufficient_balance(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pay more than balance returns 400 — covers InsufficientBalanceError path."""
    await _ensure_wallet(db, test_user, balance=10.0)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 5000.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_pay_from_wallet_frozen(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pay from frozen wallet returns 403 — covers WalletInactiveError path."""
    await _ensure_wallet(db, test_user, balance=5000.0, is_frozen=True)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 100.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 403)


@pytest.mark.asyncio
async def test_pay_from_wallet_unauthenticated(client: AsyncClient):
    """Pay without auth returns 401."""
    resp = await client.post("/api/v1/wallet/pay", json={"amount": 100.0})
    assert resp.status_code == 401


# ===========================================================================
# POST /wallet/transfer  (lines 225-227)
# ===========================================================================

@pytest.mark.asyncio
async def test_transfer_funds_by_user_id(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Transfer funds to another user by ID — covers lines 225-227."""
    await _ensure_wallet(db, test_user, balance=5000.0)
    await _ensure_wallet(db, test_user2, balance=0.0)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user2.id), "amount": 500.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "amount" in data


@pytest.mark.asyncio
async def test_transfer_funds_by_email(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Transfer funds by recipient email — covers lines 215-226."""
    await _ensure_wallet(db, test_user, balance=5000.0)
    await _ensure_wallet(db, test_user2, balance=0.0)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_email": test_user2.email, "amount": 200.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_transfer_funds_insufficient_balance(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Transfer more than balance returns 400."""
    await _ensure_wallet(db, test_user, balance=10.0)
    await _ensure_wallet(db, test_user2)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user2.id), "amount": 9999.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_transfer_funds_unauthenticated(client: AsyncClient, test_user2: User):
    """Transfer without auth returns 401."""
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user2.id), "amount": 100.0},
    )
    assert resp.status_code == 401


# ===========================================================================
# GET /wallet/history  (lines 252-255)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_transaction_history_empty(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get empty transaction history — covers lines 252-255."""
    await _ensure_wallet(db, test_user)
    resp = await client.get("/api/v1/wallet/history", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_get_transaction_history_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get transaction history with existing transactions."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 1000.0)
    await _add_txn(db, wallet, WalletTransactionType.PAYMENT, 200.0)
    resp = await client.get("/api/v1/wallet/history", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_get_transaction_history_filter_type(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter history by transaction_type — covers lines 247-253."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 1000.0)
    resp = await client.get(
        "/api/v1/wallet/history?transaction_type=top_up",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_get_transaction_history_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pagination params are respected."""
    wallet = await _ensure_wallet(db, test_user, balance=10000.0)
    for _ in range(5):
        await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 100.0)
    resp = await client.get(
        "/api/v1/wallet/history?skip=0&limit=3",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 3


@pytest.mark.asyncio
async def test_get_transaction_history_unauthenticated(client: AsyncClient):
    """History without auth returns 401."""
    resp = await client.get("/api/v1/wallet/history")
    assert resp.status_code == 401


# ===========================================================================
# GET /wallet/balance  (lines 275-276)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_wallet_balance_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get wallet balance snapshot — covers lines 275-276."""
    await _ensure_wallet(db, test_user, balance=3500.0)
    resp = await client.get("/api/v1/wallet/balance", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data


@pytest.mark.asyncio
async def test_get_wallet_balance_unauthenticated(client: AsyncClient):
    """Balance without auth returns 401."""
    resp = await client.get("/api/v1/wallet/balance")
    assert resp.status_code == 401


# ===========================================================================
# PUT /wallet/freeze  (lines 289-296)
# ===========================================================================

@pytest.mark.asyncio
async def test_freeze_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Freeze own wallet — covers lines 289-296."""
    await _ensure_wallet(db, test_user)
    resp = await client.put("/api/v1/wallet/freeze", headers=auth_headers(test_user))
    assert resp.status_code == 200
    assert "frozen" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_freeze_wallet_unauthenticated(client: AsyncClient):
    """Freeze wallet without auth returns 401."""
    resp = await client.put("/api/v1/wallet/freeze")
    assert resp.status_code == 401


# ===========================================================================
# PUT /wallet/unfreeze  (lines 308-315)
# ===========================================================================

@pytest.mark.asyncio
async def test_unfreeze_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Unfreeze own wallet — covers lines 308-315."""
    await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.put("/api/v1/wallet/unfreeze", headers=auth_headers(test_user))
    assert resp.status_code == 200
    assert "unfrozen" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_unfreeze_wallet_unauthenticated(client: AsyncClient):
    """Unfreeze wallet without auth returns 401."""
    resp = await client.put("/api/v1/wallet/unfreeze")
    assert resp.status_code == 401


# ===========================================================================
# POST /wallet/admin/{wallet_id}/freeze  (lines 327-338)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_freeze_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin freeze wallet by ID — covers lines 327-338."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/freeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "frozen" in data["message"].lower()
    assert str(wallet.id) == data["wallet_id"]


@pytest.mark.asyncio
async def test_admin_freeze_wallet_not_found(client: AsyncClient, admin_user: User):
    """Admin freeze non-existent wallet returns 404 — covers lines 330-331."""
    resp = await client.post(
        f"/api/v1/wallet/admin/{uuid.uuid4()}/freeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_admin_freeze_wallet_non_admin(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Non-admin cannot freeze wallet — returns 403."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/freeze",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_freeze_wallet_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Admin freeze without auth returns 401."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(f"/api/v1/wallet/admin/{wallet.id}/freeze")
    assert resp.status_code == 401


# ===========================================================================
# POST /wallet/admin/{wallet_id}/unfreeze  (lines 348-359)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_unfreeze_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin unfreeze wallet by ID — covers lines 348-359."""
    wallet = await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/unfreeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "unfrozen" in data["message"].lower()


@pytest.mark.asyncio
async def test_admin_unfreeze_wallet_not_found(client: AsyncClient, admin_user: User):
    """Admin unfreeze non-existent wallet returns 404 — covers lines 351-352."""
    resp = await client.post(
        f"/api/v1/wallet/admin/{uuid.uuid4()}/unfreeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_admin_unfreeze_wallet_non_admin(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Non-admin cannot unfreeze wallet — returns 403."""
    wallet = await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/unfreeze",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


# ===========================================================================
# GET /wallet/admin/users/{user_id}  (lines 369-372)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_get_user_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin get user wallet — covers lines 369-372."""
    await _ensure_wallet(db, test_user, balance=2500.0)
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data


@pytest.mark.asyncio
async def test_admin_get_user_wallet_non_admin(client: AsyncClient, test_user: User, test_user2: User):
    """Non-admin cannot access admin user wallet — returns 403."""
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_get_user_wallet_unauthenticated(client: AsyncClient, test_user: User):
    """Admin wallet without auth returns 401."""
    resp = await client.get(f"/api/v1/wallet/admin/users/{test_user.id}")
    assert resp.status_code == 401


# ===========================================================================
# GET /wallet/admin/users/{user_id}/history  (lines 385-396)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_get_user_wallet_history_success(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin get user wallet history — covers lines 385-396."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 500.0)
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}/history",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_admin_get_user_wallet_history_filter(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin get history with type filter — covers lines 385-396."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.PAYMENT, 100.0)
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}/history?transaction_type=payment",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_admin_get_user_wallet_history_non_admin(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Non-admin cannot access admin history — returns 403."""
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}/history",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


# ===========================================================================
# POST /wallet/admin/adjust  (lines 417-429)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_adjust_wallet_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin adjust wallet balance — covers lines 417-429."""
    wallet = await _ensure_wallet(db, test_user, balance=1000.0)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 500.0, "reason": "Bonus credit"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "new_balance" in data
    assert data["new_balance"] == 1500.0


@pytest.mark.asyncio
async def test_admin_adjust_wallet_negative_amount(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin adjust with negative amount reduces balance."""
    wallet = await _ensure_wallet(db, test_user, balance=1000.0)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": -200.0, "reason": "Correction"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["new_balance"] == 800.0


@pytest.mark.asyncio
async def test_admin_adjust_wallet_not_found(client: AsyncClient, admin_user: User):
    """Admin adjust non-existent wallet returns 404 — covers lines 425-426."""
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(uuid.uuid4()), "amount": 100.0, "reason": "Test"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_admin_adjust_wallet_invalid_uuid(client: AsyncClient, admin_user: User):
    """Admin adjust with invalid UUID returns 400 — covers lines 420-421."""
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": "not-a-uuid", "amount": 100.0, "reason": "Test"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 400
    assert "invalid" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_admin_adjust_wallet_non_admin(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Non-admin cannot adjust wallet — returns 403."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 100.0, "reason": "Test"},
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_adjust_wallet_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Admin adjust without auth returns 401."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 100.0, "reason": "Test"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_adjust_wallet_missing_reason(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin adjust with missing reason returns 422."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 100.0},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 422
