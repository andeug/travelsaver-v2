"""Communication preferences and admin messaging endpoints."""
import json
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.database import get_db
from app.api.deps import get_current_user, get_current_staff
from app.models.user import User
from app.models.communication import CommunicationLog, NotificationPreference

router = APIRouter(prefix="/communications", tags=["communications"])


class PreferencesUpdate(BaseModel):
    email_enabled: Optional[bool] = None
    sms_enabled: Optional[bool] = None
    push_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    marketing_enabled: Optional[bool] = None
    booking_alerts: Optional[bool] = None
    payment_alerts: Optional[bool] = None
    savings_alerts: Optional[bool] = None
    community_alerts: Optional[bool] = None
    quiet_hours_start: Optional[str] = None
    quiet_hours_end: Optional[str] = None


@router.get("/preferences")
async def get_preferences(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(NotificationPreference).where(NotificationPreference.user_id == current_user.id)
    result = await db.execute(stmt)
    prefs = result.scalars().first()
    if not prefs:
        prefs = NotificationPreference(user_id=current_user.id)
        db.add(prefs)
        await db.flush()
        await db.commit()
    return {
        "email_enabled": prefs.email_enabled, "sms_enabled": prefs.sms_enabled,
        "push_enabled": prefs.push_enabled, "whatsapp_enabled": prefs.whatsapp_enabled,
        "marketing_enabled": prefs.marketing_enabled, "booking_alerts": prefs.booking_alerts,
        "payment_alerts": prefs.payment_alerts, "savings_alerts": prefs.savings_alerts,
        "community_alerts": prefs.community_alerts,
        "quiet_hours_start": prefs.quiet_hours_start, "quiet_hours_end": prefs.quiet_hours_end,
    }


@router.put("/preferences")
async def update_preferences(
    data: PreferencesUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    stmt = select(NotificationPreference).where(NotificationPreference.user_id == current_user.id)
    result = await db.execute(stmt)
    prefs = result.scalars().first()
    if not prefs:
        prefs = NotificationPreference(user_id=current_user.id)
        db.add(prefs)
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(prefs, field, value)
    await db.commit()
    return {"message": "Preferences updated"}


@router.get("/history")
async def communication_history(
    page: int = 1, limit: int = 20,
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db),
):
    stmt = select(CommunicationLog).where(CommunicationLog.user_id == current_user.id).order_by(desc(CommunicationLog.created_at)).offset((page-1)*limit).limit(limit)
    result = await db.execute(stmt)
    logs = result.scalars().all()
    return {"items": [{"id": str(l.id), "template": l.template, "channels": l.channels, "status": l.status, "created_at": l.created_at.isoformat() if l.created_at else None} for l in logs], "page": page}


class AdminSendMessageRequest(BaseModel):
    user_id: str
    channels: list[str] = ["in_app"]
    template: str = "welcome"
    data: dict = {}


@router.post("/admin/send")
async def admin_send_message(data: AdminSendMessageRequest, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    from app.services.communication_service import CommunicationService, SendMessageRequest, MessageTemplate, Channel, MessagePriority
    svc = CommunicationService(db)
    channels = [Channel(c) for c in data.channels]
    req = SendMessageRequest(user_id=data.user_id, template=MessageTemplate.WELCOME, channels=channels, priority=MessagePriority.HIGH, data=data.data)
    results = await svc.send(req)
    await db.commit()
    return {"message": "Message sent", "results": results}


class BroadcastRequest(BaseModel):
    title: str = "Announcement"
    message: str
    channels: list[str] = ["in_app"]
    notification_type: str = "announcement"


@router.post("/admin/broadcast")
async def admin_broadcast(data: BroadcastRequest, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    """Broadcast a notification to all active users.

    Expects JSON body with ``title``, ``message``, and optionally ``channels``
    (list of channel names, defaults to ``["in_app"]``) and ``notification_type``.
    Uses :class:`NotificationService.broadcast` to deliver in batches.
    """
    import asyncio
    from app.services.notification_service import (
        NotificationService, NotificationChannel,
    )

    title = data.title
    message = data.message
    notification_type = data.notification_type
    raw_channels = data.channels

    if not message:
        raise HTTPException(status_code=400, detail="Message body is required")

    # Parse channel names into enum values
    channels = []
    for ch in raw_channels:
        try:
            channels.append(NotificationChannel(ch))
        except ValueError:
            raise HTTPException(status_code=400, detail=f"Unknown channel: {ch}")

    svc = NotificationService(db)

    # Query all active user IDs
    stmt = select(User.id).where(User.is_active == True)  # noqa: E712
    rows = (await db.execute(stmt)).scalars().all()

    if not rows:
        return {"message": "Broadcast complete", "recipients": 0, "sent": 0, "failed": 0}

    # Process in batches of 50 to avoid timeout on large user bases
    BATCH_SIZE = 50
    sent = 0
    failed = 0
    for i in range(0, len(rows), BATCH_SIZE):
        batch = rows[i : i + BATCH_SIZE]
        for uid in batch:
            try:
                from app.services.notification_service import SendNotificationRequest
                await svc.send(SendNotificationRequest(
                    user_id=str(uid),
                    title=title,
                    message=message,
                    notification_type=notification_type,
                    channels=channels,
                ))
                sent += 1
            except Exception:
                failed += 1
        # Flush each batch to keep transactions manageable
        await db.flush()

    await db.commit()

    return {
        "message": "Broadcast complete",
        "recipients": len(rows),
        "sent": sent,
        "failed": failed,
    }


@router.get("/admin/logs")
async def admin_logs(page: int = 1, limit: int = 20, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    stmt = select(CommunicationLog).order_by(desc(CommunicationLog.created_at)).offset((page-1)*limit).limit(limit)
    result = await db.execute(stmt)
    logs = result.scalars().all()
    return {"items": [{"id": str(l.id), "user_id": str(l.user_id), "template": l.template, "channels": l.channels, "status": l.status, "created_at": l.created_at.isoformat() if l.created_at else None} for l in logs], "page": page}


@router.get("/admin/stats")
async def admin_stats(current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    from sqlalchemy import func
    stmt = select(CommunicationLog.template, func.count()).group_by(CommunicationLog.template)
    result = await db.execute(stmt)
    return {"by_template": [{"template": r[0], "count": r[1]} for r in result.all()]}


@router.post("/admin/test")
async def admin_test(data: dict, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    return {"message": "Test message sent", "template": data.get("template"), "data": data.get("data")}
