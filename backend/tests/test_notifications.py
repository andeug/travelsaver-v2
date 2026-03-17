"""Tests for notification endpoints: CRUD, mark-read, stats, broadcast."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.notification import Notification
from app.models.user import User
from tests.conftest import auth_headers


def _notification_payload(**overrides) -> dict:
    base = {
        "title": "Payment received",
        "message": "Your deposit of KES 5,000 has been confirmed.",
        "notification_type": "payment",
        "action_url": "/wallet",
    }
    base.update(overrides)
    return base


# ── Create ───────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_create_notification(client: AsyncClient, test_user: User):
    """POST /notifications creates a notification and returns 201."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/notifications",
        json=_notification_payload(),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Payment received"
    assert data["notification_type"] == "payment"
    assert data["is_read"] is False
    assert data["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_create_notification_unauthenticated(client: AsyncClient):
    """POST /notifications without auth returns 401."""
    resp = await client.post(
        "/api/v1/notifications", json=_notification_payload()
    )
    assert resp.status_code == 401


# ── List ─────────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_list_notifications(client: AsyncClient, test_user: User):
    """GET /notifications returns paginated results for the requesting user."""
    headers = auth_headers(test_user)
    # Create two notifications
    await client.post(
        "/api/v1/notifications",
        json=_notification_payload(title="Notif A"),
        headers=headers,
    )
    await client.post(
        "/api/v1/notifications",
        json=_notification_payload(title="Notif B"),
        headers=headers,
    )

    resp = await client.get("/api/v1/notifications", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2


@pytest.mark.asyncio
async def test_list_notifications_unauthenticated(client: AsyncClient):
    """GET /notifications without auth returns 401."""
    resp = await client.get("/api/v1/notifications")
    assert resp.status_code == 401


# ── Get single ───────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_get_notification(client: AsyncClient, test_user: User):
    """GET /notifications/{id} returns the correct notification."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/notifications", json=_notification_payload(), headers=headers
    )
    notif_id = create_resp.json()["id"]

    resp = await client.get(
        f"/api/v1/notifications/{notif_id}", headers=headers
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == notif_id


@pytest.mark.asyncio
async def test_get_notification_not_found(client: AsyncClient, test_user: User):
    """GET /notifications/{non-existent-id} returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(
        f"/api/v1/notifications/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


# ── Mark as read ─────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_mark_notification_as_read(client: AsyncClient, test_user: User):
    """PUT /notifications/{id}/read marks a notification as read."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/notifications", json=_notification_payload(), headers=headers
    )
    notif_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/notifications/{notif_id}/read", headers=headers
    )
    assert resp.status_code == 200
    assert resp.json()["is_read"] is True


@pytest.mark.asyncio
async def test_mark_all_notifications_as_read(
    client: AsyncClient, test_user: User
):
    """PUT /notifications/read-all marks every unread notification as read."""
    headers = auth_headers(test_user)
    # Create two unread notifications
    await client.post(
        "/api/v1/notifications",
        json=_notification_payload(title="Unread 1"),
        headers=headers,
    )
    await client.post(
        "/api/v1/notifications",
        json=_notification_payload(title="Unread 2"),
        headers=headers,
    )

    resp = await client.put("/api/v1/notifications/read-all", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "Marked" in data["message"]


# ── Delete ───────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_delete_notification(client: AsyncClient, test_user: User):
    """DELETE /notifications/{id} removes the notification (204)."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/notifications", json=_notification_payload(), headers=headers
    )
    notif_id = create_resp.json()["id"]

    resp = await client.delete(
        f"/api/v1/notifications/{notif_id}", headers=headers
    )
    assert resp.status_code == 204

    # Confirm it's gone
    get_resp = await client.get(
        f"/api/v1/notifications/{notif_id}", headers=headers
    )
    assert get_resp.status_code == 404


# ── Stats ────────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_notification_stats(client: AsyncClient, test_user: User):
    """GET /notifications/stats returns unread count and totals."""
    headers = auth_headers(test_user)
    # Create a notification (unread by default)
    await client.post(
        "/api/v1/notifications",
        json=_notification_payload(title="Stats notif"),
        headers=headers,
    )

    resp = await client.get("/api/v1/notifications/stats", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total_unread" in data
    assert "total_notifications" in data
    assert data["total_unread"] >= 1
    assert data["total_notifications"] >= 1


# ── Broadcast ────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_broadcast_notification(
    client: AsyncClient, admin_user: User, test_user: User
):
    """POST /notifications/broadcast sends a notification to all active users."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json=_notification_payload(title="System update"),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "Broadcast" in data["message"]


# ── User isolation ───────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_user_cannot_see_other_users_notification(
    client: AsyncClient, test_user: User, test_user2: User
):
    """User2 cannot access User1's notification (returns 404)."""
    h1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/notifications", json=_notification_payload(), headers=h1
    )
    notif_id = create_resp.json()["id"]

    h2 = auth_headers(test_user2)
    resp = await client.get(
        f"/api/v1/notifications/{notif_id}", headers=h2
    )
    assert resp.status_code == 404
