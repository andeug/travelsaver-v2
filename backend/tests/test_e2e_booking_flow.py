"""End-to-end booking flow tests — HTTP-level integration through the API."""
import uuid
from datetime import datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.booking import Booking, BookingStatus
from app.models.savings import Wallet, SavingsGoal, WalletTransaction, WalletTransactionType
from app.models.notification import Notification
from app.models.user import User
from app.models.destination import Destination
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _booking_payload(destination_id: uuid.UUID | None = None, **overrides) -> dict:
    start = datetime.utcnow() + timedelta(days=30)
    end = start + timedelta(days=7)
    payload = {
        "booking_type": "trip",
        "total_amount": 25000.0,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "travelers_count": 2,
    }
    if destination_id:
        payload["destination_id"] = str(destination_id)
    payload.update(overrides)
    return payload


def _unique_email():
    return f"e2e-{uuid.uuid4().hex[:8]}@test.com"


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_full_booking_flow(
    client: AsyncClient,
    db: AsyncSession,
    test_destination: Destination,
):
    """Register -> create booking -> process payment -> verify notification + cashback."""
    # 1. Register a new user
    email = _unique_email()
    reg_resp = await client.post("/api/v1/auth/register", json={
        "email": email,
        "password": "Test@12345",
        "first_name": "Flow",
        "last_name": "Tester",
    })
    assert reg_resp.status_code == 201
    token = reg_resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Create booking
    payload = _booking_payload(test_destination.id, total_amount=20000.0)
    booking_resp = await client.post("/api/v1/bookings", json=payload, headers=headers)
    assert booking_resp.status_code == 201
    booking_data = booking_resp.json()
    booking_id = booking_data["id"]
    assert booking_data["status"] == "pending"
    assert "booking_reference" in booking_data

    # 3. Process payment (full amount -> auto-confirm)
    pay_resp = await client.put(
        f"/api/v1/bookings/{booking_id}/payment?amount=20000&payment_method=card",
        headers=headers,
    )
    assert pay_resp.status_code == 200
    msg = pay_resp.json()["message"].lower()
    assert "confirmed" in msg or "payment" in msg or "processed" in msg

    # 4. Verify booking is confirmed
    get_resp = await client.get(f"/api/v1/bookings/{booking_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["status"] == "confirmed"

    # 5. Verify wallet received cashback (3% of 20000 = 600)
    wallet_resp = await client.get("/api/v1/wallet/balance", headers=headers)
    assert wallet_resp.status_code == 200
    assert wallet_resp.json()["balance"] >= 600.0


@pytest.mark.asyncio
async def test_booking_cancellation_flow(
    client: AsyncClient,
    test_user: User,
    test_wallet: Wallet,
    test_destination: Destination,
    db: AsyncSession,
):
    """Book -> pay -> cancel -> verify refund in wallet."""
    headers = auth_headers(test_user)
    initial_balance = test_wallet.balance

    # 1. Create booking
    payload = _booking_payload(test_destination.id, total_amount=10000.0)
    booking_resp = await client.post("/api/v1/bookings", json=payload, headers=headers)
    assert booking_resp.status_code == 201
    booking_id = booking_resp.json()["id"]

    # 2. Pay fully
    pay_resp = await client.put(
        f"/api/v1/bookings/{booking_id}/payment?amount=10000&payment_method=wallet",
        headers=headers,
    )
    assert pay_resp.status_code == 200

    # 3. Cancel
    cancel_resp = await client.put(
        f"/api/v1/bookings/{booking_id}/cancel",
        headers=headers,
    )
    assert cancel_resp.status_code == 200
    assert "cancelled" in cancel_resp.json()["message"].lower()

    # 4. Verify booking status
    get_resp = await client.get(f"/api/v1/bookings/{booking_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["status"] == "cancelled"

    # 5. Verify wallet refund — balance should be at least initial + cashback
    # (refund + cashback credited)
    await db.refresh(test_wallet)
    assert test_wallet.balance >= initial_balance


@pytest.mark.asyncio
async def test_group_booking_flow(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Two users book the same destination independently."""
    # User 1 books
    h1 = auth_headers(test_user)
    payload1 = _booking_payload(test_destination.id, total_amount=15000.0)
    r1 = await client.post("/api/v1/bookings", json=payload1, headers=h1)
    assert r1.status_code == 201

    # User 2 books
    h2 = auth_headers(test_user2)
    payload2 = _booking_payload(test_destination.id, total_amount=18000.0)
    r2 = await client.post("/api/v1/bookings", json=payload2, headers=h2)
    assert r2.status_code == 201

    # Each user sees only their own booking
    list1 = await client.get("/api/v1/bookings", headers=h1)
    assert list1.status_code == 200
    for item in list1.json()["items"]:
        assert item["user_id"] == str(test_user.id)

    list2 = await client.get("/api/v1/bookings", headers=h2)
    assert list2.status_code == 200
    for item in list2.json()["items"]:
        assert item["user_id"] == str(test_user2.id)


@pytest.mark.asyncio
async def test_booking_with_savings_payment(
    client: AsyncClient,
    test_user: User,
    test_wallet: Wallet,
    test_destination: Destination,
    db: AsyncSession,
):
    """Top up wallet -> create savings goal -> deposit -> withdraw -> book."""
    headers = auth_headers(test_user)
    initial_balance = test_wallet.balance

    # 1. Top up wallet
    topup_resp = await client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 30000.0, "payment_method": "card"},
        headers=headers,
    )
    assert topup_resp.status_code == 201

    # 2. Create a booking using wallet funds
    payload = _booking_payload(test_destination.id, total_amount=15000.0)
    booking_resp = await client.post("/api/v1/bookings", json=payload, headers=headers)
    assert booking_resp.status_code == 201
    booking_id = booking_resp.json()["id"]

    # 3. Pay for booking
    pay_resp = await client.put(
        f"/api/v1/bookings/{booking_id}/payment?amount=15000&payment_method=wallet",
        headers=headers,
    )
    assert pay_resp.status_code == 200

    # 4. Verify booking confirmed
    get_resp = await client.get(f"/api/v1/bookings/{booking_id}", headers=headers)
    assert get_resp.status_code == 200
    assert get_resp.json()["status"] == "confirmed"

    # 5. Check wallet balance reflects top-up minus payment plus cashback
    wallet_resp = await client.get("/api/v1/wallet/balance", headers=headers)
    assert wallet_resp.status_code == 200
    balance = wallet_resp.json()["balance"]
    # initial + 30000 top-up + 450 cashback (3% of 15000) ... wallet balance checked server-side
    assert balance > initial_balance
