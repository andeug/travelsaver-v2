"""Tests for NotificationService — direct service-layer tests."""
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.notification import Notification
from app.models.user import User
from app.services.notification_service import (
    NotificationService,
    SendNotificationRequest,
    NotificationChannel,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_notification(
    db: AsyncSession, user_id: uuid.UUID, title: str = "Test", is_read: bool = False,
) -> Notification:
    """Insert a notification directly."""
    n = Notification(
        user_id=user_id,
        title=title,
        message=f"Message for {title}",
        notification_type="info",
        is_read=is_read,
    )
    db.add(n)
    await db.flush()
    return n


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_in_app_notification(
    db: AsyncSession, test_user: User,
):
    """send_to_user creates a persisted in-app notification."""
    svc = NotificationService(db)
    nid = await svc.send_to_user(
        user_id=str(test_user.id),
        title="Welcome",
        message="Welcome to TravelSaver!",
        notification_type="welcome",
        action_url="/dashboard",
    )

    assert nid  # non-empty string

    notif = (await db.execute(
        select(Notification).where(Notification.id == uuid.UUID(nid))
    )).scalars().first()
    assert notif is not None
    assert notif.user_id == test_user.id
    assert notif.title == "Welcome"
    assert notif.is_read is False
    assert notif.action_url == "/dashboard"


@pytest.mark.asyncio
async def test_mark_as_read(
    db: AsyncSession, test_user: User,
):
    """mark_read sets is_read=True on a specific notification."""
    svc = NotificationService(db)
    n = await _create_notification(db, test_user.id, title="Unread")

    assert n.is_read is False
    result = await svc.mark_read(test_user.id, n.id)
    assert result is True

    await db.refresh(n)
    assert n.is_read is True


@pytest.mark.asyncio
async def test_mark_all_read(
    db: AsyncSession, test_user: User,
):
    """mark_all_read marks every unread notification for the user."""
    svc = NotificationService(db)

    await _create_notification(db, test_user.id, title="N1")
    await _create_notification(db, test_user.id, title="N2")
    await _create_notification(db, test_user.id, title="N3", is_read=True)

    count = await svc.mark_all_read(test_user.id)
    assert count == 2  # only the two unread ones

    # Verify all are now read
    unread = await svc.get_unread_count(test_user.id)
    assert unread == 0


@pytest.mark.asyncio
async def test_unread_count(
    db: AsyncSession, test_user: User,
):
    """get_unread_count returns the correct count."""
    svc = NotificationService(db)

    await _create_notification(db, test_user.id, title="A")
    await _create_notification(db, test_user.id, title="B")
    await _create_notification(db, test_user.id, title="C", is_read=True)

    count = await svc.get_unread_count(test_user.id)
    assert count == 2


@pytest.mark.asyncio
async def test_broadcast_to_all_users(
    db: AsyncSession, test_user: User, test_user2: User,
):
    """broadcast sends a notification to every active user."""
    svc = NotificationService(db)

    result = await svc.broadcast(
        title="System Update",
        message="Scheduled maintenance tonight.",
        notification_type="system",
    )

    assert result["sent"] >= 2
    assert result["failed"] == 0

    # Verify both users received notifications
    for uid in (test_user.id, test_user2.id):
        notifs, total = await svc.get_user_notifications(uid)
        titles = [n.title for n in notifs]
        assert "System Update" in titles


@pytest.mark.asyncio
async def test_notification_preferences(
    db: AsyncSession, test_user: User,
):
    """Notification service handles multi-channel send via the send() method."""
    svc = NotificationService(db)

    request = SendNotificationRequest(
        user_id=str(test_user.id),
        title="Booking Alert",
        message="Your booking is confirmed!",
        notification_type="booking_confirmed",
        channels=[NotificationChannel.IN_APP, NotificationChannel.EMAIL],
        priority="high",
    )
    result = await svc.send(request)

    assert len(result.results) == 2

    in_app_result = next(r for r in result.results if r.channel == "in_app")
    assert in_app_result.success is True
    assert result.notification_id is not None

    email_result = next(r for r in result.results if r.channel == "email")
    assert email_result.success is True  # falls back to demo/log mode
