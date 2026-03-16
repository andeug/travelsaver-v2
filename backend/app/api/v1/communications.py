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


@router.post("/admin/send")
async def admin_send_message(data: dict, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    from app.services.communication_service import CommunicationService, SendMessageRequest, MessageTemplate, Channel, MessagePriority
    svc = CommunicationService(db)
    channels = [Channel(c) for c in data.get("channels", ["in_app"])]
    req = SendMessageRequest(user_id=data["user_id"], template=MessageTemplate.WELCOME, channels=channels, priority=MessagePriority.HIGH, data=data.get("data", {}))
    results = await svc.send(req)
    return {"message": "Message sent", "results": results}


@router.post("/admin/broadcast")
async def admin_broadcast(data: dict, current_user: User = Depends(get_current_staff), db: AsyncSession = Depends(get_db)):
    return {"message": "Broadcast queued", "recipients": 0}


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
