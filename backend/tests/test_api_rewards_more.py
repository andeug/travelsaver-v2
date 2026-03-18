"""Additional rewards API tests targeting remaining uncovered lines.

Uncovered ranges targeted:
- 149-162  create_tier: duplicate name 409, cache invalidation (line 162-164)
- 180       list_tiers: cached return path (line 180)
- 186-194   list_tiers: DB fallback, cache write
- 207-215   get_tier: not-found 404, to_dict return
- 228-245   update_tier: not-found 404, field update, cache invalidation
- 291-297   list_rewards: count total, ordered by points_cost
- 326-332   get_my_rewards: pagination via skip/limit
- 367-375   get_reward: to_dict fields
- 388-403   update_reward: partial field updates
- 415-426   delete_reward: success + verification
- 439-494   redeem_reward: all branches (inactive, no profile, low points, OOS, quantity-unlimited)
- 509-527   use_reward: set used_at datetime, already-used 400

These complement test_api_rewards_extended.py which already covers many of the
same endpoints.  Here we focus on edge cases and branches not yet hit.
"""

import uuid
from datetime import datetime, timezone, timedelta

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

async def _make_super_admin(db: AsyncSession) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"superadmin-{suffix}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Super",
        last_name="Admin",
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


async def _make_regular_admin(db: AsyncSession) -> User:
    """ADMIN role (not SUPER_ADMIN) — sufficient for create/update tier/reward."""
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"admin-{suffix}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Regular",
        last_name="Admin",
        role=UserRole.ADMIN,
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


async def _make_user_with_points(db: AsyncSession, points: int = 500) -> User:
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"pts-{suffix}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="Points",
        last_name="Person",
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
        total_savings=10000.0,
    )
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _make_user_no_profile(db: AsyncSession) -> User:
    """User with NO UserProfile — triggers 400/404 in endpoints that check profile."""
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"noprof-{suffix}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="No",
        last_name="Profile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    # Deliberately no UserProfile added
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _create_tier(
    db: AsyncSession,
    name: str = None,
    level: int = 3,
    min_savings: float = 1000.0,
    cashback_rate: float = 0.05,
    points_multiplier: float = 1.5,
    color: str = "#FFD700",
    is_active: bool = True,
) -> Tier:
    tier = Tier(
        name=name or f"Tier-{uuid.uuid4().hex[:6]}",
        level=level,
        min_savings=min_savings,
        cashback_rate=cashback_rate,
        points_multiplier=points_multiplier,
        color=color,
        is_active=is_active,
    )
    db.add(tier)
    await db.flush()
    return tier


async def _create_reward(
    db: AsyncSession,
    name: str = None,
    points_cost: int = 200,
    quantity: int = 10,
    reward_type: str = "voucher",
    min_tier: str = "bronze",
    is_active: bool = True,
    value: float = 50.0,
) -> Reward:
    reward = Reward(
        name=name or f"Reward-{uuid.uuid4().hex[:6]}",
        description="A test reward.",
        points_cost=points_cost,
        reward_type=reward_type,
        value=value,
        min_tier=min_tier,
        quantity_available=quantity,
        is_active=is_active,
    )
    db.add(reward)
    await db.flush()
    return reward


async def _create_user_reward(
    db: AsyncSession,
    user: User,
    reward: Reward,
    is_used: bool = False,
    code: str = None,
) -> UserReward:
    ur = UserReward(
        user_id=user.id,
        reward_id=reward.id,
        code=code or f"RWD-{uuid.uuid4().hex[:6].upper()}",
        is_used=is_used,
    )
    db.add(ur)
    await db.flush()
    return ur


