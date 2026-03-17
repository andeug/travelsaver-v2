"""WebSocket endpoint for real-time user notifications.

Clients connect with a JWT token as a query parameter.  When an in-app
notification is created for that user, it is pushed over this channel
immediately (in addition to being persisted in the database).
"""

import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.security import decode_token
from app.websocket import ws_manager

logger = logging.getLogger(__name__)

router = APIRouter()

# The session prefix distinguishes notification connections from chat sessions
_NOTIFICATION_SESSION_PREFIX = "notifications:"


def _notification_session_id(user_id: str) -> str:
    """Build a deterministic session id for a user's notification channel."""
    return f"{_NOTIFICATION_SESSION_PREFIX}{user_id}"


async def push_notification_to_user(user_id: str, notification: dict) -> int:
    """Push a notification payload to a connected user via WebSocket.

    This function is meant to be called from NotificationService or event
    handlers whenever a new notification is created.

    Returns the number of connections the message was delivered to.
    """
    payload = {
        "type": "notification",
        "data": notification,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return await ws_manager.send_personal(user_id, payload)


@router.websocket("/ws/notifications")
async def notifications_websocket(
    websocket: WebSocket,
    token: str = Query(None),
):
    """Real-time notification channel.

    The client must provide a valid JWT via the ``token`` query parameter.
    Once connected the server pushes notification payloads as they are
    created.  The client can send ``{"type": "pong"}`` in response to
    server pings to keep the connection alive.
    """
    # --- Authentication ---
    if not token:
        await websocket.close(code=4001, reason="Authentication required")
        return

    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        if not user_id:
            await websocket.close(code=4001, reason="Invalid token")
            return
    except Exception:
        await websocket.close(code=4001, reason="Invalid token")
        return

    session_id = _notification_session_id(user_id)
    await ws_manager.connect(websocket, user_id, session_id)

    # Send a welcome message so the client knows the connection is live
    await websocket.send_json({
        "type": "connected",
        "message": "Notification channel connected",
        "user_id": user_id,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    })

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                continue

            msg_type = data.get("type")

            if msg_type == "pong":
                ws_manager.record_pong(user_id, websocket)
            elif msg_type == "mark_read":
                # Optional convenience: client can mark notifications as read
                # through the WebSocket instead of a REST call.
                notification_id = data.get("notification_id")
                if notification_id:
                    await _mark_notification_read(user_id, notification_id)
            # Other client-sent types are silently ignored

    except WebSocketDisconnect:
        logger.info("Notification client disconnected: user=%s", user_id)
    except Exception as exc:
        logger.error("Notification WebSocket error: user=%s err=%s", user_id, exc)
    finally:
        await ws_manager.disconnect(user_id, session_id, websocket)


async def _mark_notification_read(user_id: str, notification_id: str) -> None:
    """Mark a notification as read via the DB (convenience helper)."""
    import uuid
    from app.core.database import async_session_maker
    from app.services.notification_service import NotificationService

    if async_session_maker is None:
        return

    try:
        async with async_session_maker() as db:
            svc = NotificationService(db)
            await svc.mark_read(uuid.UUID(user_id), uuid.UUID(notification_id))
            await db.commit()
    except Exception as exc:
        logger.error("Failed to mark notification %s read: %s", notification_id, exc)
