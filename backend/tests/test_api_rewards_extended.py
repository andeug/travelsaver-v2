"""Extended pytest coverage for app/api/v1/rewards.py.

Targets the uncovered lines: 149-164, 179-180, 186-194, 205-215, 226-249,
281, 284, 287, 291-297, 318, 326-332, 347, 367-375, 388-403, 415-426,
437-494, 504-527.
"""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole, UserProfile
from app.models.reward import Tier, Reward, UserReward
from app.models.communication import NotificationPreference
from app.core.security import hash_password


BASE = "/api/v1/rewards"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _make_admin(db: AsyncSession) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"admin-{suffix}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Admin",
        last_name="Test",
        role=UserRole.SUPER_ADMIN,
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


async def _make_user_with_points(db: AsyncSession, points: int = 1000) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"user-pts-{suffix}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="Points",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(
        user_id=user.id,
        country="Kenya",
        city="Nairobi",
        tier="gold",
        points_balance=points,
        total_savings=50000.0,
    )
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _create_tier(db: AsyncSession, name: str = None, level: int = 2) -> Tier:
    tier = Tier(
        name=name or f"Tier-{uuid.uuid4().hex[:6]}",
        level=level,
        min_savings=5000.0,
        cashback_rate=0.08,
        points_multiplier=1.5,
        benefits="Some benefits",
        color="#FFD700",
        is_active=True,
    )
    db.add(tier)
    await db.flush()
    return tier


async def _create_reward(
    db: AsyncSession,
    name: str = None,
    points_cost: int = 500,
    quantity: int = 10,
    reward_type: str = "voucher",
    min_tier: str = "bronze",
    is_active: bool = True,
) -> Reward:
    reward = Reward(
        name=name or f"Reward-{uuid.uuid4().hex[:6]}",
        description="Test reward description",
        points_cost=points_cost,
        reward_type=reward_type,
        value=25.0,
        min_tier=min_tier,
        quantity_available=quantity,
        is_active=is_active,
    )
    db.add(reward)
    await db.flush()
    return reward


async def _create_user_reward(db: AsyncSession, user: User, reward: Reward, is_used: bool = False) -> UserReward:
    ur = UserReward(
        user_id=user.id,
        reward_id=reward.id,
        code=f"RWD-TEST-{uuid.uuid4().hex[:6].upper()}",
        is_used=is_used,
    )
    db.add(ur)
    await db.flush()
    return ur


