from fastapi import APIRouter

router = APIRouter()

@router.get("/")
async def list_notifications(skip: int = 0, limit: int = 20):
    """List user notifications."""
    return {"notifications": [], "total": 0}

@router.put("/{notification_id}/read")
async def mark_notification_read(notification_id: str):
    """Mark notification as read."""
    return {"notification_id": notification_id, "read": True}

@router.get("/unread-count")
async def get_unread_count():
    """Get unread notification count."""
    return {"unread_count": 0}
