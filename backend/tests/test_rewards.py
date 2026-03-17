"""Tests for rewards endpoints: tiers CRUD, rewards CRUD, user rewards, points balance."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.reward import Tier, Reward
from app.models.user import User
from tests.conftest import auth_headers


async def _create_tier(db: AsyncSession) -> Tier:
    tier = Tier(
        name=f"Gold-{uuid.uuid4().hex[:6]}",
        level=3,
        min_savings=5000.0,
        cashback_rate=0.10,
        points_multiplier=2.0,
        benefits="Priority support, 10% cashback",
        color="#FFD700",
        is_active=True,
    )
    db.add(tier)
    await db.flush()
    return tier


async def _create_reward(db: AsyncSession) -> Reward:
    reward = Reward(
        name=f"Free Night Stay-{uuid.uuid4().hex[:6]}",
        description="One free night at a partner hotel.",
        points_cost=1000,
        reward_type="voucher",
        value=50.0,
        min_tier="bronze",
        quantity_available=10,
        is_active=True,
    )
    db.add(reward)
    await db.flush()
    return reward


def _tier_payload(**overrides) -> dict:
    base = {
        "name": f"Platinum-{uuid.uuid4().hex[:6]}",
        "level": 5,
        "min_savings": 10000.0,
        "cashback_rate": 0.15,
        "points_multiplier": 3.0,
        "benefits": "VIP lounge, 15% cashback",
        "color": "#E5E4E2",
    }
    base.update(overrides)
    return base


def _reward_payload(**overrides) -> dict:
    base = {
        "name": f"Airport Lounge Pass-{uuid.uuid4().hex[:6]}",
        "description": "Access to premium airport lounges.",
        "points_cost": 500,
        "reward_type": "access",
        "value": 25.0,
        "min_tier": "silver",
        "quantity_available": 50,
    }
    base.update(overrides)
    return base


# ---- Tier endpoints ----


@pytest.mark.asyncio
async def test_create_tier_admin(client: AsyncClient, admin_user: User):
    """Admin can create a tier."""
    headers = auth_headers(admin_user)
    payload = _tier_payload()
    resp = await client.post("/api/v1/rewards/tiers", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["level"] == 5
    assert data["cashback_rate"] == 0.15


@pytest.mark.asyncio
async def test_create_tier_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot create a tier (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/rewards/tiers", json=_tier_payload(), headers=headers
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_tiers_public(client: AsyncClient, db: AsyncSession):
    """Listing tiers is publicly accessible."""
    await _create_tier(db)
    resp = await client.get("/api/v1/rewards/tiers")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1


# ---- Reward endpoints ----


@pytest.mark.asyncio
async def test_create_reward_admin(client: AsyncClient, admin_user: User):
    """Admin can create a reward."""
    headers = auth_headers(admin_user)
    payload = _reward_payload()
    resp = await client.post("/api/v1/rewards", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["points_cost"] == 500
    assert data["reward_type"] == "access"


@pytest.mark.asyncio
async def test_create_reward_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """Regular user cannot create a reward (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/rewards", json=_reward_payload(), headers=headers
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_rewards(client: AsyncClient, db: AsyncSession):
    """List rewards returns paginated results."""
    await _create_reward(db)
    resp = await client.get("/api/v1/rewards")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_get_reward_by_id(client: AsyncClient, db: AsyncSession):
    """GET /rewards/{id} returns the correct reward."""
    reward = await _create_reward(db)
    resp = await client.get(f"/api/v1/rewards/{reward.id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == str(reward.id)


@pytest.mark.asyncio
async def test_get_reward_not_found(client: AsyncClient):
    """GET /rewards/{id} for non-existent reward returns 404."""
    resp = await client.get(f"/api/v1/rewards/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_reward_admin(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin can update a reward."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/rewards/{reward.id}",
        json={"name": "Updated Reward Name", "points_cost": 2000},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Updated Reward Name"
    assert data["points_cost"] == 2000


@pytest.mark.asyncio
async def test_delete_reward_admin(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin (SUPER_ADMIN) can delete a reward."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/rewards/{reward.id}", headers=headers)
    assert resp.status_code == 204

    # Verify it's gone
    get_resp = await client.get(f"/api/v1/rewards/{reward.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_reward_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user cannot delete a reward (403)."""
    reward = await _create_reward(db)
    headers = auth_headers(test_user)
    resp = await client.delete(f"/api/v1/rewards/{reward.id}", headers=headers)
    assert resp.status_code == 403


# ---- User rewards / balance ----


@pytest.mark.asyncio
async def test_get_my_rewards(client: AsyncClient, test_user: User):
    """GET /rewards/my-rewards returns the user's redeemed rewards."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/rewards/my-rewards", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_get_points_balance(client: AsyncClient, test_user: User):
    """GET /rewards/balance returns user's points balance and tier."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/rewards/balance", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "points_balance" in data
    assert "tier" in data
    assert "total_savings" in data
