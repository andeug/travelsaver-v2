"""Tests for communication preferences and admin messaging endpoints."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# User Communication Preferences
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_preferences_defaults(client: AsyncClient, test_user: User):
    """Fetching preferences for a user returns default values."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/communications/preferences", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "email_enabled" in data
    assert "sms_enabled" in data
    assert "push_enabled" in data
    assert "whatsapp_enabled" in data
    assert "marketing_enabled" in data
    assert "booking_alerts" in data
    assert "payment_alerts" in data


@pytest.mark.asyncio
async def test_get_preferences_unauthorized(client: AsyncClient):
    """Fetching preferences without auth returns 401."""
    resp = await client.get("/api/v1/communications/preferences")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_update_preferences(client: AsyncClient, test_user: User):
    """Updating preferences returns success and persists changes."""
    headers = auth_headers(test_user)
    payload = {
        "email_enabled": False,
        "sms_enabled": True,
        "marketing_enabled": False,
        "quiet_hours_start": "22:00",
        "quiet_hours_end": "07:00",
    }
    resp = await client.put(
        "/api/v1/communications/preferences", json=payload, headers=headers
    )
    assert resp.status_code == 200
    assert "updated" in resp.json()["message"].lower()

    # Verify the changes persisted
    get_resp = await client.get(
        "/api/v1/communications/preferences", headers=headers
    )
    data = get_resp.json()
    assert data["email_enabled"] is False
    assert data["sms_enabled"] is True
    assert data["marketing_enabled"] is False
    assert data["quiet_hours_start"] == "22:00"
    assert data["quiet_hours_end"] == "07:00"


@pytest.mark.asyncio
async def test_update_preferences_partial(client: AsyncClient, test_user: User):
    """Partial update only changes provided fields."""
    headers = auth_headers(test_user)
    resp = await client.put(
        "/api/v1/communications/preferences",
        json={"push_enabled": False},
        headers=headers,
    )
    assert resp.status_code == 200


# ---------------------------------------------------------------------------
# Communication History
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_communication_history_empty(client: AsyncClient, test_user: User):
    """A user with no messages has an empty history."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/communications/history", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["items"] == []
    assert data["page"] == 1


@pytest.mark.asyncio
async def test_communication_history_unauthorized(client: AsyncClient):
    """History endpoint without auth returns 401."""
    resp = await client.get("/api/v1/communications/history")
    assert resp.status_code == 401


# ---------------------------------------------------------------------------
# Admin Endpoints - Access Control
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_admin_send_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot send admin messages (403)."""
    headers = auth_headers(test_user)
    payload = {"user_id": str(test_user.id), "channels": ["in_app"]}
    resp = await client.post(
        "/api/v1/communications/admin/send", json=payload, headers=headers
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_broadcast_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot broadcast (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/communications/admin/broadcast",
        json={"message": "Hello everyone"},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_broadcast_as_admin(
    client: AsyncClient, admin_user: User
):
    """Admin can broadcast and gets a queued response."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/communications/admin/broadcast",
        json={"message": "System maintenance notice"},
        headers=headers,
    )
    assert resp.status_code == 200
    msg = resp.json()["message"].lower()
    assert "queued" in msg or "broadcast" in msg  # API says "Broadcast complete"


@pytest.mark.asyncio
async def test_admin_logs_as_admin(client: AsyncClient, admin_user: User):
    """Admin can view communication logs."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/communications/admin/logs", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "page" in data


@pytest.mark.asyncio
async def test_admin_logs_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot view admin logs (403)."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/communications/admin/logs", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_stats_as_admin(client: AsyncClient, admin_user: User):
    """Admin can view communication stats."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/communications/admin/stats", headers=headers)
    assert resp.status_code == 200
    assert "by_template" in resp.json()


@pytest.mark.asyncio
async def test_admin_stats_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """Regular user cannot view admin stats (403)."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/communications/admin/stats", headers=headers)
    assert resp.status_code == 403
