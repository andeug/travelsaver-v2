"""Tests for savings goal endpoints: create, list, get, deposit, withdraw, auto-save."""
import uuid
from datetime import datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.savings import Wallet, SavingsGoal
from app.models.user import User
from tests.conftest import auth_headers


def _goal_payload(**overrides) -> dict:
    """Return a minimal savings goal creation payload."""
    base = {
        "name": "Safari Fund",
        "description": "Saving for Maasai Mara trip",
        "target_amount": 50000.0,
    }
    base.update(overrides)
    return base


@pytest.mark.asyncio
async def test_create_savings_goal(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Create a savings goal returns 201 with correct fields."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == "Safari Fund"
    assert data["target_amount"] == 50000.0
    assert data["current_amount"] == 0.0
    assert data["is_completed"] is False


@pytest.mark.asyncio
async def test_create_savings_goal_unauthorized(client: AsyncClient):
    """Creating a goal without auth returns 401."""
    resp = await client.post("/api/v1/savings", json=_goal_payload())
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_savings_goals(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """List goals returns paginated results."""
    headers = auth_headers(test_user)
    # Create two goals
    await client.post(
        "/api/v1/savings", json=_goal_payload(name="Goal A"), headers=headers
    )
    await client.post(
        "/api/v1/savings", json=_goal_payload(name="Goal B"), headers=headers
    )

    resp = await client.get("/api/v1/savings", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2


@pytest.mark.asyncio
async def test_get_savings_goal(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """GET /{goal_id} returns the correct goal."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    resp = await client.get(f"/api/v1/savings/{goal_id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == goal_id


@pytest.mark.asyncio
async def test_get_savings_goal_not_found(
    client: AsyncClient, test_user: User
):
    """GET non-existent goal returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/savings/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_deposit_to_goal(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Deposit deducts from wallet and credits goal."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    dep_resp = await client.post(
        f"/api/v1/savings/{goal_id}/deposit?amount=10000",
        headers=headers,
    )
    assert dep_resp.status_code == 201
    data = dep_resp.json()
    assert data["type"] == "deposit"
    assert data["amount"] == 10000.0

    # Verify goal current_amount
    goal_resp = await client.get(f"/api/v1/savings/{goal_id}", headers=headers)
    assert goal_resp.json()["current_amount"] == 10000.0


@pytest.mark.asyncio
async def test_deposit_insufficient_wallet_balance(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Deposit more than wallet balance returns 400."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/savings/{goal_id}/deposit?amount=999999",
        headers=headers,
    )
    assert resp.status_code == 400
    assert "insufficient" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_withdraw_from_goal(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Withdraw credits wallet and debits goal."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    # Deposit first
    await client.post(
        f"/api/v1/savings/{goal_id}/deposit?amount=20000", headers=headers
    )

    # Withdraw
    wd_resp = await client.post(
        f"/api/v1/savings/{goal_id}/withdrawal?amount=5000", headers=headers
    )
    assert wd_resp.status_code == 201
    data = wd_resp.json()
    assert data["type"] == "withdrawal"
    assert data["amount"] == 5000.0


@pytest.mark.asyncio
async def test_withdraw_exceeds_savings(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Withdraw more than saved amount returns 400."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/savings/{goal_id}/withdrawal?amount=9999", headers=headers
    )
    assert resp.status_code == 400
    assert "insufficient" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_goal_completes_on_full_deposit(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Depositing enough to meet the target marks goal as completed."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings",
        json=_goal_payload(target_amount=5000.0),
        headers=headers,
    )
    goal_id = create_resp.json()["id"]

    await client.post(
        f"/api/v1/savings/{goal_id}/deposit?amount=5000", headers=headers
    )

    goal_resp = await client.get(f"/api/v1/savings/{goal_id}", headers=headers)
    assert goal_resp.json()["is_completed"] is True


@pytest.mark.asyncio
async def test_delete_savings_goal(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Delete a savings goal returns 204."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/savings", json=_goal_payload(), headers=headers
    )
    goal_id = create_resp.json()["id"]

    del_resp = await client.delete(f"/api/v1/savings/{goal_id}", headers=headers)
    assert del_resp.status_code == 204

    # Verify it's gone
    get_resp = await client.get(f"/api/v1/savings/{goal_id}", headers=headers)
    assert get_resp.status_code == 404
