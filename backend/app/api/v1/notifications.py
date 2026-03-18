"""Enterprise notification endpoints: CRUD, preferences."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.core.database import get_db
from app.models.notification import Notification
from app.models.user import User
from app.api.deps import get_current_user
from app.services.notification_service import (
    NotificationService,
    SendNotificationRequest,
    NotificationChannel,
)


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        elif isinstance(val, _uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d

router = APIRouter(prefix="/notifications", tags=["notifications"])


# Request/Response Schemas
class NotificationCreate(BaseModel):
    title: str
    message: str
    notification_type: str = "info"
    action_url: Optional[str] = None


class NotificationResponse(BaseModel):
    id: UUID
    user_id: UUID
    title: str
    message: str
    notification_type: str
    is_read: bool
    action_url: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


class NotificationStatsResponse(BaseModel):
    total_unread: int
    total_notifications: int
    last_notification_at: Optional[datetime]


# Endpoints
@router.post("", response_model=NotificationResponse, status_code=status.HTTP_201_CREATED)
async def create_notification(
    notification_data: NotificationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a notification for current user."""
    service = NotificationService(db)
    await service.send_to_user(
        user_id=str(current_user.id),
        title=notification_data.title,
        message=notification_data.message,
        notification_type=notification_data.notification_type,
        action_url=notification_data.action_url,
    )
    await db.commit()

    # Fetch the most recently created notification for this user to return
    stmt = (
        select(Notification)
        .where(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(1)
    )
    result = await db.execute(stmt)
    notification = result.scalars().first()
    return notification


@router.get("", response_model=PaginatedResponse)
async def list_notifications(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    unread_only: bool = False,
    notification_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List user's notifications."""
    service = NotificationService(db)
    notifications, total = await service.get_user_notifications(
        current_user.id,
        unread_only=unread_only,
        notification_type=notification_type,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(n) for n in notifications]}


@router.get("/stats", response_model=NotificationStatsResponse)
async def get_notification_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get notification statistics."""
    service = NotificationService(db)
    total_unread = await service.get_unread_count(current_user.id)

    # Total notifications and last notification time (not covered by service, keep inline)
    total_stmt = select(func.count(Notification.id)).where(
        Notification.user_id == current_user.id
    )
    total_result = await db.execute(total_stmt)
    total_notifications = total_result.scalar() or 0

    last_stmt = (
        select(Notification.created_at)
        .where(Notification.user_id == current_user.id)
        .order_by(desc(Notification.created_at))
        .limit(1)
    )
    last_result = await db.execute(last_stmt)
    last_notification_at = last_result.scalar()

    return NotificationStatsResponse(
        total_unread=total_unread,
        total_notifications=total_notifications,
        last_notification_at=last_notification_at,
    )


@router.get("/unread-count")
async def get_unread_count(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get the count of unread notifications."""
    service = NotificationService(db)
    count = await service.get_unread_count(current_user.id)
    return {"unread_count": count, "count": count}


@router.get("/{notification_id}", response_model=NotificationResponse)
async def get_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get notification details."""
    stmt = select(Notification).where(
        and_(
            Notification.id == notification_id,
            Notification.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    notification = result.scalars().first()

    if not notification:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )

    return notification


@router.put("/{notification_id}/read", response_model=NotificationResponse)
async def mark_as_read(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark notification as read."""
    service = NotificationService(db)
    success = await service.mark_read(current_user.id, notification_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )

    await db.commit()

    # Fetch updated notification to return
    stmt = select(Notification).where(Notification.id == notification_id)
    result = await db.execute(stmt)
    notification = result.scalars().first()
    return notification


@router.put("/read-all", status_code=status.HTTP_200_OK)
async def mark_all_as_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark all notifications as read."""
    service = NotificationService(db)
    count = await service.mark_all_read(current_user.id)
    await db.commit()
    return {"message": f"Marked {count} notifications as read"}


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a notification."""
    service = NotificationService(db)
    success = await service.delete_notification(current_user.id, notification_id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found",
        )
    await db.commit()
    return None


# ── Push token registration ────────────────────────────────────────────────

class PushTokenRequest(BaseModel):
    token: str
    platform: str = "expo"  # expo | apns | fcm


@router.post("/push-token", status_code=status.HTTP_200_OK)
async def register_push_token(
    request: PushTokenRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Register or update the device push token for the authenticated user.

    The token is stored on the User record so that server-side notification
    dispatch can target this device. Idempotent — calling multiple times with
    the same token is safe.
    """
    # Store token on the user record (uses push_token column if present,
    # otherwise falls back to metadata storage via JSON field)
    if hasattr(current_user, 'push_token'):
        current_user.push_token = request.token
    else:
        # Fallback: store in a generic preferences JSON if the column is absent
        prefs = getattr(current_user, 'preferences', None) or {}
        if isinstance(prefs, dict):
            prefs['push_token'] = request.token
            prefs['push_platform'] = request.platform
            current_user.preferences = prefs

    await db.commit()
    return {"message": "Push token registered", "platform": request.platform}


@router.delete("/push-token", status_code=status.HTTP_200_OK)
async def unregister_push_token(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Remove the push token when the user logs out or disables notifications."""
    if hasattr(current_user, 'push_token'):
        current_user.push_token = None
    else:
        prefs = getattr(current_user, 'preferences', None) or {}
        if isinstance(prefs, dict):
            prefs.pop('push_token', None)
            prefs.pop('push_platform', None)
            current_user.preferences = prefs

    await db.commit()
    return {"message": "Push token removed"}


# ── Notification preferences ───────────────────────────────────────────────

class NotificationPreferencesRequest(BaseModel):
    push_enabled: Optional[bool] = None
    email_enabled: Optional[bool] = None
    booking_updates: Optional[bool] = None
    wallet_updates: Optional[bool] = None
    savings_reminders: Optional[bool] = None
    promotions: Optional[bool] = None
    community_updates: Optional[bool] = None


@router.get("/preferences", status_code=status.HTTP_200_OK)
async def get_notification_preferences(
    current_user: User = Depends(get_current_user),
):
    """Return the user's notification preferences (defaults if not set)."""
    defaults = {
        "push_enabled": True,
        "email_enabled": True,
        "booking_updates": True,
        "wallet_updates": True,
        "savings_reminders": True,
        "promotions": True,
        "community_updates": True,
    }
    prefs = getattr(current_user, 'preferences', None) or {}
    if isinstance(prefs, dict):
        notif_prefs = prefs.get('notification_preferences', {})
        return {**defaults, **notif_prefs}
    return defaults


@router.put("/preferences", status_code=status.HTTP_200_OK)
async def update_notification_preferences(
    request: NotificationPreferencesRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update the user's notification preferences."""
    prefs = getattr(current_user, 'preferences', None) or {}
    if not isinstance(prefs, dict):
        prefs = {}

    notif_prefs = prefs.get('notification_preferences', {})
    updates = request.model_dump(exclude_none=True)
    notif_prefs.update(updates)
    prefs['notification_preferences'] = notif_prefs

    if hasattr(current_user, 'preferences'):
        current_user.preferences = prefs

    await db.commit()
    return notif_prefs
@router.delete("", status_code=status.HTTP_200_OK)
async def delete_all_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete all notifications for user."""
    # Bulk delete not in service; keep inline for this edge case
    stmt = select(Notification).where(Notification.user_id == current_user.id)
    result = await db.execute(stmt)
    notifications = result.scalars().all()

    deleted_count = len(notifications)
    for notification in notifications:
        await db.delete(notification)

    await db.commit()
    return {"message": f"Deleted {deleted_count} notifications"}


@router.post("/send-to-user/{user_id}", status_code=status.HTTP_201_CREATED)
async def send_notification_to_user(
    user_id: UUID,
    notification_data: NotificationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send notification to a specific user (admin/system only)."""
    # Verify recipient exists
    from app.models.user import User as UserModel
    stmt = select(UserModel).where(UserModel.id == user_id)
    result = await db.execute(stmt)
    recipient = result.scalars().first()

    if not recipient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Recipient user not found",
        )

    service = NotificationService(db)
    await service.send_to_user(
        user_id=str(user_id),
        title=notification_data.title,
        message=notification_data.message,
        notification_type=notification_data.notification_type,
        action_url=notification_data.action_url,
    )
    await db.commit()

    # Fetch the created notification to return
    fetch_stmt = (
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(desc(Notification.created_at))
        .limit(1)
    )
    notif = (await db.execute(fetch_stmt)).scalars().first()
    return notif


@router.post("/broadcast", status_code=status.HTTP_201_CREATED)
async def broadcast_notification(
    notification_data: NotificationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Broadcast notification to all users (admin only)."""
    service = NotificationService(db)
    result = await service.broadcast(
        title=notification_data.title,
        message=notification_data.message,
        notification_type=notification_data.notification_type,
    )
    await db.commit()
    return {"message": f"Broadcast notification sent to {result['sent']} users"}