# ===========================================================================
# Tiers — create (lines 149-164)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_tier_success(client: AsyncClient, admin_user: User):
    """Admin creates a new tier successfully (lines 149-164)."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"Diamond-{uuid.uuid4().hex[:6]}",
        "level": 6,
        "min_savings": 20000.0,
        "cashback_rate": 0.20,
        "points_multiplier": 4.0,
        "benefits": "Diamond perks",
        "color": "#B9F2FF",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["level"] == 6
    assert data["cashback_rate"] == 0.20
    assert "id" in data


@pytest.mark.asyncio
async def test_create_tier_duplicate_name_conflict(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Creating a tier with a duplicate name returns 409 (line 150-153)."""
    tier_name = f"Unique-{uuid.uuid4().hex[:6]}"
    await _create_tier(db, name=tier_name)
    headers = auth_headers(admin_user)
    payload = {
        "name": tier_name,
        "level": 99,
        "min_savings": 99000.0,
        "cashback_rate": 0.99,
        "points_multiplier": 9.0,
        "color": "#000000",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 409
    assert "already exists" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_create_tier_requires_admin(client: AsyncClient, test_user: User):
    """Regular user cannot create tiers (403)."""
    headers = auth_headers(test_user)
    payload = {
        "name": f"Sneaky-{uuid.uuid4().hex[:6]}",
        "level": 1,
        "min_savings": 100.0,
        "cashback_rate": 0.01,
        "points_multiplier": 1.0,
        "color": "#FFFFFF",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_tier_unauthenticated(client: AsyncClient):
    """Unauthenticated tier create returns 401."""
    resp = await client.post(
        f"{BASE}/tiers",
        json={"name": "X", "level": 1, "min_savings": 0, "cashback_rate": 0, "color": "#000"},
    )
    assert resp.status_code == 401


# ===========================================================================
# Tiers — list (lines 179-180)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_tiers_returns_ordered_list(client: AsyncClient, db: AsyncSession):
    """GET /tiers returns tiers ordered by level (lines 184-188)."""
    await _create_tier(db, name=f"Bronze-{uuid.uuid4().hex[:4]}", level=1)
    await _create_tier(db, name=f"Silver-{uuid.uuid4().hex[:4]}", level=2)
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 2
    levels = [t["level"] for t in data]
    assert levels == sorted(levels)


@pytest.mark.asyncio
async def test_list_tiers_empty_returns_list(client: AsyncClient):
    """GET /tiers with no tiers returns empty list."""
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


# ===========================================================================
# Tiers — get single (lines 186-194 / 199-215)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_tier_by_id(client: AsyncClient, db: AsyncSession):
    """GET /tiers/{id} returns the correct tier (lines 205-215)."""
    tier = await _create_tier(db)
    resp = await client.get(f"{BASE}/tiers/{tier.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(tier.id)
    assert data["cashback_rate"] == tier.cashback_rate


@pytest.mark.asyncio
async def test_get_tier_not_found(client: AsyncClient):
    """GET /tiers/{id} for non-existent tier returns 404 (lines 210-213)."""
    resp = await client.get(f"{BASE}/tiers/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert "Tier not found" in resp.json()["detail"]


# ===========================================================================
# Tiers — update (lines 226-249)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_tier_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update tier fields (lines 226-249)."""
    tier = await _create_tier(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"cashback_rate": 0.12, "benefits": "Updated benefits"},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["cashback_rate"] == 0.12
    assert data["benefits"] == "Updated benefits"


@pytest.mark.asyncio
async def test_update_tier_is_active(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can deactivate a tier (lines 236-238)."""
    tier = await _create_tier(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"is_active": False},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False


@pytest.mark.asyncio
async def test_update_tier_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent tier returns 404 (lines 231-234)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/tiers/{uuid.uuid4()}",
        json={"cashback_rate": 0.5},
        headers=headers,
    )
    assert resp.status_code == 404
    assert "Tier not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_update_tier_requires_admin(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update tiers (403)."""
    tier = await _create_tier(db)
    headers = auth_headers(test_user)
    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"cashback_rate": 0.99},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# Rewards — create (lines 253-265 / 281)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_reward_success(client: AsyncClient, admin_user: User):
    """Admin creates a new reward successfully (lines 253-265)."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"Hotel Upgrade-{uuid.uuid4().hex[:6]}",
        "description": "Upgrade to premium room",
        "points_cost": 750,
        "reward_type": "upgrade",
        "value": 100.0,
        "min_tier": "gold",
        "quantity_available": 20,
    }
    resp = await client.post(f"{BASE}", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["points_cost"] == 750
    assert data["reward_type"] == "upgrade"


@pytest.mark.asyncio
async def test_create_reward_requires_admin(client: AsyncClient, test_user: User):
    """Regular user cannot create rewards (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"{BASE}",
        json={
            "name": "Fake Reward",
            "points_cost": 100,
            "reward_type": "voucher",
        },
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# Rewards — list (lines 268-302 / 281, 284, 287, 291-297)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_rewards_no_filters(client: AsyncClient, db: AsyncSession):
    """GET /rewards returns paginated list (lines 268-302)."""
    await _create_reward(db)
    resp = await client.get(f"{BASE}")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert "skip" in data
    assert "limit" in data


@pytest.mark.asyncio
async def test_list_rewards_filter_by_type(client: AsyncClient, db: AsyncSession):
    """Filtering rewards by reward_type (line 281)."""
    await _create_reward(db, reward_type="cashback")
    await _create_reward(db, reward_type="voucher")
    resp = await client.get(f"{BASE}?reward_type=cashback")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["reward_type"] == "cashback"


@pytest.mark.asyncio
async def test_list_rewards_filter_by_min_tier(client: AsyncClient, db: AsyncSession):
    """Filtering rewards by min_tier (line 284)."""
    await _create_reward(db, min_tier="gold", reward_type="access")
    resp = await client.get(f"{BASE}?min_tier=gold")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["min_tier"] == "gold"


@pytest.mark.asyncio
async def test_list_rewards_available_only(client: AsyncClient, db: AsyncSession):
    """available_only filter excludes rewards with quantity_available=0 (line 287)."""
    await _create_reward(db, quantity=0, reward_type="voucher")
    await _create_reward(db, quantity=5, reward_type="access")
    resp = await client.get(f"{BASE}?available_only=true")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["quantity_available"] != 0


@pytest.mark.asyncio
async def test_list_rewards_pagination(client: AsyncClient, db: AsyncSession):
    """Pagination params skip/limit are applied (lines 293-295)."""
    for i in range(5):
        await _create_reward(db)
    resp = await client.get(f"{BASE}?skip=0&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


# ===========================================================================
# My Rewards — lines 318, 326-332
# ===========================================================================

@pytest.mark.asyncio
async def test_get_my_rewards_empty(client: AsyncClient, test_user: User):
    """GET /rewards/my-rewards returns empty for user with no redemptions (line 318)."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/my-rewards", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] == 0
    assert data["items"] == []


@pytest.mark.asyncio
async def test_get_my_rewards_with_items(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /rewards/my-rewards returns user's redeemed rewards (lines 326-332)."""
    reward = await _create_reward(db)
    await _create_user_reward(db, test_user, reward)
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/my-rewards", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    assert len(data["items"]) >= 1
    assert data["items"][0]["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_get_my_rewards_filter_used_only_true(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """used_only=true returns only used rewards (line 317-318)."""
    reward = await _create_reward(db)
    ur_used = await _create_user_reward(db, test_user, reward, is_used=True)
    reward2 = await _create_reward(db)
    ur_unused = await _create_user_reward(db, test_user, reward2, is_used=False)
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/my-rewards?used_only=true", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_used"] is True


@pytest.mark.asyncio
async def test_get_my_rewards_filter_used_only_false(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """used_only=false returns only unused rewards."""
    reward = await _create_reward(db)
    ur_used = await _create_user_reward(db, test_user, reward, is_used=True)
    reward2 = await _create_reward(db)
    ur_unused = await _create_user_reward(db, test_user, reward2, is_used=False)
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/my-rewards?used_only=false", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_used"] is False


@pytest.mark.asyncio
async def test_get_my_rewards_unauthenticated(client: AsyncClient):
    """GET /my-rewards without auth returns 401."""
    resp = await client.get(f"{BASE}/my-rewards")
    assert resp.status_code == 401


# ===========================================================================
# Points Balance — line 347
# ===========================================================================

@pytest.mark.asyncio
async def test_get_points_balance_with_profile(client: AsyncClient, test_user: User):
    """GET /rewards/balance returns points balance (line 347)."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/balance", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "points_balance" in data
    assert "tier" in data
    assert "total_savings" in data
    assert data["points_balance"] == 500  # set in conftest


@pytest.mark.asyncio
async def test_get_points_balance_unauthenticated(client: AsyncClient):
    """GET /rewards/balance without auth returns 401."""
    resp = await client.get(f"{BASE}/balance")
    assert resp.status_code == 401


# ===========================================================================
# Get Reward by ID — lines 367-375
# ===========================================================================

@pytest.mark.asyncio
async def test_get_reward_by_id_success(client: AsyncClient, db: AsyncSession):
    """GET /rewards/{id} returns the reward (lines 367-375)."""
    reward = await _create_reward(db)
    resp = await client.get(f"{BASE}/{reward.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(reward.id)
    assert data["points_cost"] == reward.points_cost


@pytest.mark.asyncio
async def test_get_reward_not_found(client: AsyncClient):
    """GET /rewards/{id} for missing reward returns 404 (lines 371-374)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert "Reward not found" in resp.json()["detail"]


# ===========================================================================
# Update Reward — lines 388-403
# ===========================================================================

@pytest.mark.asyncio
async def test_update_reward_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update a reward (lines 388-403)."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"name": "Updated Reward", "points_cost": 999, "value": 75.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Updated Reward"
    assert data["points_cost"] == 999
    assert data["value"] == 75.0


@pytest.mark.asyncio
async def test_update_reward_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent reward returns 404 (lines 393-396)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{uuid.uuid4()}",
        json={"name": "Phantom Reward"},
        headers=headers,
    )
    assert resp.status_code == 404
    assert "Reward not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_update_reward_deactivate(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can deactivate a reward."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"is_active": False},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False


@pytest.mark.asyncio
async def test_update_reward_requires_admin(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update rewards (403)."""
    reward = await _create_reward(db)
    headers = auth_headers(test_user)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"points_cost": 1},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# Delete Reward — lines 415-426
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_reward_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """SUPER_ADMIN can delete a reward (lines 415-426)."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"{BASE}/{reward.id}", headers=headers)
    assert resp.status_code == 204
    # Verify deletion
    get_resp = await client.get(f"{BASE}/{reward.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_reward_not_found(client: AsyncClient, admin_user: User):
    """Deleting a non-existent reward returns 404 (lines 419-422)."""
    headers = auth_headers(admin_user)
    resp = await client.delete(f"{BASE}/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404
    assert "Reward not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_delete_reward_requires_super_admin(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot delete rewards (403)."""
    reward = await _create_reward(db)
    headers = auth_headers(test_user)
    resp = await client.delete(f"{BASE}/{reward.id}", headers=headers)
    assert resp.status_code == 403


# ===========================================================================
# Redeem Reward — lines 437-494
# ===========================================================================

@pytest.mark.asyncio
async def test_redeem_reward_success(client: AsyncClient, db: AsyncSession):
    """User can redeem a reward when they have enough points (lines 437-494)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=500, quantity=5)
    headers = auth_headers(user)
    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["user_id"] == str(user.id)
    assert data["reward_id"] == str(reward.id)
    assert "code" in data
    assert data["code"].startswith("RWD")


@pytest.mark.asyncio
async def test_redeem_reward_deducts_points(client: AsyncClient, db: AsyncSession):
    """Redemption deducts points from user profile (line 474)."""
    user = await _make_user_with_points(db, points=800)
    reward = await _create_reward(db, points_cost=300, quantity=10)
    headers = auth_headers(user)
    await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    await db.refresh(user.profile)
    assert user.profile.points_balance == 500


@pytest.mark.asyncio
async def test_redeem_reward_reduces_quantity(client: AsyncClient, db: AsyncSession):
    """Redemption reduces quantity_available by 1 (lines 488-489)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=100, quantity=3)
    headers = auth_headers(user)
    await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    await db.refresh(reward)
    assert reward.quantity_available == 2


@pytest.mark.asyncio
async def test_redeem_reward_unlimited_quantity_not_decremented(client: AsyncClient, db: AsyncSession):
    """Unlimited quantity (-1) is not decremented (line 488 condition check)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=100, quantity=-1)
    headers = auth_headers(user)
    await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    await db.refresh(reward)
    assert reward.quantity_available == -1


@pytest.mark.asyncio
async def test_redeem_reward_not_found(client: AsyncClient, test_user: User):
    """Redeeming a non-existent reward returns 404 (lines 441-445)."""
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/redeem/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404
    assert "Reward not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_inactive(client: AsyncClient, db: AsyncSession, test_user: User):
    """Redeeming an inactive reward returns 400 (lines 447-451)."""
    reward = await _create_reward(db, is_active=False)
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    assert resp.status_code == 400
    assert "no longer available" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_insufficient_points(client: AsyncClient, db: AsyncSession):
    """Redeeming with insufficient points returns 400 (lines 461-465)."""
    user = await _make_user_with_points(db, points=50)
    reward = await _create_reward(db, points_cost=500, quantity=5)
    headers = auth_headers(user)
    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    assert resp.status_code == 400
    assert "Insufficient points" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_out_of_stock(client: AsyncClient, db: AsyncSession):
    """Redeeming an out-of-stock reward returns 400 (lines 467-471)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=100, quantity=0)
    headers = auth_headers(user)
    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=headers)
    assert resp.status_code == 400
    assert "out of stock" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_unauthenticated(client: AsyncClient, db: AsyncSession):
    """Redeeming without auth returns 401."""
    reward = await _create_reward(db)
    resp = await client.post(f"{BASE}/redeem/{reward.id}")
    assert resp.status_code == 401


# ===========================================================================
# Use Reward — lines 504-527
# ===========================================================================

@pytest.mark.asyncio
async def test_use_reward_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Marking a reward as used succeeds (lines 504-527)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=False)
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/{ur.id}/use", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "Reward marked as used"
    await db.refresh(ur)
    assert ur.is_used is True
    assert ur.used_at is not None


@pytest.mark.asyncio
async def test_use_reward_already_used(client: AsyncClient, db: AsyncSession, test_user: User):
    """Trying to use an already-used reward returns 400 (lines 517-521)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=True)
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/{ur.id}/use", headers=headers)
    assert resp.status_code == 400
    assert "already been used" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_use_reward_not_found(client: AsyncClient, test_user: User):
    """Using a non-existent user reward returns 404 (lines 511-515)."""
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/{uuid.uuid4()}/use", headers=headers)
    assert resp.status_code == 404
    assert "User reward not found" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_use_reward_other_users_reward_not_found(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Cannot use another user's reward — returns 404."""
    other = await _make_user_with_points(db, points=500)
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, other, reward, is_used=False)
    headers = auth_headers(test_user)
    resp = await client.post(f"{BASE}/{ur.id}/use", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_use_reward_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Using a reward without auth returns 401."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward)
    resp = await client.post(f"{BASE}/{ur.id}/use")
    assert resp.status_code == 401


# ===========================================================================
# Additional edge cases
# ===========================================================================

@pytest.mark.asyncio
async def test_create_reward_unlimited_quantity(client: AsyncClient, admin_user: User):
    """Create a reward with unlimited quantity (-1) succeeds."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"Unlimited-{uuid.uuid4().hex[:6]}",
        "points_cost": 200,
        "reward_type": "discount",
        "quantity_available": -1,
    }
    resp = await client.post(f"{BASE}", json=payload, headers=headers)
    assert resp.status_code == 201
    assert resp.json()["quantity_available"] == -1


@pytest.mark.asyncio
async def test_list_rewards_all_filters_combined(client: AsyncClient, db: AsyncSession):
    """All query params combined do not cause errors."""
    await _create_reward(db, reward_type="voucher", min_tier="silver", quantity=5)
    resp = await client.get(
        f"{BASE}?reward_type=voucher&min_tier=silver&available_only=true&skip=0&limit=10"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data


@pytest.mark.asyncio
async def test_get_points_balance_no_profile_returns_404(
    client: AsyncClient, db: AsyncSession
):
    """User without profile gets 404 from GET /rewards/balance (lines 346-350)."""
    suffix = uuid.uuid4().hex[:8]
    user_no_profile = User(
        email=f"noprofile-{suffix}@test.com",
        hashed_password=hash_password("Pass123!"),
        first_name="No",
        last_name="Profile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user_no_profile)
    await db.flush()
    headers = auth_headers(user_no_profile)
    resp = await client.get(f"{BASE}/balance", headers=headers)
    assert resp.status_code == 404
    assert "profile not found" in resp.json()["detail"].lower()
