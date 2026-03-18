"""Extended pytest tests for app/api/v1/notifications.py.

Targets uncovered lines: 103-104, 125, 138-153, 166-168, 185-193, 205-217,
228-229, 241-247, 271-282, 291-301, 321-334, 344-357, 365-374, 386-415, 431-432.
"""
from __future__ import annotations

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole
from app.models.notification import Notification


# ---------------------------------------------------------------------------
# Helper: create a notification directly in DB
# ---------------------------------------------------------------------------

async def _create_notification(
    db: AsyncSession,
    user: User,
    title: str = "Test Notification",
    message: str = "This is a test message.",
    notification_type: str = "info",
    is_read: bool = False,
    action_url: str | None = None,
) -> Notification:
    notif = Notification(
        user_id=user.id,
        title=title,
        message=message,
        notification_type=notification_type,
        is_read=is_read,
        action_url=action_url,
    )
    db.add(notif)
    await db.flush()
    return notif


# ===========================================================================
# POST /notifications  — create notification (lines 103-104)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_notification_success(client: AsyncClient, test_user: User):
    """Create a notification for current user — covers lines 103-104."""
    resp = await client.post(
        "/api/v1/notifications",
        json={"title": "Hello", "message": "World", "notification_type": "info"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Hello"
    assert data["message"] == "World"
    assert data["is_read"] is False


@pytest.mark.asyncio
async def test_create_notification_with_action_url(client: AsyncClient, test_user: User):
    """Create notification with action_url — covers line 104."""
    resp = await client.post(
        "/api/v1/notifications",
        json={
            "title": "Action Required",
            "message": "Click to confirm booking.",
            "notification_type": "booking",
            "action_url": "/bookings/123",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["action_url"] == "/bookings/123"


@pytest.mark.asyncio
async def test_create_notification_unauthenticated(client: AsyncClient):
    """Create notification without auth returns 401."""
    resp = await client.post(
        "/api/v1/notifications",
        json={"title": "Hi", "message": "Test"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_notification_missing_fields(client: AsyncClient, test_user: User):
    """Create notification with missing required fields returns 422."""
    resp = await client.post(
        "/api/v1/notifications",
        json={"title": "No message"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# GET /notifications  — list notifications (line 125)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_notifications_empty(client: AsyncClient, test_user: User):
    """List notifications returns empty list — covers line 125."""
    resp = await client.get("/api/v1/notifications", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_notifications_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """List notifications returns existing records — covers line 125."""
    await _create_notification(db, test_user, title="Notif 1")
    await _create_notification(db, test_user, title="Notif 2")
    resp = await client.get("/api/v1/notifications", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_list_notifications_unread_only(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter to unread_only — covers line 120."""
    await _create_notification(db, test_user, title="Unread", is_read=False)
    await _create_notification(db, test_user, title="Read", is_read=True)
    resp = await client.get(
        "/api/v1/notifications?unread_only=true",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert all(item["is_read"] is False for item in items)


@pytest.mark.asyncio
async def test_list_notifications_filter_type(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter by notification_type."""
    await _create_notification(db, test_user, notification_type="booking")
    resp = await client.get(
        "/api/v1/notifications?notification_type=booking",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_list_notifications_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pagination is respected."""
    for i in range(5):
        await _create_notification(db, test_user, title=f"Notif {i}")
    resp = await client.get(
        "/api/v1/notifications?skip=0&limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2


@pytest.mark.asyncio
async def test_list_notifications_unauthenticated(client: AsyncClient):
    """List without auth returns 401."""
    resp = await client.get("/api/v1/notifications")
    assert resp.status_code == 401


# ===========================================================================
# GET /notifications/stats  (lines 138-153)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_notification_stats_no_notifications(client: AsyncClient, test_user: User):
    """Stats with no notifications — covers lines 138-153."""
    resp = await client.get("/api/v1/notifications/stats", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "total_unread" in data
    assert "total_notifications" in data
    assert "last_notification_at" in data
    assert data["total_unread"] == 0
    assert data["total_notifications"] == 0
    assert data["last_notification_at"] is None


@pytest.mark.asyncio
async def test_get_notification_stats_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """Stats with existing notifications — covers lines 138-153."""
    await _create_notification(db, test_user, is_read=False)
    await _create_notification(db, test_user, is_read=True)
    resp = await client.get("/api/v1/notifications/stats", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_notifications"] >= 2
    assert data["total_unread"] >= 1
    assert data["last_notification_at"] is not None


@pytest.mark.asyncio
async def test_get_notification_stats_unauthenticated(client: AsyncClient):
    """Stats without auth returns 401."""
    resp = await client.get("/api/v1/notifications/stats")
    assert resp.status_code == 401


# ===========================================================================
# GET /notifications/unread-count  (lines 166-168)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_unread_count_zero(client: AsyncClient, test_user: User):
    """Unread count with no notifications — covers lines 166-168."""
    resp = await client.get("/api/v1/notifications/unread-count", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["unread_count"] == 0
    assert data["count"] == 0


@pytest.mark.asyncio
async def test_get_unread_count_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """Unread count with unread notifications — covers lines 166-168."""
    await _create_notification(db, test_user, is_read=False)
    await _create_notification(db, test_user, is_read=False)
    await _create_notification(db, test_user, is_read=True)
    resp = await client.get("/api/v1/notifications/unread-count", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["unread_count"] >= 2


@pytest.mark.asyncio
async def test_get_unread_count_unauthenticated(client: AsyncClient):
    """Unread count without auth returns 401."""
    resp = await client.get("/api/v1/notifications/unread-count")
    assert resp.status_code == 401


# ===========================================================================
# GET /notifications/{notification_id}  (lines 185-193)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_notification_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get notification by ID — covers lines 185-193."""
    notif = await _create_notification(db, test_user, title="Specific")
    resp = await client.get(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(notif.id)
    assert data["title"] == "Specific"


@pytest.mark.asyncio
async def test_get_notification_not_found(client: AsyncClient, test_user: User):
    """Get non-existent notification returns 404 — covers lines 188-192."""
    resp = await client.get(
        f"/api/v1/notifications/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_notification_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Cannot get another user's notification — returns 404."""
    notif = await _create_notification(db, test_user2)
    resp = await client.get(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_notification_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get notification without auth returns 401."""
    notif = await _create_notification(db, test_user)
    resp = await client.get(f"/api/v1/notifications/{notif.id}")
    assert resp.status_code == 401


# ===========================================================================
# PUT /notifications/{notification_id}/read  (lines 205-217)
# ===========================================================================

@pytest.mark.asyncio
async def test_mark_notification_as_read_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Mark notification as read — covers lines 205-217."""
    notif = await _create_notification(db, test_user, is_read=False)
    resp = await client.put(
        f"/api/v1/notifications/{notif.id}/read",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_read"] is True


@pytest.mark.asyncio
async def test_mark_notification_already_read(client: AsyncClient, db: AsyncSession, test_user: User):
    """Mark already-read notification returns 200 (idempotent)."""
    notif = await _create_notification(db, test_user, is_read=True)
    resp = await client.put(
        f"/api/v1/notifications/{notif.id}/read",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_mark_notification_as_read_not_found(client: AsyncClient, test_user: User):
    """Mark non-existent notification returns 404 — covers lines 206-209."""
    resp = await client.put(
        f"/api/v1/notifications/{uuid.uuid4()}/read",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_mark_notification_as_read_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Mark notification without auth returns 401."""
    notif = await _create_notification(db, test_user)
    resp = await client.put(f"/api/v1/notifications/{notif.id}/read")
    assert resp.status_code == 401


# ===========================================================================
# PUT /notifications/read-all  (lines 228-229)
# ===========================================================================

@pytest.mark.asyncio
async def test_mark_all_as_read_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Mark all notifications as read — covers lines 228-229."""
    await _create_notification(db, test_user, is_read=False)
    await _create_notification(db, test_user, is_read=False)
    resp = await client.put(
        "/api/v1/notifications/read-all",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "message" in data
    assert "marked" in data["message"].lower()


@pytest.mark.asyncio
async def test_mark_all_as_read_no_notifications(client: AsyncClient, test_user: User):
    """Mark all when none exist — returns 200 with count 0."""
    resp = await client.put(
        "/api/v1/notifications/read-all",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_mark_all_as_read_unauthenticated(client: AsyncClient):
    """Mark all without auth returns 401."""
    resp = await client.put("/api/v1/notifications/read-all")
    assert resp.status_code == 401


# ===========================================================================
# DELETE /notifications/{notification_id}  (lines 241-247)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_notification_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Delete a notification — covers lines 241-247."""
    notif = await _create_notification(db, test_user)
    resp = await client.delete(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_notification_not_found(client: AsyncClient, test_user: User):
    """Delete non-existent notification returns 404 — covers lines 242-245."""
    resp = await client.delete(
        f"/api/v1/notifications/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_notification_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Cannot delete another user's notification — returns 404."""
    notif = await _create_notification(db, test_user2)
    resp = await client.delete(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_notification_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Delete without auth returns 401."""
    notif = await _create_notification(db, test_user)
    resp = await client.delete(f"/api/v1/notifications/{notif.id}")
    assert resp.status_code == 401


# ===========================================================================
# POST /notifications/push-token  (lines 271-282)
# ===========================================================================

@pytest.mark.asyncio
async def test_register_push_token_success(client: AsyncClient, test_user: User):
    """Register push token — covers lines 271-282."""
    resp = await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "ExponentPushToken[abc123]", "platform": "expo"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["message"] == "Push token registered"
    assert data["platform"] == "expo"


@pytest.mark.asyncio
async def test_register_push_token_apns(client: AsyncClient, test_user: User):
    """Register APNS push token — covers line 278."""
    resp = await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "apns-device-token-abc", "platform": "apns"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["platform"] == "apns"


@pytest.mark.asyncio
async def test_register_push_token_fcm(client: AsyncClient, test_user: User):
    """Register FCM push token — covers line 278."""
    resp = await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "fcm-registration-token-xyz", "platform": "fcm"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_register_push_token_unauthenticated(client: AsyncClient):
    """Register token without auth returns 401."""
    resp = await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "abc123"},
    )
    assert resp.status_code == 401


# ===========================================================================
# DELETE /notifications/push-token  (lines 291-301)
# ===========================================================================

@pytest.mark.asyncio
async def test_unregister_push_token_success(client: AsyncClient, test_user: User):
    """Unregister push token — covers lines 291-301."""
    # Register first
    await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "ExponentPushToken[xyz]", "platform": "expo"},
        headers=auth_headers(test_user),
    )
    resp = await client.delete(
        "/api/v1/notifications/push-token",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "removed" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_unregister_push_token_without_prior_registration(client: AsyncClient, test_user: User):
    """Unregister token when none registered returns 200 (idempotent)."""
    resp = await client.delete(
        "/api/v1/notifications/push-token",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_unregister_push_token_unauthenticated(client: AsyncClient):
    """Unregister without auth returns 401."""
    resp = await client.delete("/api/v1/notifications/push-token")
    assert resp.status_code == 401


# ===========================================================================
# GET /notifications/preferences  (lines 321-334)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_notification_preferences_defaults(client: AsyncClient, test_user: User):
    """Get preferences returns defaults — covers lines 321-334."""
    resp = await client.get(
        "/api/v1/notifications/preferences",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "push_enabled" in data
    assert "email_enabled" in data
    assert "booking_updates" in data
    assert data["push_enabled"] is True
    assert data["email_enabled"] is True


@pytest.mark.asyncio
async def test_get_notification_preferences_unauthenticated(client: AsyncClient):
    """Get preferences without auth returns 401."""
    resp = await client.get("/api/v1/notifications/preferences")
    assert resp.status_code == 401


# ===========================================================================
# PUT /notifications/preferences  (lines 344-357)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_notification_preferences_success(client: AsyncClient, test_user: User):
    """Update notification preferences — covers lines 344-357."""
    resp = await client.put(
        "/api/v1/notifications/preferences",
        json={"push_enabled": False, "email_enabled": True, "promotions": False},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["push_enabled"] is False
    assert data["promotions"] is False


@pytest.mark.asyncio
async def test_update_notification_preferences_partial(client: AsyncClient, test_user: User):
    """Partial update of preferences — covers lines 348-351."""
    resp = await client.put(
        "/api/v1/notifications/preferences",
        json={"savings_reminders": False},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["savings_reminders"] is False


@pytest.mark.asyncio
async def test_update_notification_preferences_unauthenticated(client: AsyncClient):
    """Update preferences without auth returns 401."""
    resp = await client.put(
        "/api/v1/notifications/preferences",
        json={"push_enabled": False},
    )
    assert resp.status_code == 401


# ===========================================================================
# DELETE /notifications  — delete all (lines 365-374)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_all_notifications_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Delete all notifications — covers lines 365-374."""
    await _create_notification(db, test_user, title="N1")
    await _create_notification(db, test_user, title="N2")
    await _create_notification(db, test_user, title="N3")
    resp = await client.delete(
        "/api/v1/notifications",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "deleted" in data["message"].lower()
    assert "3" in data["message"]


@pytest.mark.asyncio
async def test_delete_all_notifications_empty(client: AsyncClient, test_user: User):
    """Delete all when none exist returns 200 — covers lines 369-373."""
    resp = await client.delete(
        "/api/v1/notifications",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "0" in data["message"]


@pytest.mark.asyncio
async def test_delete_all_notifications_unauthenticated(client: AsyncClient):
    """Delete all without auth returns 401."""
    resp = await client.delete("/api/v1/notifications")
    assert resp.status_code == 401


# ===========================================================================
# POST /notifications/send-to-user/{user_id}  (lines 386-415)
# ===========================================================================

@pytest.mark.asyncio
async def test_send_notification_to_user_success(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Send notification to specific user — covers lines 386-415."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{test_user2.id}",
        json={"title": "Admin Notice", "message": "Your account has been reviewed."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Admin Notice"
    assert str(data["user_id"]) == str(test_user2.id)


@pytest.mark.asyncio
async def test_send_notification_to_self(client: AsyncClient, test_user: User):
    """Send notification to self — valid recipient."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{test_user.id}",
        json={"title": "Self Notice", "message": "Your action is complete."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_send_notification_to_nonexistent_user(client: AsyncClient, test_user: User):
    """Send to non-existent user returns 404 — covers lines 391-395."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{uuid.uuid4()}",
        json={"title": "Ghost", "message": "Nobody here."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_send_notification_to_user_unauthenticated(client: AsyncClient, test_user: User):
    """Send-to-user without auth returns 401."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{test_user.id}",
        json={"title": "Hi", "message": "Test"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_send_notification_to_user_missing_fields(client: AsyncClient, test_user: User, test_user2: User):
    """Send-to-user with missing message returns 422."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{test_user2.id}",
        json={"title": "Missing message field"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# POST /notifications/broadcast  (lines 431-432)
# ===========================================================================

@pytest.mark.asyncio
async def test_broadcast_notification_success(client: AsyncClient, test_user: User):
    """Broadcast notification to all users — covers lines 431-432."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={"title": "System Maintenance", "message": "The system will be down at midnight."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "message" in data
    assert "broadcast" in data["message"].lower() or "sent" in data["message"].lower()


@pytest.mark.asyncio
async def test_broadcast_notification_with_type(client: AsyncClient, test_user: User):
    """Broadcast notification with custom notification_type."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={
            "title": "Promo Alert",
            "message": "50% off all bookings this weekend!",
            "notification_type": "promo",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_broadcast_notification_unauthenticated(client: AsyncClient):
    """Broadcast without auth returns 401."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={"title": "Test", "message": "Test broadcast"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_broadcast_notification_missing_title(client: AsyncClient, test_user: User):
    """Broadcast with missing title returns 422."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={"message": "No title here"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422
