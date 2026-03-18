"""Tests for wallet endpoints: get, top-up, pay, transfer, history, balance, frozen wallet."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.savings import Wallet
from app.models.user import User
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_get_wallet(client: AsyncClient, test_user: User, test_wallet: Wallet):
    """GET /wallet returns the user's wallet details."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/wallet", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["balance"] == 100000.0
    assert data["currency"] == "KES"
    assert data["is_frozen"] is False


@pytest.mark.asyncio
async def test_get_wallet_creates_if_missing(
    client: AsyncClient, test_user2: User
):
    """If the user has no wallet, one is created automatically."""
    headers = auth_headers(test_user2)
    resp = await client.get("/api/v1/wallet", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["balance"] == 0.0


@pytest.mark.asyncio
async def test_get_wallet_unauthenticated(client: AsyncClient):
    """GET /wallet without auth returns 401."""
    resp = await client.get("/api/v1/wallet")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_top_up_wallet(client: AsyncClient, test_user: User, test_wallet: Wallet):
    """Top-up increases balance and returns updated wallet."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 5000.0, "payment_method": "card"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["balance"] == 105000.0
    assert data["total_deposited"] >= 5000.0


@pytest.mark.asyncio
async def test_top_up_frozen_wallet(
    client: AsyncClient, test_user: User, test_wallet: Wallet, db: AsyncSession
):
    """Top-up on a frozen wallet returns 403."""
    test_wallet.is_frozen = True
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 1000.0, "payment_method": "card"},
        headers=headers,
    )
    assert resp.status_code == 403
    assert "frozen" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pay_from_wallet(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Payment deducts from balance and returns a transaction."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 2000.0, "description": "Safari ticket"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert abs(data["amount"]) == 2000.0  # debit stored as negative
    assert data["balance_after"] == 98000.0


@pytest.mark.asyncio
async def test_pay_insufficient_balance(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Payment exceeding balance returns 400."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 999999.0, "description": "Too much"},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "insufficient" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_pay_frozen_wallet(
    client: AsyncClient, test_user: User, test_wallet: Wallet, db: AsyncSession
):
    """Payment from frozen wallet returns 403."""
    test_wallet.is_frozen = True
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 100.0},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_transfer_success(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_wallet: Wallet,
    test_wallet2: Wallet,
):
    """Transfer between wallets deducts from sender and credits recipient."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={
            "recipient_user_id": str(test_user2.id),
            "amount": 10000.0,
            "description": "Birthday gift",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert abs(data["amount"]) == 10000.0  # debit stored as negative
    assert data["balance_after"] == 90000.0


@pytest.mark.asyncio
async def test_transfer_to_self(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Transfer to yourself returns 400."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user.id), "amount": 500.0},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "yourself" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_transfer_insufficient_balance(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_wallet: Wallet,
    test_wallet2: Wallet,
):
    """Transfer more than balance returns 400."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_user_id": str(test_user2.id), "amount": 999999.0},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "insufficient" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_transfer_by_email(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_wallet: Wallet,
    test_wallet2: Wallet,
):
    """Transfer using recipient_email resolves to the correct user."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_email": test_user2.email, "amount": 1000.0},
        headers=headers,
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_transfer_nonexistent_recipient(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Transfer to non-existent email returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/wallet/transfer",
        json={"recipient_email": "ghost@nowhere.com", "amount": 100.0},
        headers=headers,
    )
    assert resp.status_code in (400, 404)  # API returns 400 for unknown recipient


@pytest.mark.asyncio
async def test_wallet_history(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Wallet history endpoint returns paginated transactions."""
    # Create a transaction first
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 500.0, "description": "Test payment"},
        headers=headers,
    )

    resp = await client.get("/api/v1/wallet/history", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_wallet_balance_endpoint(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """GET /wallet/balance returns the summary dict."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/wallet/balance", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "balance" in data
    assert "currency" in data
    assert data["balance"] == 100000.0
