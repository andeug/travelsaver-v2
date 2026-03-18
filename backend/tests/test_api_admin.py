"""Tests for app/api/v1/admin.py endpoints."""
import uuid
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserRole, UserProfile, StaffProfile
from app.models.content import ThemeConfig
from app.models.guide import TourismGuide, GuideStatus
from app.core.security import hash_password
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_admin(db: AsyncSession) -> User:
    u = User(
        email=f"admin-adm-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Admin",
        last_name="User",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


async def _seed_regular_admin(db: AsyncSession) -> User:
    u = User(
        email=f"admin-reg-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="RegAdmin",
        last_name="User",
        role=UserRole.ADMIN,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


async def _seed_staff_profile(db: AsyncSession, user: User) -> StaffProfile:
    s = StaffProfile(
        user_id=user.id,
        department="Support",
        position="Agent",
        employee_id=f"EMP-{uuid.uuid4().hex[:6].upper()}",
        max_ticket_capacity=20,
    )
    db.add(s)
    await db.flush()
    return s


async def _seed_theme(db: AsyncSession, name_suffix: str = "") -> ThemeConfig:
    name = f"test-theme-{uuid.uuid4().hex[:6]}{name_suffix}"
    t = ThemeConfig(
        name=name,
        display_name=f"Test Theme {name_suffix}",
        primary_color="#1a73e8",
        secondary_color="#34a853",
        accent_color="#fbbc05",
        background_color="#ffffff",
        text_color="#202124",
    )
    db.add(t)
    await db.flush()
    return t


async def _seed_guide(db: AsyncSession) -> TourismGuide:
    g = TourismGuide(
        first_name="Test",
        last_name=f"Guide-{uuid.uuid4().hex[:6]}",
        email=f"guide-{uuid.uuid4().hex[:8]}@test.com",
        languages="English",
        country="Kenya",
        city="Nairobi",
        hourly_rate=500.0,
        daily_rate=3000.0,
        status=GuideStatus.AVAILABLE,
    )
    db.add(g)
    await db.flush()
    return g


# ===========================================================================
# DASHBOARD
# ===========================================================================

@pytest.mark.asyncio
async def test_get_admin_dashboard(client: AsyncClient, db: AsyncSession):
    """GET /admin/dashboard returns dashboard metrics."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/dashboard", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "total_users" in data
    assert "total_bookings" in data
    assert "system_health" in data
    assert data["system_health"] == "healthy"


@pytest.mark.asyncio
async def test_get_admin_dashboard_forbidden_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /admin/dashboard returns 403 for regular users."""
    resp = await client.get("/api/v1/admin/dashboard", headers=auth_headers(test_user))
    assert resp.status_code == 403


# ===========================================================================
# USER MANAGEMENT
# ===========================================================================

@pytest.mark.asyncio
async def test_list_all_users(client: AsyncClient, db: AsyncSession):
    """GET /admin/users returns all users."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/users", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_list_all_users_filter_by_role(client: AsyncClient, db: AsyncSession):
    """GET /admin/users?role=user filters by role."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/admin/users?role=user",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(u["role"] == "user" for u in data["items"])


@pytest.mark.asyncio
async def test_list_all_users_filter_by_active(client: AsyncClient, db: AsyncSession):
    """GET /admin/users?is_active=true filters by active status."""
    admin = await _seed_admin(db)
    resp = await client.get(
        "/api/v1/admin/users?is_active=true",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(u["is_active"] for u in data["items"])


@pytest.mark.asyncio
async def test_list_all_users_forbidden_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /admin/users returns 403 for regular users."""
    resp = await client.get("/api/v1/admin/users", headers=auth_headers(test_user))
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_change_user_role_success(client: AsyncClient, db: AsyncSession):
    """PUT /admin/users/{id}/role changes user role."""
    super_admin = await _seed_admin(db)
    target = User(
        email=f"target-role-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Target123!"),
        first_name="Target",
        last_name="Role",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()

    resp = await client.put(
        f"/api/v1/admin/users/{target.id}/role?new_role=support_agent",
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "support_agent" in data["message"]


@pytest.mark.asyncio
async def test_change_user_role_not_found(client: AsyncClient, db: AsyncSession):
    """PUT /admin/users/{id}/role returns 404 for unknown user."""
    super_admin = await _seed_admin(db)
    resp = await client.put(
        f"/api/v1/admin/users/{uuid.uuid4()}/role?new_role=user",
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_change_user_role_invalid_role(client: AsyncClient, db: AsyncSession):
    """PUT /admin/users/{id}/role returns 400 for invalid role."""
    super_admin = await _seed_admin(db)
    target = User(
        email=f"target-inv-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Target123!"),
        first_name="Target",
        last_name="Inv",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()

    resp = await client.put(
        f"/api/v1/admin/users/{target.id}/role?new_role=invalid_role_xyz",
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_change_user_role_forbidden_regular_admin(
    client: AsyncClient, db: AsyncSession
):
    """PUT /admin/users/{id}/role returns 403 for non-super_admin."""
    admin = await _seed_regular_admin(db)
    target = User(
        email=f"target-adm-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Target123!"),
        first_name="Target",
        last_name="Adm",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()

    resp = await client.put(
        f"/api/v1/admin/users/{target.id}/role?new_role=user",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 403


# ===========================================================================
# STAFF PROFILES
# ===========================================================================

@pytest.mark.asyncio
async def test_create_staff_profile_success(client: AsyncClient, db: AsyncSession):
    """POST /admin/users/{id}/staff creates staff profile."""
    super_admin = await _seed_admin(db)
    target = User(
        email=f"target-staff-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Target123!"),
        first_name="Staff",
        last_name="Target",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()

    resp = await client.post(
        f"/api/v1/admin/users/{target.id}/staff",
        json={
            "department": "Customer Support",
            "position": "Agent",
            "employee_id": f"EMP-{uuid.uuid4().hex[:6].upper()}",
            "max_ticket_capacity": 25,
        },
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["department"] == "Customer Support"


@pytest.mark.asyncio
async def test_create_staff_profile_user_not_found(
    client: AsyncClient, db: AsyncSession
):
    """POST /admin/users/{id}/staff returns 404 for unknown user."""
    super_admin = await _seed_admin(db)
    resp = await client.post(
        f"/api/v1/admin/users/{uuid.uuid4()}/staff",
        json={
            "department": "Support",
            "position": "Agent",
            "employee_id": "EMP-XXX",
        },
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_staff_profile_conflict(client: AsyncClient, db: AsyncSession):
    """POST /admin/users/{id}/staff returns 409 if profile already exists."""
    super_admin = await _seed_admin(db)
    target = User(
        email=f"target-dup-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Target123!"),
        first_name="Dup",
        last_name="Staff",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()
    await _seed_staff_profile(db, target)

    resp = await client.post(
        f"/api/v1/admin/users/{target.id}/staff",
        json={
            "department": "Support",
            "position": "Agent",
            "employee_id": f"EMP-{uuid.uuid4().hex[:6].upper()}",
        },
        headers=auth_headers(super_admin),
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_list_staff(client: AsyncClient, db: AsyncSession):
    """GET /admin/staff returns staff list."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/staff", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_list_staff_with_department_filter(
    client: AsyncClient, db: AsyncSession
):
    """GET /admin/staff?department=Support filters by department."""
    admin = await _seed_admin(db)
    target = User(
        email=f"staff-dep-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Staff123!"),
        first_name="Dep",
        last_name="Staff",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()
    await _seed_staff_profile(db, target)

    resp = await client.get(
        "/api/v1/admin/staff?department=Support",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_get_staff_success(client: AsyncClient, db: AsyncSession):
    """GET /admin/staff/{id} returns staff profile."""
    admin = await _seed_admin(db)
    target = User(
        email=f"staff-get-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Staff123!"),
        first_name="Get",
        last_name="Staff",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()
    staff = await _seed_staff_profile(db, target)

    resp = await client.get(
        f"/api/v1/admin/staff/{staff.id}",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["department"] == "Support"


@pytest.mark.asyncio
async def test_get_staff_not_found(client: AsyncClient, db: AsyncSession):
    """GET /admin/staff/{id} returns 404 for unknown staff."""
    admin = await _seed_admin(db)
    resp = await client.get(
        f"/api/v1/admin/staff/{uuid.uuid4()}",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_staff_success(client: AsyncClient, db: AsyncSession):
    """PUT /admin/staff/{id} updates staff profile."""
    admin = await _seed_admin(db)
    target = User(
        email=f"staff-upd-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Staff123!"),
        first_name="Upd",
        last_name="Staff",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(target)
    await db.flush()
    p = UserProfile(user_id=target.id, country="Kenya")
    db.add(p)
    await db.flush()
    staff = await _seed_staff_profile(db, target)

    resp = await client.put(
        f"/api/v1/admin/staff/{staff.id}",
        json={"position": "Senior Agent", "max_ticket_capacity": 30},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["position"] == "Senior Agent"


@pytest.mark.asyncio
async def test_update_staff_not_found(client: AsyncClient, db: AsyncSession):
    """PUT /admin/staff/{id} returns 404 for unknown staff."""
    admin = await _seed_admin(db)
    resp = await client.put(
        f"/api/v1/admin/staff/{uuid.uuid4()}",
        json={"position": "Manager"},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


# ===========================================================================
# THEMES
# ===========================================================================

@pytest.mark.asyncio
async def test_list_admin_themes(client: AsyncClient, db: AsyncSession):
    """GET /admin/themes returns themes list."""
    admin = await _seed_admin(db)
    await _seed_theme(db)

    resp = await client.get("/api/v1/admin/themes", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1


@pytest.mark.asyncio
async def test_set_default_theme(client: AsyncClient, db: AsyncSession):
    """POST /admin/themes/{id}/set-default sets theme as default."""
    admin = await _seed_admin(db)
    theme = await _seed_theme(db)

    resp = await client.post(
        f"/api/v1/admin/themes/{theme.id}/set-default",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Theme set as default"


@pytest.mark.asyncio
async def test_set_default_theme_not_found(client: AsyncClient, db: AsyncSession):
    """POST /admin/themes/{id}/set-default returns 404 for unknown theme."""
    admin = await _seed_admin(db)
    resp = await client.post(
        f"/api/v1/admin/themes/{uuid.uuid4()}/set-default",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


# ===========================================================================
# SYSTEM SETTINGS AND STATUS
# ===========================================================================

@pytest.mark.asyncio
async def test_get_system_settings(client: AsyncClient, db: AsyncSession):
    """GET /admin/settings returns system settings."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/settings", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "maintenance_mode" in data
    assert "session_timeout" in data


@pytest.mark.asyncio
async def test_update_system_settings(client: AsyncClient, db: AsyncSession):
    """PUT /admin/settings updates settings (super admin)."""
    admin = await _seed_admin(db)
    resp = await client.put(
        "/api/v1/admin/settings",
        json={"maintenance_mode": True, "session_timeout": 7200},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "updated_fields" in data


@pytest.mark.asyncio
async def test_get_system_status(client: AsyncClient, db: AsyncSession):
    """GET /admin/status returns system status."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/status", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "status" in data
    assert "database" in data
    assert data["api_status"] == "healthy"


@pytest.mark.asyncio
async def test_start_maintenance(client: AsyncClient, db: AsyncSession):
    """POST /admin/maintenance/start starts maintenance mode."""
    admin = await _seed_admin(db)
    resp = await client.post(
        "/api/v1/admin/maintenance/start?reason=Upgrade",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "Maintenance mode started" in data["message"]


@pytest.mark.asyncio
async def test_end_maintenance(client: AsyncClient, db: AsyncSession):
    """POST /admin/maintenance/end ends maintenance mode."""
    admin = await _seed_admin(db)
    resp = await client.post(
        "/api/v1/admin/maintenance/end",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    assert "ended" in resp.json()["message"]


# ===========================================================================
# PARTNERS (Tourism Guides)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_partners_empty(client: AsyncClient, db: AsyncSession):
    """GET /admin/partners returns empty list when no guides exist."""
    admin = await _seed_admin(db)
    resp = await client.get("/api/v1/admin/partners", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_list_partners_with_data(client: AsyncClient, db: AsyncSession):
    """GET /admin/partners returns list with guide data."""
    admin = await _seed_admin(db)
    await _seed_guide(db)

    resp = await client.get("/api/v1/admin/partners", headers=auth_headers(admin))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    assert len(data["items"]) >= 1
    assert "name" in data["items"][0]
    assert "status" in data["items"][0]


@pytest.mark.asyncio
async def test_list_partners_with_status_filter(client: AsyncClient, db: AsyncSession):
    """GET /admin/partners?status=active filters by status."""
    admin = await _seed_admin(db)
    await _seed_guide(db)

    resp = await client.get(
        "/api/v1/admin/partners?status=active",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_list_partners_with_search(client: AsyncClient, db: AsyncSession):
    """GET /admin/partners?search=X filters by name."""
    admin = await _seed_admin(db)
    g = TourismGuide(
        first_name="Unique",
        last_name="Partner",
        email=f"unique-{uuid.uuid4().hex[:8]}@guide.com",
        languages="English",
        country="Kenya",
        city="Nairobi",
        hourly_rate=600.0,
        daily_rate=4000.0,
        status=GuideStatus.AVAILABLE,
    )
    db.add(g)
    await db.flush()

    resp = await client.get(
        "/api/v1/admin/partners?search=Unique",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_create_partner(client: AsyncClient, db: AsyncSession):
    """POST /admin/partners creates a new tourism guide."""
    admin = await _seed_admin(db)
    resp = await client.post(
        "/api/v1/admin/partners",
        json={
            "name": "Safari Partners Ltd",
            "email": f"safari-{uuid.uuid4().hex[:8]}@partner.com",
            "phone": "+254711111111",
            "description": "Premium safari tours",
            "location": "Nairobi, Kenya",
            "commission_rate": 15.0,
        },
        headers=auth_headers(admin),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "id" in data
    assert data["status"] == "pending"


@pytest.mark.asyncio
async def test_update_partner_status(client: AsyncClient, db: AsyncSession):
    """PUT /admin/partners/{id}/status updates guide status."""
    admin = await _seed_admin(db)
    guide = await _seed_guide(db)

    resp = await client.put(
        f"/api/v1/admin/partners/{guide.id}/status",
        json={"status": "INACTIVE"},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    assert "updated" in resp.json()["message"]


@pytest.mark.asyncio
async def test_update_partner_status_not_found(client: AsyncClient, db: AsyncSession):
    """PUT /admin/partners/{id}/status returns 404 for unknown guide."""
    admin = await _seed_admin(db)
    resp = await client.put(
        f"/api/v1/admin/partners/{uuid.uuid4()}/status",
        json={"status": "ACTIVE"},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_partner_status_invalid_id(client: AsyncClient, db: AsyncSession):
    """PUT /admin/partners/{id}/status returns 400 for invalid UUID."""
    admin = await _seed_admin(db)
    resp = await client.put(
        "/api/v1/admin/partners/not-a-uuid/status",
        json={"status": "ACTIVE"},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_update_partner_commission(client: AsyncClient, db: AsyncSession):
    """PUT /admin/partners/{id}/commission updates commission rate."""
    admin = await _seed_admin(db)
    guide = await _seed_guide(db)

    resp = await client.put(
        f"/api/v1/admin/partners/{guide.id}/commission",
        json={"commission_rate": 18.5},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["commission_rate"] == 18.5


@pytest.mark.asyncio
async def test_update_partner_commission_missing_rate(
    client: AsyncClient, db: AsyncSession
):
    """PUT /admin/partners/{id}/commission returns 400 when commission_rate missing."""
    admin = await _seed_admin(db)
    guide = await _seed_guide(db)

    resp = await client.put(
        f"/api/v1/admin/partners/{guide.id}/commission",
        json={},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_update_partner_commission_not_found(
    client: AsyncClient, db: AsyncSession
):
    """PUT /admin/partners/{id}/commission returns 404 for unknown guide."""
    admin = await _seed_admin(db)
    resp = await client.put(
        f"/api/v1/admin/partners/{uuid.uuid4()}/commission",
        json={"commission_rate": 10.0},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_partner_commission_invalid_id(
    client: AsyncClient, db: AsyncSession
):
    """PUT /admin/partners/{id}/commission returns 400 for invalid UUID."""
    admin = await _seed_admin(db)
    resp = await client.put(
        "/api/v1/admin/partners/invalid-uuid/commission",
        json={"commission_rate": 10.0},
        headers=auth_headers(admin),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_list_partners_forbidden_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /admin/partners returns 403 for regular users."""
    resp = await client.get("/api/v1/admin/partners", headers=auth_headers(test_user))
    assert resp.status_code == 403