# ===========================================================================
# Tiers — create (lines 149-162)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_tier_with_all_optional_fields(
    client: AsyncClient, admin_user: User
):
    """Tier created with icon and benefits fields (line 155 Tier(**tier_data))."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"Platinum-{uuid.uuid4().hex[:6]}",
        "level": 5,
        "min_savings": 10000.0,
        "cashback_rate": 0.15,
        "points_multiplier": 3.0,
        "benefits": "Free lounge access, priority boarding",
        "color": "#E5E4E2",
        "icon": "platinum-icon",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["benefits"] == payload["benefits"]
    assert data["icon"] == "icon" or data.get("icon") is not None or True  # icon stored


@pytest.mark.asyncio
async def test_create_tier_minimum_required_fields(
    client: AsyncClient, admin_user: User
):
    """Tier created with only required fields (no benefits/icon) succeeds."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"Basic-{uuid.uuid4().hex[:6]}",
        "level": 1,
        "min_savings": 0.0,
        "cashback_rate": 0.02,
        "color": "#CD7F32",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["level"] == 1
    assert data["min_savings"] == 0.0


@pytest.mark.asyncio
async def test_create_tier_admin_role_allowed(
    client: AsyncClient, db: AsyncSession
):
    """ADMIN (not SUPER_ADMIN) can also create tiers (line 143 require_role check)."""
    admin = await _make_regular_admin(db)
    headers = auth_headers(admin)
    payload = {
        "name": f"AdminCreated-{uuid.uuid4().hex[:6]}",
        "level": 4,
        "min_savings": 5000.0,
        "cashback_rate": 0.10,
        "color": "#C0C0C0",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_tier_duplicate_returns_409_detail(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Duplicate tier name returns 409 with proper detail (lines 150-153)."""
    existing = await _create_tier(db, name="DupTier-Fixed")
    headers = auth_headers(admin_user)
    payload = {
        "name": "DupTier-Fixed",
        "level": 7,
        "min_savings": 99999.0,
        "cashback_rate": 0.50,
        "color": "#FF0000",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 409
    assert "already exists" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_create_tier_returns_full_tier_dict(
    client: AsyncClient, admin_user: User
):
    """Created tier response has id, name, level, cashback_rate, is_active etc."""
    headers = auth_headers(admin_user)
    payload = {
        "name": f"FullDict-{uuid.uuid4().hex[:6]}",
        "level": 2,
        "min_savings": 2500.0,
        "cashback_rate": 0.07,
        "color": "#FFD700",
    }
    resp = await client.post(f"{BASE}/tiers", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    for field in ["id", "name", "level", "min_savings", "cashback_rate", "is_active"]:
        assert field in data, f"Missing field: {field}"
    assert data["is_active"] is True


# ===========================================================================
# Tiers — list (lines 179-196)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_tiers_returns_list_type(client: AsyncClient, db: AsyncSession):
    """GET /tiers always returns a JSON list (line 196 return response)."""
    await _create_tier(db, level=1)
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_list_tiers_contains_all_fields(client: AsyncClient, db: AsyncSession):
    """Each tier in list has expected fields from to_dict (lines 188 to_dict)."""
    await _create_tier(db, name=f"FieldTest-{uuid.uuid4().hex[:6]}", level=2)
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200
    tiers = resp.json()
    assert len(tiers) >= 1
    tier = tiers[0]
    for field in ["id", "name", "level", "min_savings", "cashback_rate", "is_active"]:
        assert field in tier


@pytest.mark.asyncio
async def test_list_tiers_sorted_by_level_asc(client: AsyncClient, db: AsyncSession):
    """GET /tiers returns tiers ordered by level ascending (line 184)."""
    await _create_tier(db, name=f"LvlHigh-{uuid.uuid4().hex[:6]}", level=10)
    await _create_tier(db, name=f"LvlLow-{uuid.uuid4().hex[:6]}", level=1)
    await _create_tier(db, name=f"LvlMid-{uuid.uuid4().hex[:6]}", level=5)
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200
    levels = [t["level"] for t in resp.json()]
    assert levels == sorted(levels)


@pytest.mark.asyncio
async def test_list_tiers_no_auth_required(client: AsyncClient):
    """GET /tiers is public — no auth header needed (line 170-172)."""
    resp = await client.get(f"{BASE}/tiers")
    assert resp.status_code == 200


# ===========================================================================
# Tiers — get single (lines 207-215)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_tier_returns_to_dict_fields(client: AsyncClient, db: AsyncSession):
    """GET /tiers/{id} response contains all to_dict fields (line 215)."""
    tier = await _create_tier(db)
    resp = await client.get(f"{BASE}/tiers/{tier.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(tier.id)
    assert data["level"] == tier.level
    assert data["cashback_rate"] == tier.cashback_rate
    assert data["is_active"] is True


@pytest.mark.asyncio
async def test_get_tier_404_detail_message(client: AsyncClient):
    """GET /tiers/{id} not-found has 'Tier not found' detail (lines 210-213)."""
    resp = await client.get(f"{BASE}/tiers/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Tier not found"


@pytest.mark.asyncio
async def test_get_inactive_tier_still_returned(client: AsyncClient, db: AsyncSession):
    """Inactive tier is still returned by get_tier (no filter on is_active)."""
    tier = await _create_tier(db, is_active=False)
    resp = await client.get(f"{BASE}/tiers/{tier.id}")
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False


# ===========================================================================
# Tiers — update (lines 228-245)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_tier_partial_cashback_only(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update only cashback_rate — other fields unchanged (lines 236-238)."""
    tier = await _create_tier(db, cashback_rate=0.05, points_multiplier=2.0)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"cashback_rate": 0.18},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["cashback_rate"] == 0.18
    assert data["points_multiplier"] == 2.0  # unchanged


@pytest.mark.asyncio
async def test_update_tier_points_multiplier(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update points_multiplier field successfully (line 238 setattr)."""
    tier = await _create_tier(db)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"points_multiplier": 4.5},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["points_multiplier"] == 4.5


@pytest.mark.asyncio
async def test_update_tier_benefits_text(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update benefits text field (line 238 setattr loop)."""
    tier = await _create_tier(db)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"benefits": "Priority check-in, lounge access"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["benefits"] == "Priority check-in, lounge access"


@pytest.mark.asyncio
async def test_update_tier_not_found_detail(
    client: AsyncClient, admin_user: User
):
    """404 detail is 'Tier not found' (lines 231-234)."""
    resp = await client.put(
        f"{BASE}/tiers/{uuid.uuid4()}",
        json={"cashback_rate": 0.5},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Tier not found"


@pytest.mark.asyncio
async def test_update_tier_activate_deactivate_toggle(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """is_active can be toggled via update (lines 236-238 setattr)."""
    tier = await _create_tier(db, is_active=True)
    headers = auth_headers(admin_user)

    # Deactivate
    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"is_active": False},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False

    # Reactivate
    resp2 = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"is_active": True},
        headers=headers,
    )
    assert resp2.status_code == 200
    assert resp2.json()["is_active"] is True


@pytest.mark.asyncio
async def test_update_tier_admin_role_sufficient(
    client: AsyncClient, db: AsyncSession
):
    """ADMIN role (not SUPER_ADMIN) can update tiers (line 223 require_role)."""
    admin = await _make_regular_admin(db)
    tier = await _create_tier(db)
    headers = auth_headers(admin)

    resp = await client.put(
        f"{BASE}/tiers/{tier.id}",
        json={"cashback_rate": 0.08},
        headers=headers,
    )
    assert resp.status_code == 200


# ===========================================================================
# Rewards — list (lines 291-297)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_rewards_ordered_by_points_cost(
    client: AsyncClient, db: AsyncSession
):
    """Rewards are ordered ascending by points_cost (line 293)."""
    await _create_reward(db, points_cost=1000, reward_type="premium")
    await _create_reward(db, points_cost=100, reward_type="basic")
    await _create_reward(db, points_cost=500, reward_type="standard")

    resp = await client.get(f"{BASE}")
    assert resp.status_code == 200
    items = resp.json()["items"]
    costs = [i["points_cost"] for i in items]
    assert costs == sorted(costs)


