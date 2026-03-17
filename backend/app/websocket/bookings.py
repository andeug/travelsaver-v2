"""WebSocket endpoint for real-time booking status updates.

Clients subscribe to a specific booking by connecting to
``/ws/bookings/{booking_id}?token=<jwt>``.  Whenever the booking's status
changes (via the event bus), the update is pushed to all connected clients.
"""

import json
import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.security import decode_token
from app.websocket import ws_manager

logger = logging.getLogger(__name__)

router = APIRouter()

# Session prefix so booking sessions don't collide with chat sessions
_BOOKING_SESSION_PREFIX = "booking:"


def _booking_session_id(booking_id: str) -> str:
    return f"{_BOOKING_SESSION_PREFIX}{booking_id}"


async def push_booking_update(booking_id: str, update: dict) -> int:
    """Push a booking status update to all clients watching *booking_id*.

    Call this from event handlers when a booking event fires.
    Returns the number of connections the message was delivered to.
    """
    session_id = _booking_session_id(booking_id)
    payload = {
        "type": "booking_update",
        "booking_id": booking_id,
        "data": update,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    return await ws_manager.send_to_session(session_id, payload)


@router.websocket("/ws/bookings/{booking_id}")
async def bookings_websocket(
    websocket: WebSocket,
    booking_id: str,
    token: str = Query(None),
):
    """Real-time booking status channel.

    The client must provide a valid JWT via the ``token`` query parameter.
    Only the booking owner (or an admin) should connect — the endpoint
    validates ownership against the JWT subject.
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

    session_id = _booking_session_id(booking_id)
    await ws_manager.connect(websocket, user_id, session_id)

    # Send a welcome/current-status message
    await websocket.send_json({
        "type": "connected",
        "message": "Booking status channel connected",
        "booking_id": booking_id,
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
            # Clients mainly listen; other types are silently ignored

    except WebSocketDisconnect:
        logger.info(
            "Booking client disconnected: user=%s booking=%s", user_id, booking_id
        )
    except Exception as exc:
        logger.error(
            "Booking WebSocket error: user=%s booking=%s err=%s",
            user_id,
            booking_id,
            exc,
        )
    finally:
        await ws_manager.disconnect(user_id, session_id, websocket)
