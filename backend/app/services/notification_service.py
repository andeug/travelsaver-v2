import logging
from typing import Any, Dict, List, Optional
from datetime import datetime
import uuid

logger = logging.getLogger(__name__)


# Mock notification storage
_notifications: Dict[str, Dict[str, Any]] = {}
_notification_queue: List[Dict[str, Any]] = []


async def send_notification(
    user_id: str,
    title: str,
    message: str,
    notification_type: str,
    action_url: Optional[str] = None
) -> Dict[str, Any]:
    """
    Send a notification to a user.
    Types: info, warning, success, error, promotion, booking_update, savings_alert
    """
    try:
        notification_id = f"notif_{uuid.uuid4().hex[:12]}"

        notification = {
            "notification_id": notification_id,
            "user_id": user_id,
            "title": title,
            "message": message,
            "type": notification_type,
            "action_url": action_url,
            "read": False,
            "created_at": datetime.utcnow(),
            "read_at": None
        }

        _notifications[notification_id] = notification
        _notification_queue.append(notification)

        logger.info(f"Notification {notification_id} sent to user {user_id}")

        return {
            "notification_id": notification_id,
            "status": "sent",
            "timestamp": notification["created_at"].isoformat()
        }

    except Exception as e:
        logger.error(f"Error sending notification: {e}")
        raise


async def send_bulk_notification(
    user_ids: List[str],
    title: str,
    message: str,
    notification_type: str
) -> Dict[str, Any]:
    """
    Send the same notification to multiple users.
    """
    try:
        notification_ids = []

        for user_id in user_ids:
            result = await send_notification(
                user_id=user_id,
                title=title,
                message=message,
                notification_type=notification_type
            )
            notification_ids.append(result["notification_id"])

        logger.info(f"Bulk notification sent to {len(user_ids)} users")

        return {
            "status": "sent",
            "recipient_count": len(user_ids),
            "notification_ids": notification_ids
        }

    except Exception as e:
        logger.error(f"Error sending bulk notification: {e}")
        raise


async def mark_as_read(notification_id: str) -> Dict[str, Any]:
    """
    Mark a notification as read.
    """
    try:
        if notification_id not in _notifications:
            raise ValueError(f"Notification {notification_id} not found")

        notification = _notifications[notification_id]
        notification["read"] = True
        notification["read_at"] = datetime.utcnow()

        logger.info(f"Notification {notification_id} marked as read")

        return {
            "notification_id": notification_id,
            "status": "read",
            "read_at": notification["read_at"].isoformat()
        }

    except Exception as e:
        logger.error(f"Error marking notification as read: {e}")
        raise


async def get_unread_count(user_id: str) -> Dict[str, Any]:
    """
    Get the count of unread notifications for a user.
    """
    try:
        unread_count = sum(
            1 for notif in _notifications.values()
            if notif["user_id"] == user_id and not notif["read"]
        )

        return {
            "user_id": user_id,
            "unread_count": unread_count
        }

    except Exception as e:
        logger.error(f"Error getting unread count: {e}")
        raise


async def get_user_notifications(
    user_id: str,
    limit: int = 50,
    offset: int = 0,
    unread_only: bool = False
) -> Dict[str, Any]:
    """
    Get notifications for a user with pagination.
    """
    try:
        user_notifications = [
            notif for notif in _notifications.values()
            if notif["user_id"] == user_id
        ]

        if unread_only:
            user_notifications = [n for n in user_notifications if not n["read"]]

        # Sort by created_at descending
        user_notifications.sort(key=lambda x: x["created_at"], reverse=True)

        # Apply pagination
        total = len(user_notifications)
        paginated = user_notifications[offset:offset + limit]

        notifications_data = []
        for notif in paginated:
            notifications_data.append({
                "notification_id": notif["notification_id"],
                "title": notif["title"],
                "message": notif["message"],
                "type": notif["type"],
                "action_url": notif.get("action_url"),
                "read": notif["read"],
                "created_at": notif["created_at"].isoformat(),
                "read_at": notif["read_at"].isoformat() if notif["read_at"] else None
            })

        return {
            "user_id": user_id,
            "total": total,
            "limit": limit,
            "offset": offset,
            "notifications": notifications_data
        }

    except Exception as e:
        logger.error(f"Error retrieving user notifications: {e}")
        raise


async def delete_notification(notification_id: str) -> Dict[str, Any]:
    """
    Delete a notification.
    """
    try:
        if notification_id not in _notifications:
            raise ValueError(f"Notification {notification_id} not found")

        del _notifications[notification_id]

        logger.info(f"Notification {notification_id} deleted")

        return {
            "notification_id": notification_id,
            "status": "deleted"
        }

    except Exception as e:
        logger.error(f"Error deleting notification: {e}")
        raise


async def clear_user_notifications(user_id: str) -> Dict[str, Any]:
    """
    Clear all notifications for a user.
    """
    try:
        notification_ids_to_delete = [
            notif_id for notif_id, notif in _notifications.items()
            if notif["user_id"] == user_id
        ]

        for notif_id in notification_ids_to_delete:
            del _notifications[notif_id]

        logger.info(f"Cleared {len(notification_ids_to_delete)} notifications for user {user_id}")

        return {
            "user_id": user_id,
            "deleted_count": len(notification_ids_to_delete),
            "status": "cleared"
        }

    except Exception as e:
        logger.error(f"Error clearing user notifications: {e}")
        raise