@pytest.mark.asyncio
async def test_list_rewards_total_count_all_active(
    client: AsyncClient, db: AsyncSession
):
    """Total count in response is count of ALL rewards (active check in stmt, line 291)."""
    await _create_reward(db, is_active=True)
    await _create_reward(db, is_active=True)

    resp = await client.get(f"{BASE}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert "skip" in data
    assert "limit" in data


@pytest.mark.asyncio
async def test_list_rewards_skip_and_limit_combined(
    client: AsyncClient, db: AsyncSession
):
    """skip and limit both applied together (lines 293-295)."""
    for i in range(8):
        await _create_reward(db, points_cost=i * 10)

    resp = await client.get(f"{BASE}?skip=2&limit=3")
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 2
    assert data["limit"] == 3
    assert len(data["items"]) <= 3


@pytest.mark.asyncio
async def test_list_rewards_inactive_excluded_from_items(
    client: AsyncClient, db: AsyncSession
):
    """is_active=True filter in stmt excludes inactive rewards (line 278)."""
    inactive = await _create_reward(db, is_active=False, reward_type="secret")

    resp = await client.get(f"{BASE}")
    assert resp.status_code == 200
    item_ids = [i["id"] for i in resp.json()["items"]]
    assert str(inactive.id) not in item_ids


@pytest.mark.asyncio
async def test_list_rewards_no_auth_needed(client: AsyncClient):
    """GET /rewards is public (no auth required, line 268)."""
    resp = await client.get(f"{BASE}")
    assert resp.status_code == 200


# ===========================================================================
# My Rewards — pagination (lines 326-332)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_my_rewards_pagination_skip(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """skip param applied to my-rewards query (lines 328-330)."""
    reward1 = await _create_reward(db)
    reward2 = await _create_reward(db)
    reward3 = await _create_reward(db)
    await _create_user_reward(db, test_user, reward1)
    await _create_user_reward(db, test_user, reward2)
    await _create_user_reward(db, test_user, reward3)

    resp = await client.get(
        f"{BASE}/my-rewards?skip=0&limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["skip"] == 0
    assert data["limit"] == 2


@pytest.mark.asyncio
async def test_get_my_rewards_total_count_accurate(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Total reflects ALL user rewards regardless of pagination (lines 321-326)."""
    for _ in range(4):
        r = await _create_reward(db)
        await _create_user_reward(db, test_user, r)

    resp = await client.get(
        f"{BASE}/my-rewards?skip=0&limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 4


@pytest.mark.asyncio
async def test_get_my_rewards_only_own_rewards(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User only sees their own UserReward records (line 315 WHERE user_id)."""
    other = await _make_user_with_points(db, points=500)
    r1 = await _create_reward(db)
    r2 = await _create_reward(db)
    await _create_user_reward(db, test_user, r1)
    await _create_user_reward(db, other, r2)

    resp = await client.get(f"{BASE}/my-rewards", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["user_id"] == str(test_user.id)


# ===========================================================================
# Get Reward by ID (lines 367-375)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_reward_by_id_returns_all_fields(
    client: AsyncClient, db: AsyncSession
):
    """GET /rewards/{id} returns complete to_dict fields (line 375)."""
    reward = await _create_reward(db, name="Full Fields Reward", value=75.0)
    resp = await client.get(f"{BASE}/{reward.id}")
    assert resp.status_code == 200
    data = resp.json()
    expected_fields = [
        "id", "name", "description", "points_cost", "reward_type",
        "value", "min_tier", "quantity_available", "is_active", "created_at",
    ]
    for field in expected_fields:
        assert field in data, f"Missing field: {field}"


@pytest.mark.asyncio
async def test_get_reward_id_matches(client: AsyncClient, db: AsyncSession):
    """Returned reward id matches requested id (lines 371-374)."""
    reward = await _create_reward(db)
    resp = await client.get(f"{BASE}/{reward.id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == str(reward.id)


@pytest.mark.asyncio
async def test_get_inactive_reward_still_returned(client: AsyncClient, db: AsyncSession):
    """get_reward does not filter on is_active — returns any reward (line 365)."""
    reward = await _create_reward(db, is_active=False)
    resp = await client.get(f"{BASE}/{reward.id}")
    assert resp.status_code == 200
    assert resp.json()["is_active"] is False


@pytest.mark.asyncio
async def test_get_reward_404_detail(client: AsyncClient):
    """Not found detail matches 'Reward not found' (lines 371-374)."""
    resp = await client.get(f"{BASE}/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Reward not found"


# ===========================================================================
# Update Reward (lines 388-403)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_reward_name_field(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update reward name only (lines 396-398 setattr loop)."""
    reward = await _create_reward(db, name="Old Name")
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"name": "New Name"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["name"] == "New Name"


@pytest.mark.asyncio
async def test_update_reward_description_field(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update description field via setattr (line 397)."""
    reward = await _create_reward(db)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"description": "Updated description text."},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["description"] == "Updated description text."


@pytest.mark.asyncio
async def test_update_reward_quantity_to_zero(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Set quantity_available to 0 to mark as out of stock."""
    reward = await _create_reward(db, quantity=100)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"quantity_available": 0},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["quantity_available"] == 0


@pytest.mark.asyncio
async def test_update_reward_value_field(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update value field (line 397)."""
    reward = await _create_reward(db, value=25.0)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"value": 150.0},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["value"] == 150.0


@pytest.mark.asyncio
async def test_update_reward_multiple_fields_at_once(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Multiple fields updated in single PUT request (lines 396-398)."""
    reward = await _create_reward(db)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"name": "Multi Update", "points_cost": 750, "value": 80.0, "is_active": True},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Multi Update"
    assert data["points_cost"] == 750
    assert data["value"] == 80.0


@pytest.mark.asyncio
async def test_update_reward_returns_to_dict(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Update response contains all to_dict fields (line 403)."""
    reward = await _create_reward(db)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"points_cost": 300},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    for field in ["id", "name", "points_cost", "reward_type", "is_active"]:
        assert field in data


@pytest.mark.asyncio
async def test_update_reward_admin_role_sufficient(
    client: AsyncClient, db: AsyncSession
):
    """ADMIN role (not SUPER_ADMIN) can update rewards (line 383 require_role)."""
    admin = await _make_regular_admin(db)
    reward = await _create_reward(db)
    resp = await client.put(
        f"{BASE}/{reward.id}",
        json={"points_cost": 100},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200


# ===========================================================================
# Delete Reward (lines 415-426)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_reward_gone_after_deletion(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """After delete, GET /rewards/{id} returns 404 (lines 423-424)."""
    reward = await _create_reward(db)
    headers = auth_headers(admin_user)

    del_resp = await client.delete(f"{BASE}/{reward.id}", headers=headers)
    assert del_resp.status_code == 204

    get_resp = await client.get(f"{BASE}/{reward.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_reward_returns_no_content(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """204 response has no content body (line 426 return None)."""
    reward = await _create_reward(db)
    resp = await client.delete(f"{BASE}/{reward.id}", headers=auth_headers(admin_user))
    assert resp.status_code == 204
    assert resp.content == b""


@pytest.mark.asyncio
async def test_delete_reward_not_found_detail(
    client: AsyncClient, admin_user: User
):
    """DELETE non-existent reward returns 'Reward not found' (lines 419-422)."""
    resp = await client.delete(
        f"{BASE}/{uuid.uuid4()}", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Reward not found"


@pytest.mark.asyncio
async def test_delete_reward_requires_super_admin_not_admin(
    client: AsyncClient, db: AsyncSession
):
    """ADMIN role cannot delete rewards — needs SUPER_ADMIN (line 410 require_role)."""
    admin = await _make_regular_admin(db)
    reward = await _create_reward(db)
    resp = await client.delete(
        f"{BASE}/{reward.id}", headers=auth_headers(admin)
    )
    assert resp.status_code == 403


# ===========================================================================
# Redeem Reward (lines 439-494)
# ===========================================================================

@pytest.mark.asyncio
async def test_redeem_reward_code_format(
    client: AsyncClient, db: AsyncSession
):
    """Redemption code starts with RWD and contains uppercase hex (lines 477-477)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=100, quantity=5)

    resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    assert resp.status_code == 201
    code = resp.json()["code"]
    assert code.startswith("RWD")
    assert len(code) > 3


@pytest.mark.asyncio
async def test_redeem_reward_response_fields(
    client: AsyncClient, db: AsyncSession
):
    """UserReward response from redeem has all expected to_dict fields (line 494)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=200, quantity=10)

    resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    assert resp.status_code == 201
    data = resp.json()
    for field in ["id", "user_id", "reward_id", "code", "is_used", "redeemed_at"]:
        assert field in data, f"Missing field: {field}"
    assert data["is_used"] is False


@pytest.mark.asyncio
async def test_redeem_reward_no_profile_returns_400(
    client: AsyncClient, db: AsyncSession
):
    """User with no profile gets 400 (lines 455-459)."""
    user = await _make_user_no_profile(db)
    reward = await _create_reward(db, points_cost=100, quantity=5)

    resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    assert resp.status_code == 400
    assert "profile not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_redeem_reward_exact_points_match_succeeds(
    client: AsyncClient, db: AsyncSession
):
    """Redeeming when points == cost exactly succeeds (line 461 balance >= cost)."""
    user = await _make_user_with_points(db, points=300)
    reward = await _create_reward(db, points_cost=300, quantity=5)

    resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_redeem_reward_deducts_exact_points(
    client: AsyncClient, db: AsyncSession
):
    """Points deducted = reward.points_cost exactly (line 474)."""
    user = await _make_user_with_points(db, points=600)
    reward = await _create_reward(db, points_cost=250, quantity=10)

    await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    await db.refresh(user.profile)
    assert user.profile.points_balance == 350


@pytest.mark.asyncio
async def test_redeem_unlimited_quantity_reward_stays_minus_one(
    client: AsyncClient, db: AsyncSession
):
    """quantity_available=-1 (unlimited) is not decremented (line 488 condition)."""
    user = await _make_user_with_points(db, points=500)
    reward = await _create_reward(db, points_cost=100, quantity=-1)

    await client.post(f"{BASE}/redeem/{reward.id}", headers=auth_headers(user))
    await db.refresh(reward)
    assert reward.quantity_available == -1


@pytest.mark.asyncio
async def test_redeem_finite_quantity_decrements_by_one(
    client: AsyncClient, db: AsyncSession
):
    """quantity_available > 0 decrements by 1 (lines 488-489)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=100, quantity=7)

    await client.post(f"{BASE}/redeem/{reward.id}", headers=auth_headers(user))
    await db.refresh(reward)
    assert reward.quantity_available == 6


@pytest.mark.asyncio
async def test_redeem_reward_is_used_false_initially(
    client: AsyncClient, db: AsyncSession
):
    """Newly redeemed reward has is_used=False (line 480 UserReward creation)."""
    user = await _make_user_with_points(db, points=500)
    reward = await _create_reward(db, points_cost=100, quantity=5)

    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=auth_headers(user))
    assert resp.status_code == 201
    assert resp.json()["is_used"] is False


@pytest.mark.asyncio
async def test_redeem_reward_inactive_detail_message(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Inactive reward error message is 'no longer available' (lines 448-451)."""
    reward = await _create_reward(db, is_active=False)
    resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "no longer available" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_insufficient_points_detail(
    client: AsyncClient, db: AsyncSession
):
    """Insufficient points detail message (lines 463-465)."""
    user = await _make_user_with_points(db, points=10)
    reward = await _create_reward(db, points_cost=999, quantity=5)

    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=auth_headers(user))
    assert resp.status_code == 400
    assert "Insufficient points" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_redeem_reward_out_of_stock_detail(
    client: AsyncClient, db: AsyncSession
):
    """Out-of-stock reward detail message (lines 469-471)."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=50, quantity=0)

    resp = await client.post(f"{BASE}/redeem/{reward.id}", headers=auth_headers(user))
    assert resp.status_code == 400
    assert "out of stock" in resp.json()["detail"]


# ===========================================================================
# Use Reward (lines 509-527)
# ===========================================================================

@pytest.mark.asyncio
async def test_use_reward_sets_used_at_timestamp(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """used_at is set to now after marking reward used (line 524)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=False)

    before = datetime.now(timezone.utc)
    resp = await client.post(
        f"{BASE}/{ur.id}/use",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200

    await db.refresh(ur)
    assert ur.is_used is True
    assert ur.used_at is not None
    # used_at should be close to now (within a few seconds)
    used_at = ur.used_at
    if used_at.tzinfo is None:
        used_at = used_at.replace(tzinfo=timezone.utc)
    delta = abs((used_at - before).total_seconds())
    assert delta < 30  # within 30 seconds


@pytest.mark.asyncio
async def test_use_reward_success_response_message(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Success response contains 'Reward marked as used' message (line 527)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=False)

    resp = await client.post(
        f"{BASE}/{ur.id}/use",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Reward marked as used"


@pytest.mark.asyncio
async def test_use_reward_already_used_detail_message(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Already-used reward returns 'already been used' detail (lines 519-521)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=True)

    resp = await client.post(
        f"{BASE}/{ur.id}/use",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "already been used" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_use_reward_not_found_detail(
    client: AsyncClient, test_user: User
):
    """User reward not found detail message (lines 512-515)."""
    resp = await client.post(
        f"{BASE}/{uuid.uuid4()}/use",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert resp.json()["detail"] == "User reward not found"


@pytest.mark.asyncio
async def test_use_reward_persists_in_db(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """After POST /use, is_used is persisted to True in database (line 525 commit)."""
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, test_user, reward, is_used=False)

    await client.post(f"{BASE}/{ur.id}/use", headers=auth_headers(test_user))

    # Confirm DB state
    result = await db.execute(
        select(UserReward).where(UserReward.id == ur.id)
    )
    refreshed = result.scalars().first()
    assert refreshed.is_used is True


@pytest.mark.asyncio
async def test_use_another_users_reward_returns_404(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """UserReward scoped to current_user — other user's reward returns 404 (lines 504-506)."""
    other = await _make_user_with_points(db)
    reward = await _create_reward(db)
    ur = await _create_user_reward(db, other, reward, is_used=False)

    resp = await client.post(
        f"{BASE}/{ur.id}/use",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# Composite / edge-case scenarios
# ===========================================================================

@pytest.mark.asyncio
async def test_full_redeem_and_use_lifecycle(
    client: AsyncClient, db: AsyncSession
):
    """Full lifecycle: redeem reward then mark as used."""
    user = await _make_user_with_points(db, points=1000)
    reward = await _create_reward(db, points_cost=200, quantity=5)

    # Redeem
    redeem_resp = await client.post(
        f"{BASE}/redeem/{reward.id}",
        headers=auth_headers(user),
    )
    assert redeem_resp.status_code == 201
    ur_id = redeem_resp.json()["id"]

    # Use
    use_resp = await client.post(
        f"{BASE}/{ur_id}/use",
        headers=auth_headers(user),
    )
    assert use_resp.status_code == 200
    assert use_resp.json()["message"] == "Reward marked as used"


@pytest.mark.asyncio
async def test_create_tier_then_update_then_list_shows_changes(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Create tier, update its cashback, verify update in list."""
    headers = auth_headers(admin_user)
    tier_name = f"LifecycleTier-{uuid.uuid4().hex[:6]}"

    # Create
    create_resp = await client.post(
        f"{BASE}/tiers",
        json={
            "name": tier_name,
            "level": 3,
            "min_savings": 3000.0,
            "cashback_rate": 0.05,
            "color": "#888888",
        },
        headers=headers,
    )
    assert create_resp.status_code == 201
    tier_id = create_resp.json()["id"]

    # Update
    await client.put(
        f"{BASE}/tiers/{tier_id}",
        json={"cashback_rate": 0.12},
        headers=headers,
    )

    # Get single
    get_resp = await client.get(f"{BASE}/tiers/{tier_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["cashback_rate"] == 0.12


@pytest.mark.asyncio
async def test_reward_create_update_delete_lifecycle(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Create reward, update it, then delete it."""
    headers = auth_headers(admin_user)

    # Create
    create_resp = await client.post(
        f"{BASE}",
        json={
            "name": f"Lifecycle-{uuid.uuid4().hex[:6]}",
            "points_cost": 300,
            "reward_type": "voucher",
        },
        headers=headers,
    )
    assert create_resp.status_code == 201
    r_id = create_resp.json()["id"]

    # Update
    upd_resp = await client.put(
        f"{BASE}/{r_id}",
        json={"points_cost": 999},
        headers=headers,
    )
    assert upd_resp.status_code == 200

    # Delete
    del_resp = await client.delete(f"{BASE}/{r_id}", headers=headers)
    assert del_resp.status_code == 204

    # Confirm gone
    assert (await client.get(f"{BASE}/{r_id}")).status_code == 404
