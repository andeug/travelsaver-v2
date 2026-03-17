"""Tests for user endpoints: profile, CRUD, activation, activity logs."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


BASE = "/api/v1/users"


# ---- GET /users/me --------------------------------------------------------

@pytest.mark.asyncio
async def test_get_my_profile(client: AsyncClient, test_user: User):
    """Authenticated user can fetch their own profile."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == test_user.email
    assert data["first_name"] == "Test"
    assert data["last_name"] == "User"
    assert "hashed_password" not in data


@pytest.mark.asyncio
async def test_get_my_profile_includes_profile_object(
    client: AsyncClient, test_user: User
):
    """Response includes nested profile with phone, city, etc."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"] is not None
    assert data["profile"]["phone"] == "+254700000001"
    assert data["profile"]["city"] == "Nairobi"


@pytest.mark.asyncio
async def test_get_my_profile_unauthenticated(client: AsyncClient):
    """Unauthenticated request to /users/me returns 401."""
    resp = await client.get(f"{BASE}/me")
    assert resp.status_code == 401


# ---- PUT /users/me --------------------------------------------------------

@pytest.mark.asyncio
async def test_update_my_profile(client: AsyncClient, test_user: User):
    """Authenticated user can update their own profile fields."""
    headers = auth_headers(test_user)
    resp = await client.put(
        f"{BASE}/me",
        json={"phone": "+254711222333", "city": "Mombasa"},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"]["phone"] == "+254711222333"
    assert data["profile"]["city"] == "Mombasa"


# ---- GET /users/{user_id} (admin only) ------------------------------------

@pytest.mark.asyncio
async def test_get_user_by_id_as_admin(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin can fetch any user by ID."""
    headers = auth_headers(admin_user)
    resp = await client.get(f"{BASE}/{test_user.id}", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == test_user.email
    assert "hashed_password" not in data


@pytest.mark.asyncio
async def test_get_user_by_id_as_regular_user_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Regular user cannot fetch another user by ID (admin-only route)."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/{test_user2.id}", headers=headers)
    assert resp.status_code == 403


# ---- GET /users (list, admin only) ----------------------------------------

@pytest.mark.asyncio
async def test_list_users_as_admin(
    client: AsyncClient, admin_user: User, test_user: User, test_user2: User
):
    """Admin can list all users with pagination metadata."""
    headers = auth_headers(admin_user)
    resp = await client.get(BASE, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 3  # admin + test_user + test_user2


@pytest.mark.asyncio
async def test_list_users_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot list all users."""
    headers = auth_headers(test_user)
    resp = await client.get(BASE, headers=headers)
    assert resp.status_code == 403


# ---- PUT /users/{user_id}/activate & deactivate ---------------------------

@pytest.mark.asyncio
async def test_activate_user_as_admin(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin can activate a user account."""
    headers = auth_headers(admin_user)
    resp = await client.put(f"{BASE}/{test_user.id}/activate", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "User activated successfully"


@pytest.mark.asyncio
async def test_deactivate_user_as_admin(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin can deactivate a user account."""
    headers = auth_headers(admin_user)
    resp = await client.put(f"{BASE}/{test_user.id}/deactivate", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "User deactivated successfully"


# ---- GET /users/{user_id}/activity ----------------------------------------

@pytest.mark.asyncio
async def test_get_own_activity(client: AsyncClient, test_user: User):
    """User can fetch their own activity logs (may be empty)."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/{test_user.id}/activity", headers=headers)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


# ---- GET /users/{user_id}/profile -----------------------------------------

@pytest.mark.asyncio
async def test_get_user_profile_own(client: AsyncClient, test_user: User):
    """Authenticated user can fetch their own full profile."""
    headers = auth_headers(test_user)
    resp = await client.get(f"{BASE}/{test_user.id}/profile", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["phone"] == "+254700000001"


@pytest.mark.asyncio
async def test_get_user_profile_other_user_limited(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Viewing another user's profile returns only public fields."""
    headers = auth_headers(test_user2)
    resp = await client.get(f"{BASE}/{test_user.id}/profile", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "first_name" in data
    assert "phone" not in data
    assert "passport_number" not in data


# ---- DELETE /users/{user_id} (super admin only) ---------------------------

@pytest.mark.asyncio
async def test_delete_user_forbidden_for_regular_user(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Regular user cannot delete another user (super-admin only)."""
    headers = auth_headers(test_user)
    resp = await client.delete(f"{BASE}/{test_user2.id}", headers=headers)
    assert resp.status_code == 403
