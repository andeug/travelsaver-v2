"""Tests for payment gateway endpoints: M-Pesa, Card, PayPal, Bank Transfer."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.savings import Wallet
from app.models.user import User
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_mpesa_stk_push_success(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """M-Pesa STK push returns success with reference."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/mpesa/stk-push",
        json={"phone_number": "+254712345678", "amount": 5000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["status"] == "completed"
    assert "reference" in data
    assert data["amount"] == 5000.0


@pytest.mark.asyncio
async def test_mpesa_stk_push_unauthenticated(client: AsyncClient):
    """M-Pesa without auth returns 401."""
    resp = await client.post(
        "/api/v1/payments/mpesa/stk-push",
        json={"phone_number": "+254712345678", "amount": 1000.0},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_mpesa_callback(client: AsyncClient):
    """M-Pesa callback webhook always succeeds (simulated)."""
    resp = await client.post(
        "/api/v1/payments/mpesa/callback", json={"ResultCode": 0}
    )
    assert resp.status_code == 200
    assert resp.json()["ResultCode"] == 0


@pytest.mark.asyncio
async def test_card_charge_visa_success(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Card charge with a valid Visa number succeeds."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/card/charge",
        json={
            "amount": 10000.0,
            "card_number": "4111111111111111",
            "card_expiry": "12/28",
            "card_cvv": "123",
            "card_holder": "Test User",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["status"] == "completed"
    assert data["fee"] > 0
    assert data["net_amount"] < data["amount"]


@pytest.mark.asyncio
async def test_card_charge_mastercard(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Card charge detects Mastercard from card number prefix."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/card/charge",
        json={
            "amount": 5000.0,
            "card_number": "5555555555554444",
            "card_expiry": "06/27",
            "card_cvv": "456",
            "card_holder": "Test MC",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["gateway"] == "mastercard"


@pytest.mark.asyncio
async def test_card_charge_decline(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """The magic decline card number 4000000000000002 returns failure."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/card/charge",
        json={
            "amount": 3000.0,
            "card_number": "4000000000000002",
            "card_expiry": "12/28",
            "card_cvv": "123",
            "card_holder": "Decline Test",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is False
    assert data["status"] == "failed"
    assert "declined" in data["message"].lower()


@pytest.mark.asyncio
async def test_card_3ds_required_for_large_amount(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Amounts over 50 000 require 3D Secure verification."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/card/charge",
        json={
            "amount": 60000.0,
            "card_number": "4111111111111111",
            "card_expiry": "12/28",
            "card_cvv": "123",
            "card_holder": "3DS Test",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "requires_action"
    assert data["requires_action"] is True


@pytest.mark.asyncio
async def test_paypal_create_order(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """PayPal create order returns success with gateway reference."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/paypal/create-order",
        json={"amount": 15000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["gateway"] == "paypal"
    assert data["status"] == "completed"
    assert data["fee"] > 0


@pytest.mark.asyncio
async def test_paypal_capture(client: AsyncClient):
    """PayPal capture endpoint returns completed status."""
    resp = await client.post(
        "/api/v1/payments/paypal/capture?order_id=ORDER123"
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "completed"


@pytest.mark.asyncio
async def test_bank_initiate(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Bank transfer initiation returns pending status with bank details."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/payments/bank/initiate",
        json={"amount": 25000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["success"] is True
    assert data["status"] == "pending"
    assert "metadata" in data
    assert data["metadata"]["bank"] == "KCB Bank Kenya"


@pytest.mark.asyncio
async def test_list_payment_methods_empty(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """List saved payment methods returns empty list initially."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/payments/methods", headers=headers)
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_save_and_list_payment_method(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Save a payment method then list it."""
    headers = auth_headers(test_user)
    save_resp = await client.post(
        "/api/v1/payments/methods",
        json={
            "method_type": "visa",
            "label": "Visa ending 1111",
            "details": {"last4": "1111", "brand": "visa"},
        },
        headers=headers,
    )
    assert save_resp.status_code == 200
    assert "id" in save_resp.json()

    list_resp = await client.get("/api/v1/payments/methods", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) >= 1
