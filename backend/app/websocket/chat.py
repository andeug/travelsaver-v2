"""WebSocket endpoint for live chat with typing indicators and read receipts.

Supported inbound message types:
  - text          — a chat message to be stored and forwarded
  - typing_start  — user started typing
  - typing_stop   — user stopped typing
  - read_receipt  — user read a message
  - image         — an image/attachment message
  - pong          — heartbeat response
"""

import json
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.core.database import async_session_maker
from app.core.security import decode_token
from app.models.support import ChatMessage, LiveChatSession
from app.websocket import ws_manager

logger = logging.getLogger(__name__)

router = APIRouter()


async def _authenticate(websocket: WebSocket, token: str | None) -> str | None:
    """Validate the JWT token and return the user_id, or close the socket."""
    if not token:
        await websocket.close(code=4001, reason="Authentication required")
        return None
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        if not user_id:
            await websocket.close(code=4001, reason="Invalid token")
            return None
        return user_id
    except Exception:
        await websocket.close(code=4001, reason="Invalid token")
        return None


async def _persist_message(
    session_id: str,
    sender_id: str,
    content: str,
    message_type: str = "text",
) -> dict:
    """Store a chat message in the database and return its serialised form."""
    msg_id = uuid.uuid4()
    now = datetime.now(timezone.utc)

    if async_session_maker is None:
        logger.warning("DB not initialised — message not persisted")
        return {
            "id": str(msg_id),
            "session_id": session_id,
            "sender_id": sender_id,
            "content": content,
            "message_type": message_type,
            "created_at": now.isoformat(),
        }

    async with async_session_maker() as db:
        msg = ChatMessage(
            id=msg_id,
            session_id=uuid.UUID(session_id),
            sender_id=uuid.UUID(sender_id),
            content=content,
            message_type=message_type,
            created_at=now,
        )
        db.add(msg)
        await db.commit()

    return {
        "id": str(msg_id),
        "session_id": session_id,
        "sender_id": sender_id,
        "content": content,
        "message_type": message_type,
        "created_at": now.isoformat(),
    }


@router.websocket("/ws/chat/{session_id}")
async def chat_websocket(
    websocket: WebSocket,
    session_id: str,
    token: str = Query(None),
):
    """Live chat WebSocket with typing indicators, read receipts, and message persistence."""
    user_id = await _authenticate(websocket, token)
    if user_id is None:
        return

    conn_info = await ws_manager.connect(websocket, user_id, session_id)

    # Notify other participants that this user joined
    await ws_manager.send_to_session(
        session_id,
        {
            "type": "user_joined",
            "user_id": user_id,
            "session_id": session_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        },
        exclude_websocket=websocket,
    )

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                data = json.loads(raw)
            except json.JSONDecodeError:
                await websocket.send_json(
                    {"type": "error", "message": "Invalid JSON"}
                )
                continue

            msg_type = data.get("type", "text")

            if msg_type == "ping":
                # Client heartbeat ping — respond with pong
                await websocket.send_json({"type": "pong"})

            elif msg_type == "pong":
                # Heartbeat pong — update last-seen timestamp
                ws_manager.record_pong(user_id, websocket)

            elif msg_type == "typing_start":
                await ws_manager.send_to_session(
                    session_id,
                    {
                        "type": "typing_start",
                        "user_id": user_id,
                        "session_id": session_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    },
                    exclude_websocket=websocket,
                )

            elif msg_type == "typing_stop":
                await ws_manager.send_to_session(
                    session_id,
                    {
                        "type": "typing_stop",
                        "user_id": user_id,
                        "session_id": session_id,
                        "timestamp": datetime.now(timezone.utc).isoformat(),
                    },
                    exclude_websocket=websocket,
                )

            elif msg_type == "read_receipt":
                message_id = data.get("message_id")
                if message_id:
                    await ws_manager.send_to_session(
                        session_id,
                        {
                            "type": "read_receipt",
                            "user_id": user_id,
                            "message_id": message_id,
                            "session_id": session_id,
                            "timestamp": datetime.now(timezone.utc).isoformat(),
                        },
                        exclude_websocket=websocket,
                    )

            elif msg_type in ("text", "image"):
                content = data.get("content", "")
                if not content:
                    await websocket.send_json(
                        {"type": "error", "message": "Empty message content"}
                    )
                    continue

                local_id = data.get("local_id")
                encrypted = data.get("encrypted", False)

                # Persist to DB
                stored = await _persist_message(
                    session_id=session_id,
                    sender_id=user_id,
                    content=content,
                    message_type=msg_type,
                )

                # Send acknowledgement to the sender (include local_id for optimistic UI matching)
                ack = {
                    "type": "message_ack",
                    "message_id": stored["id"],
                }
                if local_id:
                    ack["local_id"] = local_id
                await websocket.send_json(ack)

                # Forward the message to all other participants in the session
                forwarded = {
                    "type": "message",
                    "message_type": msg_type,
                    "encrypted": encrypted,
                    **stored,
                }
                if local_id:
                    forwarded["local_id"] = local_id
                await ws_manager.send_to_session(
                    session_id,
                    forwarded,
                    exclude_websocket=websocket,
                )

                # Also echo the full stored message back to the sender so they see it
                # confirmed (useful when there's no other participant yet)
                await websocket.send_json(
                    {
                        "type": "message",
                        "message_type": msg_type,
                        "sender": "user",
                        "sender_name": None,
                        "encrypted": encrypted,
                        "local_id": local_id,
                        **stored,
                    }
                )

            else:
                await websocket.send_json(
                    {"type": "error", "message": f"Unknown message type: {msg_type}"}
                )

    except WebSocketDisconnect:
        logger.info("Chat client disconnected: user=%s session=%s", user_id, session_id)
    except Exception as exc:
        logger.error("Chat WebSocket error: user=%s session=%s err=%s", user_id, session_id, exc)
    finally:
        await ws_manager.disconnect(user_id, session_id, websocket)
        # Notify remaining participants
        await ws_manager.send_to_session(
            session_id,
            {
                "type": "user_left",
                "user_id": user_id,
                "session_id": session_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )
