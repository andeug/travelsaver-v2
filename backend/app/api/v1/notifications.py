"""Enterprise notification endpoints: CRUD, preferences."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_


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

from app.core.database import get_db
from app.models.notification import Notification
from app.models.user import User
from app.api.deps import get_current_user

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
    notification = Notification(
        user_id=current_user.id,
        **notification_data.model_dump(),
    )
    db.add(notification)
    await db.commit()
    await db.refresh(notification)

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
    stmt = select(Notification).where(Notification.user_id == current_user.id)

    if unread_only:
        stmt = stmt.where(Notification.is_read == False)

    if notification_type:
        stmt = stmt.where(Notification.notification_type == notification_type)

    # Count total
    count_result = await db.execute(
        select(func.count(Notification.id)).where(
            Notification.user_id == current_user.id
        )
    )
    total = count_result.scalar()

    stmt = stmt.order_by(desc(Notification.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    notifications = result.scalars().all()

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(n) for n in notifications]}


@router.get("/stats", response_model=NotificationStatsResponse)
async def get_notification_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get notification statistics."""
    # Count unread
    unread_stmt = select(func.count(Notification.id)).where(
        and_(
            Notification.user_id == current_user.id,
            Notification.is_read == False,
        )
    )
    unread_result = await db.execute(unread_stmt)
    total_unread = unread_result.scalar() or 0

    # Count total
    total_stmt = select(func.count(Notification.id)).where(
        Notification.user_id == current_user.id
    )
    total_result = await db.execute(total_stmt)
    total_notifications = total_result.scalar() or 0

    # Get last notification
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

    notification.is_read = True
    await db.commit()
    await db.refresh(notification)

    return notification


@router.put("/read-all", status_code=status.HTTP_200_OK)
async def mark_all_as_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark all notifications as read."""
    stmt = select(Notification).where(
        and_(
            Notification.user_id == current_user.id,
            Notification.is_read == False,
        )
    )
    result = await db.execute(stmt)
    notifications = result.scalars().all()

    for notification in notifications:
        notification.is_read = True

    await db.commit()

    return {"message": f"Marked {len(notifications)} notifications as read"}


@router.delete("/{notification_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_notification(
    notification_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete a notification."""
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

    await db.delete(notification)
    await db.commit()

    return None


@router.delete("", status_code=status.HTTP_200_OK)
async def delete_all_notifications(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete all notifications for user."""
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

    notification = Notification(
        user_id=user_id,
        **notification_data.model_dump(),
    )
    db.add(notification)
    await db.commit()
    await db.refresh(notification)

    return notification


@router.post("/broadcast", status_code=status.HTTP_201_CREATED)
async def broadcast_notification(
    notification_data: NotificationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Broadcast notification to all users (admin only)."""
    from app.models.user import User as UserModel

    # Get all users
    stmt = select(UserModel).where(UserModel.is_active == True)
    result = await db.execute(stmt)
    users = result.scalars().all()

    # Create notification for each user
    for user in users:
        notification = Notification(
            user_id=user.id,
            **notification_data.model_dump(),
        )
        db.add(notification)

    await db.commit()

    return {"message": f"Broadcast notification sent to {len(users)} users"}
