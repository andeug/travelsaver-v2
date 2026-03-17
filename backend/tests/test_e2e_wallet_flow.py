"""End-to-end wallet flow tests — HTTP-level integration through the API."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.savings import Wallet
from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_topup_and_pay(
    client: AsyncClient,
    test_user: User,
    test_wallet: Wallet,
    db: AsyncSession,
):
    """Top up -> make payment -> verify balance."""
    headers = auth_headers(test_user)
    initial_balance = test_wallet.balance

    # 1. Top up
    topup_resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 20000.0, "payment_method": "mpesa"},
        headers=headers,
    )
    assert topup_resp.status_code == 201
    assert topup_resp.json()["balance"] == initial_balance + 20000.0

    # 2. Make payment
    pay_resp = await client.post(
        "/api/v1/wallet/pay",
        json={"amount": 5000.0, "description": "Safari booking"},
        headers=headers,
    )
    assert pay_resp.status_code == 201

    # 3. Verify balance
    balance_resp = await client.get("/api/v1/wallet/balance", headers=headers)
    assert balance_resp.status_code == 200
    expected = initial_balance + 20000.0 - 5000.0
    assert balance_resp.json()["balance"] == expected

    # 4. Verify transaction history
    history_resp = await client.get("/api/v1/wallet/history", headers=headers)
    assert history_resp.status_code == 200
    assert history_resp.json()["total"] >= 2


@pytest.mark.asyncio
async def test_transfer_flow(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_wallet: Wallet,
    test_wallet2: Wallet,
    db: AsyncSession,
):
    """Top up -> transfer -> verify both balances."""
    headers = auth_headers(test_user)
    sender_initial = test_wallet.balance
    recipient_initial = test_wallet2.balance

    # 1. Top up sender
    topup_resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 10000.0, "payment_method": "card"},
        headers=headers,
    )
    assert topup_resp.status_code == 201

    # 2. Transfer to user2
    transfer_resp = await client.post(
        "/api/v1/wallet/transfer",
        json={
            "recipient_user_id": str(test_user2.id),
            "amount": 7000.0,
            "description": "Shared trip costs",
        },
        headers=headers,
    )
    assert transfer_resp.status_code == 201

    # 3. Verify sender balance
    sender_balance = await client.get("/api/v1/wallet/balance", headers=headers)
    assert sender_balance.status_code == 200
    expected_sender = sender_initial + 10000.0 - 7000.0
    assert sender_balance.json()["balance"] == expected_sender

    # 4. Verify recipient balance
    headers2 = auth_headers(test_user2)
    recipient_balance = await client.get("/api/v1/wallet/balance", headers=headers2)
    assert recipient_balance.status_code == 200
    expected_recipient = recipient_initial + 7000.0
    assert recipient_balance.json()["balance"] == expected_recipient


@pytest.mark.asyncio
async def test_savings_deposit_flow(
    client: AsyncClient,
    test_user: User,
    test_wallet: Wallet,
    db: AsyncSession,
):
    """Top up -> create savings goal -> deposit -> verify wallet and goal balances."""
    headers = auth_headers(test_user)

    # 1. Top up wallet
    topup_resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 50000.0, "payment_method": "card"},
        headers=headers,
    )
    assert topup_resp.status_code == 201
    balance_after_topup = topup_resp.json()["balance"]

    # 2. Create savings goal
    goal_resp = await client.post(
        "/api/v1/savings",
        json={"name": "Maldives Dream", "target_amount": 200000.0},
        headers=headers,
    )
    assert goal_resp.status_code in (200, 201)
    goal_data = goal_resp.json()
    goal_id = goal_data["id"]

    # 3. Deposit into savings
    deposit_resp = await client.post(
        f"/api/v1/savings/{goal_id}/deposit?amount=20000",
        headers=headers,
    )
    assert deposit_resp.status_code in (200, 201)

    # 4. Verify wallet balance decreased
    wallet_resp = await client.get("/api/v1/wallet/balance", headers=headers)
    assert wallet_resp.status_code == 200
    assert wallet_resp.json()["balance"] == balance_after_topup - 20000.0

    # 5. Verify savings goal progress
    goal_get_resp = await client.get(
        f"/api/v1/savings/{goal_id}",
        headers=headers,
    )
    assert goal_get_resp.status_code == 200
    assert goal_get_resp.json()["current_amount"] == 20000.0
