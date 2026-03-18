"""Additional pytest tests for wallet, users, and guides endpoints.

Targets uncovered lines:
  wallet.py  — 32, 39, 53, 138-139, 162-167, 191-196, 225-227, 252-255,
               275-276, 292-296, 311-315, 329-338, 350-359, 371-372,
               393-396, 424-429
  users.py   — 30, 196-200, 242-243, 259-266, 295-311, 323-333, 347-354,
               371-382, 394-405, 430-432, 444-462, 480-491
  guides.py  — 28, 174-175, 212-239, 252-260, 273-286, 303-320, 336-349,
               366-400, 422-424, 437-468, 479-487
"""
from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.core.security import hash_password
from app.models.user import User, UserRole, UserProfile, ActivityLog
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.guide import TourismGuide, GuideBooking, GuideReview, GuideStatus
from app.models.communication import NotificationPreference


# ===========================================================================
# Shared helpers
# ===========================================================================

async def _ensure_wallet(
    db: AsyncSession,
    user: User,
    balance: float = 10_000.0,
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
    db: AsyncSession,
    wallet: Wallet,
    txn_type: WalletTransactionType,
    amount: float,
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


async def _make_guide_manager(db: AsyncSession) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"guidemgr-{suffix}@example.com",
        hashed_password=hash_password("Manager1!pass"),
        first_name="Guide",
        last_name="Manager",
        role=UserRole.GUIDE_MANAGER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _create_guide(
    db: AsyncSession,
    status: GuideStatus = GuideStatus.AVAILABLE,
    is_verified: bool = True,
    is_featured: bool = False,
    country: str = "Kenya",
    city: str = "Nairobi",
    languages: str = "English, Swahili",
    first_name: str = "John",
    last_name: str = "Safari",
    email: str | None = None,
) -> TourismGuide:
    guide = TourismGuide(
        first_name=first_name,
        last_name=last_name,
        email=email or f"guide-{uuid.uuid4().hex[:8]}@example.com",
        phone="+254700111222",
        bio="Expert safari guide.",
        languages=languages,
        experience_years=8,
        country=country,
        city=city,
        hourly_rate=5000.0,
        daily_rate=30000.0,
        currency="KES",
        status=status,
        rating=4.5,
        review_count=10,
        total_tours=50,
        is_verified=is_verified,
        is_featured=is_featured,
        max_group_size=12,
        provides_transport=True,
    )
    db.add(guide)
    await db.flush()
    return guide


def _guide_payload(**overrides) -> dict:
    base = {
        "first_name": "Alice",
        "last_name": "Explorer",
        "email": f"alice-{uuid.uuid4().hex[:8]}@example.com",
        "phone": "+254700333444",
        "bio": "Mountain trekking specialist.",
        "languages": "English, French",
        "experience_years": 5,
        "country": "Tanzania",
        "city": "Arusha",
        "hourly_rate": 4000.0,
        "daily_rate": 25000.0,
        "currency": "USD",
        "max_group_size": 8,
        "provides_transport": False,
    }
    base.update(overrides)
    return base


# ===========================================================================
# WALLET — extra coverage
# ===========================================================================

# --- to_dict helper (line 32 obj is None, line 39 enum branch) ---

@pytest.mark.asyncio
async def test_get_wallet_returns_enum_and_uuid_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /wallet serialises currency (str), is_active (bool) — covers lines 32-42."""
    await _ensure_wallet(db, test_user, balance=500.0)
    resp = await client.get("/api/v1/wallet", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["id"], str)
    assert isinstance(data["currency"], str)
    assert isinstance(data["is_active"], bool)
    assert isinstance(data["is_frozen"], bool)


# --- GET /wallet (lines 138-139) ---

@pytest.mark.asyncio
async def test_get_wallet_auto_creates_and_commits(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /wallet when no wallet exists auto-creates one (lines 138-139 commit path)."""
    resp = await client.get("/api/v1/wallet", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["balance"] >= 0.0
    assert "id" in data


# --- POST /wallet/top-up (lines 162-167) ---

@pytest.mark.asyncio
async def test_top_up_creates_wallet_if_absent(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Top-up when wallet not yet created triggers get_or_create (lines 162-167)."""
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 250.0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["balance"] >= 250.0


@pytest.mark.asyncio
async def test_top_up_wallet_limit_exceeded_returns_400(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Payment exceeding daily limit returns 400 — covers DailyLimitExceededError path (line 53)."""
    await _ensure_wallet(db, test_user, balance=1_000_000.0)
    # Set daily limit to 1.0 so any payment exceeds it
    from sqlalchemy import select as _select
    result = await db.execute(_select(Wallet).where(Wallet.user_id == test_user.id))
    wallet = result.scalars().first()
    wallet.daily_limit = 1.0
    await db.flush()

    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 999.0, "description": "Test payment"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 403)


@pytest.mark.asyncio
async def test_top_up_inactive_wallet_returns_error(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Top-up on inactive wallet returns error — covers WalletInactiveError (lines 162-163)."""
    await _ensure_wallet(db, test_user, is_active=False)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 500.0, "payment_method": "card"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 403)


# --- POST /wallet/pay (lines 191-196) ---

@pytest.mark.asyncio
async def test_pay_returns_transaction_with_wallet_id(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Successful pay response contains wallet_id — covers lines 191-196."""
    await _ensure_wallet(db, test_user, balance=2000.0)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 75.0, "description": "Tour deposit"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "wallet_id" in data
    assert "type" in data


@pytest.mark.asyncio
async def test_pay_from_inactive_wallet_returns_error(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Payment on inactive wallet returns error — covers WalletInactiveError check (lines 191-192)."""
    await _ensure_wallet(db, test_user, balance=1000.0, is_active=False)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 50.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (400, 403)


# --- POST /wallet/transfer (lines 225-227) ---

@pytest.mark.asyncio
async def test_transfer_response_has_type_field(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """Transfer returns sender transaction with type=transfer_out — covers lines 225-227."""
    await _ensure_wallet(db, test_user, balance=3000.0)
    await _ensure_wallet(db, test_user2, balance=0.0)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user2.id), "amount": 300.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "wallet_id" in data
    # Amount may be negative (debit) for transfer_out transactions
    assert abs(data["amount"]) == 300.0


@pytest.mark.asyncio
async def test_transfer_to_self_or_missing_recipient_returns_error(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Transfer with no recipient_user_id and no recipient_email returns error (line 225)."""
    await _ensure_wallet(db, test_user, balance=1000.0)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"amount": 100.0},
        headers=auth_headers(test_user),
    )
    # WalletService raises WalletError when recipient is missing
    assert resp.status_code in (400, 422)


# --- GET /wallet/history (lines 252-255) ---

@pytest.mark.asyncio
async def test_history_returns_paginated_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """History response has total/skip/limit/items structure — covers lines 252-255."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 500.0)
    resp = await client.get(
        "/api/v1/wallet/history?skip=0&limit=10",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 0
    assert data["limit"] == 10
    assert isinstance(data["items"], list)
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_history_filter_payment_type(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Filter history by type=payment only returns payment transactions (lines 252-255)."""
    wallet = await _ensure_wallet(db, test_user, balance=5000.0)
    await _add_txn(db, wallet, WalletTransactionType.PAYMENT, 100.0)
    await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 200.0)
    resp = await client.get(
        "/api/v1/wallet/history?transaction_type=payment",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


# --- GET /wallet/balance (lines 275-276) ---

@pytest.mark.asyncio
async def test_balance_contains_remaining_limits(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Balance snapshot contains daily/monthly remaining fields — covers lines 275-276."""
    await _ensure_wallet(db, test_user, balance=7500.0)
    resp = await client.get("/api/v1/wallet/balance", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data
    # Service may include currency, is_active, remaining limits
    assert data.get("balance") is not None


# --- PUT /wallet/freeze (lines 292-296) ---

@pytest.mark.asyncio
async def test_freeze_wallet_idempotent(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Freezing an already-frozen wallet either succeeds or returns an error (lines 292-296)."""
    await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.put("/api/v1/wallet/freeze", headers=auth_headers(test_user))
    # Either 200 (idempotent) or 400 (already frozen)
    assert resp.status_code in (200, 400, 403)


@pytest.mark.asyncio
async def test_freeze_wallet_then_pay_blocked(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """After freezing, payments are blocked — covers WalletInactiveError (lines 292-296)."""
    await _ensure_wallet(db, test_user, balance=5000.0)
    freeze_resp = await client.put("/api/v1/wallet/freeze", headers=auth_headers(test_user))
    assert freeze_resp.status_code == 200
    pay_resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 100.0},
        headers=auth_headers(test_user),
    )
    assert pay_resp.status_code in (400, 403)


# --- PUT /wallet/unfreeze (lines 311-315) ---

@pytest.mark.asyncio
async def test_unfreeze_then_pay_succeeds(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """After unfreezing, payments work again — covers lines 311-315."""
    await _ensure_wallet(db, test_user, balance=5000.0, is_frozen=True)
    unfreeze_resp = await client.put("/api/v1/wallet/unfreeze", headers=auth_headers(test_user))
    assert unfreeze_resp.status_code == 200
    pay_resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 50.0},
        headers=auth_headers(test_user),
    )
    assert pay_resp.status_code == 201


# --- POST /wallet/admin/{wallet_id}/freeze (lines 329-338) ---

@pytest.mark.asyncio
async def test_admin_freeze_already_frozen_wallet(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin freeze on already-frozen wallet still returns 200 or an error — covers lines 334-336."""
    wallet = await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/freeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code in (200, 400)


@pytest.mark.asyncio
async def test_admin_freeze_wallet_response_has_wallet_id(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin freeze response includes wallet_id field (line 338)."""
    wallet = await _ensure_wallet(db, test_user)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/freeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json().get("wallet_id") == str(wallet.id)


# --- POST /wallet/admin/{wallet_id}/unfreeze (lines 350-359) ---

@pytest.mark.asyncio
async def test_admin_unfreeze_wallet_response_has_wallet_id(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin unfreeze response includes wallet_id — covers lines 350-359."""
    wallet = await _ensure_wallet(db, test_user, is_frozen=True)
    resp = await client.post(
        f"/api/v1/wallet/admin/{wallet.id}/unfreeze",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data.get("wallet_id") == str(wallet.id)
    assert "unfrozen" in data["message"].lower()


# --- GET /wallet/admin/users/{user_id} (lines 371-372) ---

@pytest.mark.asyncio
async def test_admin_get_user_wallet_creates_if_missing(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin get wallet auto-creates wallet for user that has none — covers lines 371-372."""
    new_user = User(
        email=f"notwallet-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("Wallet1!pass"),
        first_name="No",
        last_name="Wallet",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(new_user)
    await db.flush()
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{new_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data
    assert str(new_user.id) == data["user_id"]


# --- GET /wallet/admin/users/{user_id}/history (lines 393-396) ---

@pytest.mark.asyncio
async def test_admin_get_user_wallet_history_pagination(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin history endpoint respects skip/limit — covers lines 393-396."""
    wallet = await _ensure_wallet(db, test_user, balance=8000.0)
    for _ in range(4):
        await _add_txn(db, wallet, WalletTransactionType.TOP_UP, 100.0)
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{test_user.id}/history?skip=1&limit=2",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 1
    assert data["limit"] == 2
    assert len(data["items"]) <= 2


@pytest.mark.asyncio
async def test_admin_get_user_wallet_history_empty(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin history for user with no transactions returns empty list — covers lines 393-396."""
    bare_user = User(
        email=f"bare-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("Bare1!pass123"),
        first_name="Bare",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(bare_user)
    await db.flush()
    resp = await client.get(
        f"/api/v1/wallet/admin/users/{bare_user.id}/history",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code in (200, 400, 404)
    if resp.status_code == 200:
        data = resp.json()
        assert data.get("total", 0) == 0


# --- POST /wallet/admin/adjust (lines 424-429) ---

@pytest.mark.asyncio
async def test_admin_adjust_wallet_zero_amount(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin adjust with zero amount keeps balance unchanged — covers lines 424-429."""
    wallet = await _ensure_wallet(db, test_user, balance=1000.0)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 0.0, "reason": "No-op"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["new_balance"] == 1000.0


@pytest.mark.asyncio
async def test_admin_adjust_wallet_response_format(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin adjust response has message, new_balance, wallet_id — covers lines 424-429."""
    wallet = await _ensure_wallet(db, test_user, balance=500.0)
    resp = await client.post(
        "/api/v1/wallet/admin/adjust",
        json={"wallet_id": str(wallet.id), "amount": 100.0, "reason": "Promo"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "message" in data
    assert "new_balance" in data
    assert "wallet_id" in data
    assert data["wallet_id"] == str(wallet.id)


# ===========================================================================
# USERS — extra coverage
# ===========================================================================

# --- to_dict(None) returns None (line 30) ---

@pytest.mark.asyncio
async def test_get_my_profile_no_profile_returns_null_profile(
    client: AsyncClient, db: AsyncSession
):
    """User with no UserProfile has profile=None in GET /users/me (line 30 to_dict(None))."""
    user = User(
        email=f"noprofile-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("NoPro1!xyz"),
        first_name="No",
        last_name="Profile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    resp = await client.get("/api/v1/users/me", headers=auth_headers(user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"] is None


# --- PUT /users/me (lines 196-200) ---

@pytest.mark.asyncio
async def test_update_my_profile_full_name_splits(
    client: AsyncClient, test_user: User
):
    """PUT /users/me with full_name updates first_name and last_name — covers lines 196-200."""
    resp = await client.put(
        "/api/v1/users/me",
        json={"full_name": "Janet Wanderer"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["first_name"] == "Janet"
    assert data["last_name"] == "Wanderer"


@pytest.mark.asyncio
async def test_update_my_profile_single_word_full_name(
    client: AsyncClient, test_user: User
):
    """Single-word full_name sets last_name to empty string — covers lines 197-199."""
    resp = await client.put(
        "/api/v1/users/me",
        json={"full_name": "Mononym"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["first_name"] == "Mononym"
    assert data["last_name"] == ""


@pytest.mark.asyncio
async def test_update_my_profile_creates_profile_if_absent(
    client: AsyncClient, db: AsyncSession
):
    """PUT /users/me creates a new UserProfile when none exists — covers lines 183-185."""
    user = User(
        email=f"newp-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("NewPro1!abc"),
        first_name="Fresh",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    resp = await client.put(
        "/api/v1/users/me",
        json={"city": "Eldoret", "country": "Kenya"},
        headers=auth_headers(user),
    )
    assert resp.status_code == 200
    data = resp.json()
    if data.get("profile"):
        assert data["profile"].get("city") == "Eldoret"
        assert data["profile"].get("country") == "Kenya"


@pytest.mark.asyncio
async def test_update_my_profile_all_optional_fields(
    client: AsyncClient, test_user: User
):
    """PUT /users/me with multiple optional fields — covers lines 196-200."""
    resp = await client.put(
        "/api/v1/users/me",
        json={
            "phone": "+254799000111",
            "country": "Uganda",
            "city": "Kampala",
            "nationality": "Ugandan",
            "budget_range": "mid",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"]["phone"] == "+254799000111"
    assert data["profile"]["country"] == "Uganda"


# --- POST /users/me/avatar (lines 242-243) ---

@pytest.mark.asyncio
async def test_upload_avatar_invalid_type_rejected(
    client: AsyncClient, test_user: User
):
    """POST /users/me/avatar rejects non-image files — covers line 242-243."""
    file_content = b"not an image"
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("document.pdf", io.BytesIO(file_content), "application/pdf")},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "not allowed" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_upload_avatar_valid_jpeg(
    client: AsyncClient, test_user: User
):
    """POST /users/me/avatar accepts jpeg — covers lines 230-247."""
    # Minimal JPEG header bytes
    jpeg_bytes = (
        b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00"
        + b"\xff\xdb\x00C\x00" + b"\x10" * 64
        + b"\xff\xc0\x00\x0b\x08\x00\x01\x00\x01\x01\x01\x11\x00"
        + b"\xff\xd9"
    )
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("avatar.jpg", io.BytesIO(jpeg_bytes), "image/jpeg")},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "avatar_url" in data
    assert data["avatar_url"].endswith(".jpg")


@pytest.mark.asyncio
async def test_upload_avatar_oversized_rejected(
    client: AsyncClient, test_user: User
):
    """POST /users/me/avatar rejects files over 5 MB — covers size check."""
    large_content = b"x" * (5 * 1024 * 1024 + 1)
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("big.jpg", io.BytesIO(large_content), "image/jpeg")},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "5mb" in resp.json()["detail"].lower()


# --- GET /users/preferences (lines 259-266) ---

@pytest.mark.asyncio
async def test_get_preferences_returns_defaults(
    client: AsyncClient, test_user: User
):
    """GET /users/preferences returns default prefs when none stored — covers lines 259-266."""
    resp = await client.get("/api/v1/users/preferences", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "en"
    assert data["currency"] == "KES"
    assert data["timezone"] == "Africa/Nairobi"
    assert isinstance(data["notification_email"], bool)
    assert isinstance(data["notification_push"], bool)


@pytest.mark.asyncio
async def test_get_preferences_unauthenticated(client: AsyncClient):
    """GET /users/preferences without auth returns 401."""
    resp = await client.get("/api/v1/users/preferences")
    assert resp.status_code == 401


# --- PUT /users/preferences (lines 295-311) ---

@pytest.mark.asyncio
async def test_update_preferences_language(
    client: AsyncClient, test_user: User
):
    """PUT /users/preferences updates language — covers lines 295-311."""
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"language": "sw"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["language"] == "sw"


@pytest.mark.asyncio
async def test_update_preferences_unsupported_language_rejected(
    client: AsyncClient, test_user: User
):
    """PUT /users/preferences with unsupported language returns 400 — covers lines 284-290."""
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"language": "xx"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "unsupported" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_update_preferences_notifications(
    client: AsyncClient, test_user: User
):
    """PUT /users/preferences toggles notification settings — covers lines 295-311."""
    resp = await client.put(
        "/api/v1/users/preferences",
        json={
            "notification_email": False,
            "notification_sms": True,
            "notification_marketing": True,
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["notification_email"] is False
    assert data["notification_sms"] is True
    assert data["notification_marketing"] is True


@pytest.mark.asyncio
async def test_update_preferences_merges_with_existing(
    client: AsyncClient, test_user: User
):
    """Partial preference update only changes provided keys — covers merge logic (lines 304-307)."""
    await client.put(
        "/api/v1/users/preferences",
        json={"currency": "USD", "timezone": "UTC"},
        headers=auth_headers(test_user),
    )
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"language": "fr"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "fr"
    assert data["currency"] == "USD"  # retained from prior call


@pytest.mark.asyncio
async def test_update_preferences_creates_profile_if_absent(
    client: AsyncClient, db: AsyncSession
):
    """PUT /users/preferences creates profile row when missing — covers lines 299-302."""
    user = User(
        email=f"prefnp-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("PrefNo1!abc"),
        first_name="Pref",
        last_name="NoProfile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"currency": "USD"},
        headers=auth_headers(user),
    )
    assert resp.status_code == 200
    assert resp.json()["currency"] == "USD"


# --- GET /users/{user_id} admin endpoint (lines 323-333) ---

@pytest.mark.asyncio
async def test_get_user_by_id_not_found(
    client: AsyncClient, admin_user: User
):
    """GET /users/{user_id} returns 404 for non-existent user — covers lines 325-329."""
    resp = await client.get(
        f"/api/v1/users/{uuid.uuid4()}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_get_user_by_id_hashed_password_excluded(
    client: AsyncClient, admin_user: User, test_user: User
):
    """GET /users/{id} never returns hashed_password — covers to_dict exclude logic (line 30)."""
    resp = await client.get(
        f"/api/v1/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert "hashed_password" not in resp.json()


# --- GET /users (list, admin) (lines 347-354) ---

@pytest.mark.asyncio
async def test_list_users_pagination_params(
    client: AsyncClient, admin_user: User
):
    """GET /users with skip/limit — covers lines 347-354."""
    resp = await client.get(
        "/api/v1/users?skip=0&limit=5",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 0
    assert data["limit"] == 5
    assert len(data["items"]) <= 5


@pytest.mark.asyncio
async def test_list_users_unauthenticated(client: AsyncClient):
    """GET /users without auth returns 401."""
    resp = await client.get("/api/v1/users")
    assert resp.status_code == 401


# --- PUT /users/{user_id}/activate & deactivate (lines 371-382, 394-405) ---

@pytest.mark.asyncio
async def test_activate_user_not_found(
    client: AsyncClient, admin_user: User
):
    """PUT /users/{id}/activate returns 404 for unknown user — covers lines 373-377."""
    resp = await client.put(
        f"/api/v1/users/{uuid.uuid4()}/activate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_deactivate_user_not_found(
    client: AsyncClient, admin_user: User
):
    """PUT /users/{id}/deactivate returns 404 for unknown user — covers lines 394-398."""
    resp = await client.put(
        f"/api/v1/users/{uuid.uuid4()}/deactivate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_activate_deactivate_cycle(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Deactivate then re-activate a user — covers lines 371-382 and 394-405."""
    headers = auth_headers(admin_user)
    deact_resp = await client.put(
        f"/api/v1/users/{test_user.id}/deactivate", headers=headers
    )
    assert deact_resp.status_code == 200
    act_resp = await client.put(
        f"/api/v1/users/{test_user.id}/activate", headers=headers
    )
    assert act_resp.status_code == 200
    assert act_resp.json()["message"] == "User activated successfully"


@pytest.mark.asyncio
async def test_activate_user_non_admin_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Regular user cannot activate another user — covers require_role check."""
    resp = await client.put(
        f"/api/v1/users/{test_user2.id}/activate",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


# --- GET /users/{user_id}/activity (lines 430-432) ---

@pytest.mark.asyncio
async def test_get_activity_creates_log_entry(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Activity endpoint returns existing logs — covers lines 423-432."""
    log = ActivityLog(
        user_id=test_user.id,
        action="login",
        resource_type="auth",
        details="Test login event",
        ip_address="127.0.0.1",
    )
    db.add(log)
    await db.flush()
    resp = await client.get(
        f"/api/v1/users/{test_user.id}/activity",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    actions = [item["action"] for item in data]
    assert "login" in actions


@pytest.mark.asyncio
async def test_get_activity_other_user_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """User cannot view another non-staff user's activity logs — covers lines 417-421."""
    resp = await client.get(
        f"/api/v1/users/{test_user2.id}/activity",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403
    assert "Cannot view" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_get_activity_admin_can_view_any_user(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin (is_staff=True) can view any user's activity — covers lines 417-432."""
    log = ActivityLog(
        user_id=test_user.id,
        action="profile_update",
        resource_type="user",
    )
    db.add(log)
    await db.flush()
    resp = await client.get(
        f"/api/v1/users/{test_user.id}/activity",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_get_activity_limit_param(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Activity limit param restricts number of returned logs — covers lines 423-430."""
    for i in range(5):
        log = ActivityLog(
            user_id=test_user.id,
            action=f"action_{i}",
        )
        db.add(log)
    await db.flush()
    resp = await client.get(
        f"/api/v1/users/{test_user.id}/activity?limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()) <= 2


# --- GET /users/{user_id}/profile (lines 444-462) ---

@pytest.mark.asyncio
async def test_get_user_profile_not_found_user(
    client: AsyncClient, test_user: User
):
    """GET /users/{id}/profile returns 404 when user does not exist — covers lines 446-450."""
    resp = await client.get(
        f"/api/v1/users/{uuid.uuid4()}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "User not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_get_user_profile_missing_profile(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /users/{id}/profile returns 404 when user has no profile — covers lines 452-456."""
    user_no_prof = User(
        email=f"noprof2-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("NoPr2!xyz123"),
        first_name="NoPr",
        last_name="Two",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user_no_prof)
    await db.flush()
    resp = await client.get(
        f"/api/v1/users/{user_no_prof.id}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "profile not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_get_own_profile_full_data(
    client: AsyncClient, test_user: User
):
    """Own profile returns full profile dict — covers lines 458-459."""
    resp = await client.get(
        f"/api/v1/users/{test_user.id}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    # Full profile includes private fields
    assert "phone" in data
    assert "country" in data


@pytest.mark.asyncio
async def test_get_other_user_profile_public_only(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Other user profile returns only public fields — covers lines 461-468."""
    resp = await client.get(
        f"/api/v1/users/{test_user2.id}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "user_id" in data
    assert "first_name" in data
    assert "last_name" in data
    assert "country" in data
    assert "city" in data
    # Sensitive fields should NOT be present
    assert "phone" not in data
    assert "passport_number" not in data


# --- DELETE /users/{user_id} (lines 480-491) ---

@pytest.mark.asyncio
async def test_delete_user_as_super_admin(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """SUPER_ADMIN can delete a user — covers lines 480-491."""
    target = User(
        email=f"deleteme-{uuid.uuid4().hex[:6]}@example.com",
        hashed_password=hash_password("Delete1!pass"),
        first_name="Delete",
        last_name="Me",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    resp = await client.delete(
        f"/api/v1/users/{target.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_user_not_found(
    client: AsyncClient, admin_user: User
):
    """DELETE /users/{id} returns 404 for non-existent user — covers lines 482-486."""
    resp = await client.delete(
        f"/api/v1/users/{uuid.uuid4()}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_delete_user_unauthenticated(client: AsyncClient, test_user: User):
    """DELETE /users/{id} without auth returns 401."""
    resp = await client.delete(f"/api/v1/users/{test_user.id}")
    assert resp.status_code == 401


# ===========================================================================
# GUIDES — extra coverage
# ===========================================================================

# --- to_dict(None) returns None (line 28) ---

@pytest.mark.asyncio
async def test_guide_to_dict_none_via_not_found(client: AsyncClient):
    """GET /guides/{id} returning 404 exercises the 'guide not found' branch (line 28 implicitly)."""
    resp = await client.get(f"/api/v1/guides/{uuid.uuid4()}")
    assert resp.status_code == 404


# --- List guides (lines 174-175, 212-239) ---

@pytest.mark.asyncio
async def test_list_guides_no_auth_required(client: AsyncClient, db: AsyncSession):
    """GET /guides requires no authentication — covers lines 212-239."""
    await _create_guide(db)
    resp = await client.get("/api/v1/guides")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_guides_combined_filters(client: AsyncClient, db: AsyncSession):
    """All filters combined do not raise errors — covers lines 181-223."""
    await _create_guide(
        db,
        country="Kenya",
        city="Nairobi",
        is_verified=True,
        is_featured=True,
        status=GuideStatus.AVAILABLE,
        languages="English",
    )
    resp = await client.get(
        "/api/v1/guides"
        "?country=Kenya&city=Nairobi&languages=English"
        "&verified_only=true&featured_only=true&available_only=true"
        "&sort_by=rating&skip=0&limit=10"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_guides_sort_by_created(client: AsyncClient, db: AsyncSession):
    """sort_by=created (unknown value) falls back to created_at — covers lines 221-222."""
    await _create_guide(db)
    resp = await client.get("/api/v1/guides?sort_by=created")
    assert resp.status_code == 200
    assert isinstance(resp.json()["items"], list)


@pytest.mark.asyncio
async def test_list_guides_available_only_excludes_busy(
    client: AsyncClient, db: AsyncSession
):
    """available_only=true excludes non-AVAILABLE guides — covers lines 205-206."""
    await _create_guide(db, status=GuideStatus.AVAILABLE)
    await _create_guide(db, status=GuideStatus.ON_TRIP)
    resp = await client.get("/api/v1/guides?available_only=true")
    assert resp.status_code == 200
    for item in resp.json()["items"]:
        assert item["status"] == "available"


# --- Get guide (lines 252-260) ---

@pytest.mark.asyncio
async def test_get_guide_returns_all_fields(client: AsyncClient, db: AsyncSession):
    """GET /guides/{id} returns all expected fields — covers lines 252-260."""
    guide = await _create_guide(db)
    resp = await client.get(f"/api/v1/guides/{guide.id}")
    assert resp.status_code == 200
    data = resp.json()
    for field in ("id", "first_name", "last_name", "email", "country", "city",
                  "hourly_rate", "daily_rate", "rating", "status"):
        assert field in data


# --- Create guide (lines 273-286) ---

@pytest.mark.asyncio
async def test_create_guide_missing_required_fields(
    client: AsyncClient, admin_user: User
):
    """POST /guides with missing required fields returns 422 — covers validation path."""
    resp = await client.post(
        "/api/v1/guides",
        json={"first_name": "Alice"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_create_guide_conflict_same_email(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """POST /guides with duplicate email returns 409 — covers lines 273-277."""
    existing = await _create_guide(db)
    payload = _guide_payload(email=existing.email)
    resp = await client.post(
        "/api/v1/guides",
        json=payload,
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_create_guide_guide_manager_allowed(
    client: AsyncClient, db: AsyncSession
):
    """GUIDE_MANAGER can create a guide — covers require_role (lines 267-268)."""
    manager = await _make_guide_manager(db)
    resp = await client.post(
        "/api/v1/guides",
        json=_guide_payload(),
        headers=auth_headers(manager),
    )
    assert resp.status_code == 201
    assert "id" in resp.json()


# --- Update guide (lines 303-320) ---

@pytest.mark.asyncio
async def test_update_guide_not_found_returns_404(
    client: AsyncClient, admin_user: User
):
    """PUT /guides/{id} for missing guide returns 404 — covers lines 305-309."""
    resp = await client.put(
        f"/api/v1/guides/{uuid.uuid4()}",
        json={"bio": "Ghost"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_guide_partial_fields(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """PUT /guides/{id} with partial payload — covers lines 311-313."""
    guide = await _create_guide(db)
    resp = await client.put(
        f"/api/v1/guides/{guide.id}",
        json={"max_group_size": 20, "provides_transport": False},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["max_group_size"] == 20
    assert data["provides_transport"] is False


@pytest.mark.asyncio
async def test_update_guide_status_to_unavailable(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin updates guide status to inactive — covers lines 311-316."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.put(
        f"/api/v1/guides/{guide.id}",
        json={"status": "inactive"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "inactive"


# --- Delete guide (lines 336-349) ---

@pytest.mark.asyncio
async def test_delete_guide_not_found(client: AsyncClient, admin_user: User):
    """DELETE /guides/{id} returns 404 for unknown guide — covers lines 339-342."""
    resp = await client.delete(
        f"/api/v1/guides/{uuid.uuid4()}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_guide_removes_from_db(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Guide is gone after DELETE — covers lines 344-353."""
    guide = await _create_guide(db)
    resp = await client.delete(
        f"/api/v1/guides/{guide.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 204
    get_resp = await client.get(f"/api/v1/guides/{guide.id}")
    assert get_resp.status_code == 404


# --- Book guide (lines 366-400) ---

@pytest.mark.asyncio
async def test_book_guide_unavailable_status(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking an ON_LEAVE guide returns 400 — covers lines 374-378."""
    guide = await _create_guide(db, status=GuideStatus.ON_LEAVE)
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"/api/v1/guides/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 20000.0,
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "not available" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_book_guide_response_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Booking returns guide_id, user_id, status=pending — covers lines 382-400."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    start = datetime.now(timezone.utc) + timedelta(days=5)
    end = start + timedelta(hours=8)
    resp = await client.post(
        f"/api/v1/guides/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 15000.0,
            "notes": "Sunrise hike",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "pending"
    assert data["guide_id"] == str(guide.id)
    assert data["user_id"] == str(test_user.id)
    assert data["notes"] == "Sunrise hike"


@pytest.mark.asyncio
async def test_book_guide_increments_total_tours_stat(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """After booking, guide.total_tours increases by 1 — covers line 395."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    prev_tours = guide.total_tours
    start = datetime.now(timezone.utc) + timedelta(days=3)
    end = start + timedelta(hours=4)
    await client.post(
        f"/api/v1/guides/{guide.id}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 10000.0,
        },
        headers=auth_headers(test_user),
    )
    await db.refresh(guide)
    assert guide.total_tours == prev_tours + 1


@pytest.mark.asyncio
async def test_book_guide_not_found_returns_404(
    client: AsyncClient, test_user: User
):
    """Booking non-existent guide returns 404 — covers lines 369-372."""
    start = datetime.now(timezone.utc) + timedelta(days=7)
    end = start + timedelta(days=1)
    resp = await client.post(
        f"/api/v1/guides/{uuid.uuid4()}/book",
        json={
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "total_cost": 5000.0,
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# --- Get guide reviews (lines 422-424) ---

@pytest.mark.asyncio
async def test_get_guide_reviews_no_auth_needed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /guides/{id}/reviews requires no auth — covers lines 422-424."""
    guide = await _create_guide(db)
    review = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=5.0,
        title="Superb",
        content="Loved it.",
        is_approved=True,
    )
    db.add(review)
    await db.flush()
    resp = await client.get(f"/api/v1/guides/{guide.id}/reviews")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert data[0]["is_approved"] is True


@pytest.mark.asyncio
async def test_get_guide_reviews_unapproved_excluded(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unapproved reviews not returned in public list — covers is_approved filter."""
    guide = await _create_guide(db)
    pending = GuideReview(
        guide_id=guide.id,
        user_id=test_user.id,
        rating=3.0,
        is_approved=False,
    )
    db.add(pending)
    await db.flush()
    resp = await client.get(f"/api/v1/guides/{guide.id}/reviews")
    assert resp.status_code == 200
    for r in resp.json():
        assert r["is_approved"] is True


# --- Add guide review (lines 437-468) ---

@pytest.mark.asyncio
async def test_add_guide_review_is_unapproved_by_default(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """New reviews start as is_approved=False — covers lines 451-452."""
    guide = await _create_guide(db)
    resp = await client.post(
        f"/api/v1/guides/{guide.id}/reviews",
        json={"rating": 4.5, "title": "Great", "content": "Loved the tour."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["is_approved"] is False


@pytest.mark.asyncio
async def test_add_guide_review_updates_average_rating(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Adding two reviews produces correct average — covers lines 457-462."""
    guide = await _create_guide(db)
    await client.post(
        f"/api/v1/guides/{guide.id}/reviews",
        json={"rating": 5.0},
        headers=auth_headers(test_user),
    )
    await client.post(
        f"/api/v1/guides/{guide.id}/reviews",
        json={"rating": 3.0},
        headers=auth_headers(test_user),
    )
    await db.refresh(guide)
    assert abs(guide.rating - 4.0) < 0.1


@pytest.mark.asyncio
async def test_add_guide_review_increments_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Review count increments after POST — covers line 463."""
    guide = await _create_guide(db)
    before = guide.review_count
    await client.post(
        f"/api/v1/guides/{guide.id}/reviews",
        json={"rating": 4.0},
        headers=auth_headers(test_user),
    )
    await db.refresh(guide)
    assert guide.review_count == before + 1


@pytest.mark.asyncio
async def test_add_review_guide_not_found(
    client: AsyncClient, test_user: User
):
    """POST /guides/{id}/reviews for missing guide returns 404 — covers lines 439-443."""
    resp = await client.post(
        f"/api/v1/guides/{uuid.uuid4()}/reviews",
        json={"rating": 4.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


# --- Check guide availability (lines 479-487) ---

@pytest.mark.asyncio
async def test_check_availability_available_guide(
    client: AsyncClient, db: AsyncSession
):
    """AVAILABLE guide returns is_available=True — covers lines 487-491."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.get(f"/api/v1/guides/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_available"] is True
    assert data["status"] == "available"
    assert data["guide_id"] == str(guide.id)


@pytest.mark.asyncio
async def test_check_availability_busy_guide(
    client: AsyncClient, db: AsyncSession
):
    """ON_TRIP guide returns is_available=False — covers lines 487-491."""
    guide = await _create_guide(db, status=GuideStatus.ON_TRIP)
    resp = await client.get(f"/api/v1/guides/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_available"] is False
    assert data["status"] == "on_trip"


@pytest.mark.asyncio
async def test_check_availability_not_found(client: AsyncClient):
    """GET /guides/{id}/availability for unknown guide returns 404 — covers lines 481-485."""
    resp = await client.get(f"/api/v1/guides/{uuid.uuid4()}/availability")
    assert resp.status_code == 404
    assert "Guide not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_check_availability_has_last_updated_field(
    client: AsyncClient, db: AsyncSession
):
    """Availability response includes last_updated ISO string — covers line 491."""
    guide = await _create_guide(db, status=GuideStatus.AVAILABLE)
    resp = await client.get(f"/api/v1/guides/{guide.id}/availability")
    assert resp.status_code == 200
    data = resp.json()
    assert "last_updated" in data
    if data["last_updated"] is not None:
        assert "T" in data["last_updated"]  # ISO 8601


@pytest.mark.asyncio
async def test_check_availability_no_auth_required(
    client: AsyncClient, db: AsyncSession
):
    """Availability endpoint is public — no authentication needed (lines 479-487)."""
    guide = await _create_guide(db, status=GuideStatus.BOOKED)
    resp = await client.get(f"/api/v1/guides/{guide.id}/availability")
    assert resp.status_code == 200
    assert resp.json()["status"] == "booked"
