"""Tests for admin endpoints: dashboard, user list, settings, role-based access."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_dashboard_as_admin(
    client: AsyncClient, admin_user: User
):
    """Admin can access the dashboard endpoint."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/admin/dashboard", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total_users" in data
    assert "total_bookings" in data
    assert "total_revenue" in data
    assert "pending_tickets" in data
    assert data["system_health"] == "healthy"


@pytest.mark.asyncio
async def test_dashboard_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot access admin dashboard."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/admin/dashboard", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_dashboard_forbidden_for_support_agent(
    client: AsyncClient, staff_user: User
):
    """Support agent cannot access admin dashboard (requires ADMIN or SUPER_ADMIN)."""
    headers = auth_headers(staff_user)
    resp = await client.get("/api/v1/admin/dashboard", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_dashboard_unauthenticated(client: AsyncClient):
    """Dashboard without auth returns 401."""
    resp = await client.get("/api/v1/admin/dashboard")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_users_as_admin(
    client: AsyncClient,
    admin_user: User,
    test_user: User,
    test_user2: User,
):
    """Admin can list all users."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/admin/users", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 3  # admin + test_user + test_user2
    assert len(data["items"]) >= 3


@pytest.mark.asyncio
async def test_list_users_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot list users."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/admin/users", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_system_settings(client: AsyncClient, admin_user: User):
    """Admin can get system settings."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/admin/settings", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "maintenance_mode" in data
    assert "api_rate_limit" in data


@pytest.mark.asyncio
async def test_get_system_status(client: AsyncClient, admin_user: User):
    """Admin can check system status."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/admin/status", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "healthy"
