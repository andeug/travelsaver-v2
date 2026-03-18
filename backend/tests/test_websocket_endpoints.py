"""Unit tests for app/websocket/notifications.py, bookings.py, and chat.py."""
import asyncio
import json
import uuid
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import WebSocketDisconnect


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_mock_ws(messages=None):
    """Create a mock WebSocket that yields a sequence of messages then disconnects."""
    ws = MagicMock()
    ws.accept = AsyncMock()
    ws.send_json = AsyncMock()
    ws.send_text = AsyncMock()
    ws.close = AsyncMock()

    # Pre-load receive_text with a message queue then disconnect
    msg_queue = list(messages or [])

    async def fake_receive_text():
        if msg_queue:
            return msg_queue.pop(0)
        raise WebSocketDisconnect(code=1000)

    ws.receive_text = fake_receive_text
    return ws


def _make_valid_token(user_id: str) -> str:
    from app.core.security import create_access_token
    return create_access_token({"sub": user_id})


# ===========================================================================
# NOTIFICATIONS WebSocket
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_ws_no_token_closes():
    """notifications_websocket closes with 4001 when token is missing."""
    from app.websocket.notifications import notifications_websocket

    ws = _make_mock_ws()
    await notifications_websocket(ws, token=None)
    ws.close.assert_awaited_with(code=4001, reason="Authentication required")


@pytest.mark.asyncio
async def test_notifications_ws_invalid_token_closes():
    """notifications_websocket closes with 4001 on bad token."""
    from app.websocket.notifications import notifications_websocket

    ws = _make_mock_ws()
    await notifications_websocket(ws, token="not.a.valid.jwt")
    ws.close.assert_awaited_with(code=4001, reason="Invalid token")


@pytest.mark.asyncio
async def test_notifications_ws_valid_token_connects_and_sends_welcome():
    """notifications_websocket connects and sends welcome message."""
    from app.websocket.notifications import notifications_websocket

    user_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[])  # No messages → disconnect immediately

    from app.websocket.manager import ConnectionManager

    with patch("app.websocket.notifications.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        await notifications_websocket(ws, token=token)

    ws.send_json.assert_awaited()
    call_args = ws.send_json.call_args_list[0][0][0]
    assert call_args["type"] == "connected"
    assert call_args["user_id"] == user_id


@pytest.mark.asyncio
async def test_notifications_ws_pong_message():
    """notifications_websocket handles pong message to update heartbeat."""
    from app.websocket.notifications import notifications_websocket

    user_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    pong_msg = json.dumps({"type": "pong"})
    ws = _make_mock_ws(messages=[pong_msg])

    with patch("app.websocket.notifications.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.record_pong = MagicMock()
        await notifications_websocket(ws, token=token)

    mock_mgr.record_pong.assert_called_once_with(user_id, ws)


@pytest.mark.asyncio
async def test_notifications_ws_invalid_json_skipped():
    """notifications_websocket ignores invalid JSON messages."""
    from app.websocket.notifications import notifications_websocket

    user_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=["not-json{{{"])

    with patch("app.websocket.notifications.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.record_pong = MagicMock()
        await notifications_websocket(ws, token=token)

    # Should not call record_pong
    mock_mgr.record_pong.assert_not_called()


@pytest.mark.asyncio
async def test_notifications_ws_mark_read_calls_helper():
    """notifications_websocket calls _mark_notification_read on mark_read message."""
    from app.websocket.notifications import notifications_websocket

    user_id = str(uuid.uuid4())
    notif_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    mark_msg = json.dumps({"type": "mark_read", "notification_id": notif_id})
    ws = _make_mock_ws(messages=[mark_msg])

    with patch("app.websocket.notifications.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        with patch("app.websocket.notifications._mark_notification_read", new_callable=AsyncMock) as mock_mark:
            await notifications_websocket(ws, token=token)

    mock_mark.assert_awaited_once_with(user_id, notif_id)


@pytest.mark.asyncio
async def test_push_notification_to_user():
    """push_notification_to_user calls ws_manager.send_personal."""
    from app.websocket.notifications import push_notification_to_user

    with patch("app.websocket.notifications.ws_manager") as mock_mgr:
        mock_mgr.send_personal = AsyncMock(return_value=2)
        result = await push_notification_to_user("u1", {"title": "Test", "message": "hello"})

    assert result == 2
    mock_mgr.send_personal.assert_awaited_once()
    payload = mock_mgr.send_personal.call_args[0][1]
    assert payload["type"] == "notification"
    assert payload["data"]["title"] == "Test"


@pytest.mark.asyncio
async def test_notification_session_id_helper():
    """_notification_session_id builds correct session string."""
    from app.websocket.notifications import _notification_session_id

    sid = _notification_session_id("user123")
    assert sid == "notifications:user123"


@pytest.mark.asyncio
async def test_mark_notification_read_no_session_maker():
    """_mark_notification_read returns early when async_session_maker is None."""
    from app.websocket.notifications import _mark_notification_read

    with patch("app.core.database.async_session_maker", None):
        await _mark_notification_read("u1", str(uuid.uuid4()))  # should not raise


# ===========================================================================
# BOOKINGS WebSocket
# ===========================================================================

@pytest.mark.asyncio
async def test_bookings_ws_no_token_closes():
    """bookings_websocket closes with 4001 when token is missing."""
    from app.websocket.bookings import bookings_websocket

    ws = _make_mock_ws()
    await bookings_websocket(ws, booking_id=str(uuid.uuid4()), token=None)
    ws.close.assert_awaited_with(code=4001, reason="Authentication required")


@pytest.mark.asyncio
async def test_bookings_ws_invalid_token_closes():
    """bookings_websocket closes with 4001 on bad token."""
    from app.websocket.bookings import bookings_websocket

    ws = _make_mock_ws()
    await bookings_websocket(ws, booking_id=str(uuid.uuid4()), token="bad.token.here")
    ws.close.assert_awaited_with(code=4001, reason="Invalid token")


@pytest.mark.asyncio
async def test_bookings_ws_valid_token_sends_connected():
    """bookings_websocket sends connected message on successful connect."""
    from app.websocket.bookings import bookings_websocket

    user_id = str(uuid.uuid4())
    booking_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[])

    with patch("app.websocket.bookings.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        await bookings_websocket(ws, booking_id=booking_id, token=token)

    ws.send_json.assert_awaited()
    payload = ws.send_json.call_args_list[0][0][0]
    assert payload["type"] == "connected"
    assert payload["booking_id"] == booking_id


@pytest.mark.asyncio
async def test_bookings_ws_pong_message():
    """bookings_websocket handles pong to update heartbeat."""
    from app.websocket.bookings import bookings_websocket

    user_id = str(uuid.uuid4())
    booking_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "pong"})])

    with patch("app.websocket.bookings.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.record_pong = MagicMock()
        await bookings_websocket(ws, booking_id=booking_id, token=token)

    mock_mgr.record_pong.assert_called_once_with(user_id, ws)


@pytest.mark.asyncio
async def test_bookings_ws_invalid_json_skipped():
    """bookings_websocket ignores invalid JSON without crashing."""
    from app.websocket.bookings import bookings_websocket

    user_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=["{{invalid json}"])

    with patch("app.websocket.bookings.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.record_pong = MagicMock()
        await bookings_websocket(ws, booking_id=str(uuid.uuid4()), token=token)

    mock_mgr.record_pong.assert_not_called()


@pytest.mark.asyncio
async def test_push_booking_update():
    """push_booking_update calls ws_manager.send_to_session."""
    from app.websocket.bookings import push_booking_update

    booking_id = str(uuid.uuid4())
    with patch("app.websocket.bookings.ws_manager") as mock_mgr:
        mock_mgr.send_to_session = AsyncMock(return_value=1)
        result = await push_booking_update(booking_id, {"status": "confirmed"})

    assert result == 1
    mock_mgr.send_to_session.assert_awaited_once()
    session_id, payload = mock_mgr.send_to_session.call_args[0]
    assert session_id == f"booking:{booking_id}"
    assert payload["type"] == "booking_update"
    assert payload["booking_id"] == booking_id


@pytest.mark.asyncio
async def test_booking_session_id_helper():
    """_booking_session_id builds correct session string."""
    from app.websocket.bookings import _booking_session_id

    sid = _booking_session_id("book123")
    assert sid == "booking:book123"


# ===========================================================================
# CHAT WebSocket
# ===========================================================================

@pytest.mark.asyncio
async def test_chat_authenticate_no_token():
    """_authenticate returns None and closes ws when no token."""
    from app.websocket.chat import _authenticate

    ws = MagicMock()
    ws.close = AsyncMock()
    result = await _authenticate(ws, None)
    assert result is None
    ws.close.assert_awaited_with(code=4001, reason="Authentication required")


@pytest.mark.asyncio
async def test_chat_authenticate_invalid_token():
    """_authenticate returns None and closes ws for bad token."""
    from app.websocket.chat import _authenticate

    ws = MagicMock()
    ws.close = AsyncMock()
    result = await _authenticate(ws, "totally-invalid")
    assert result is None
    ws.close.assert_awaited_with(code=4001, reason="Invalid token")


@pytest.mark.asyncio
async def test_chat_authenticate_valid_token():
    """_authenticate returns user_id for valid token."""
    from app.websocket.chat import _authenticate

    user_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = MagicMock()
    ws.close = AsyncMock()
    result = await _authenticate(ws, token)
    assert result == user_id
    ws.close.assert_not_awaited()


@pytest.mark.asyncio
async def test_persist_message_no_db():
    """_persist_message returns stub dict when no DB initialized."""
    from app.websocket.chat import _persist_message

    with patch("app.websocket.chat.async_session_maker", None):
        result = await _persist_message("sess1", "user1", "Hello", "text")

    assert result["content"] == "Hello"
    assert result["session_id"] == "sess1"
    assert result["sender_id"] == "user1"
    assert "id" in result


@pytest.mark.asyncio
async def test_chat_ws_no_token_closes():
    """chat_websocket closes with 4001 when no token."""
    from app.websocket.chat import chat_websocket

    ws = MagicMock()
    ws.close = AsyncMock()
    # _authenticate will close and return None
    await chat_websocket(ws, session_id=str(uuid.uuid4()), token=None)
    ws.close.assert_awaited_with(code=4001, reason="Authentication required")


@pytest.mark.asyncio
async def test_chat_ws_invalid_token_closes():
    """chat_websocket closes with 4001 for invalid token."""
    from app.websocket.chat import chat_websocket

    ws = MagicMock()
    ws.close = AsyncMock()
    await chat_websocket(ws, session_id=str(uuid.uuid4()), token="bad-token")
    ws.close.assert_awaited_with(code=4001, reason="Invalid token")


@pytest.mark.asyncio
async def test_chat_ws_disconnect_immediately():
    """chat_websocket handles immediate disconnect gracefully."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[])  # disconnect immediately

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    mock_mgr.connect.assert_awaited_once()
    mock_mgr.disconnect.assert_awaited_once()


@pytest.mark.asyncio
async def test_chat_ws_ping_message():
    """chat_websocket responds to ping with pong."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "ping"})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    # Should have sent pong
    sent_jsons = [c[0][0] for c in ws.send_json.call_args_list]
    assert any(m.get("type") == "pong" for m in sent_jsons)


@pytest.mark.asyncio
async def test_chat_ws_pong_message():
    """chat_websocket handles pong to update heartbeat."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "pong"})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        mock_mgr.record_pong = MagicMock()
        await chat_websocket(ws, session_id=session_id, token=token)

    mock_mgr.record_pong.assert_called_once_with(user_id, ws)


@pytest.mark.asyncio
async def test_chat_ws_typing_start():
    """chat_websocket broadcasts typing_start to session (excluding sender)."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "typing_start"})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    # send_to_session called at least once (user_joined + typing_start)
    assert mock_mgr.send_to_session.await_count >= 1
    # Find the typing_start call
    calls = mock_mgr.send_to_session.call_args_list
    typing_call = next(
        (c for c in calls if c[0][1].get("type") == "typing_start"), None
    )
    assert typing_call is not None
    assert typing_call[0][1]["user_id"] == user_id


@pytest.mark.asyncio
async def test_chat_ws_typing_stop():
    """chat_websocket broadcasts typing_stop to session."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "typing_stop"})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    calls = mock_mgr.send_to_session.call_args_list
    typing_call = next(
        (c for c in calls if c[0][1].get("type") == "typing_stop"), None
    )
    assert typing_call is not None


@pytest.mark.asyncio
async def test_chat_ws_read_receipt():
    """chat_websocket broadcasts read_receipt with message_id."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    msg_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "read_receipt", "message_id": msg_id})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    calls = mock_mgr.send_to_session.call_args_list
    receipt_call = next(
        (c for c in calls if c[0][1].get("type") == "read_receipt"), None
    )
    assert receipt_call is not None
    assert receipt_call[0][1]["message_id"] == msg_id


@pytest.mark.asyncio
async def test_chat_ws_text_message():
    """chat_websocket persists text message, sends ack, and forwards to session."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    msg = json.dumps({"type": "text", "content": "Hello world!", "local_id": "local-1"})
    ws = _make_mock_ws(messages=[msg])

    stub_stored = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "sender_id": user_id,
        "content": "Hello world!",
        "message_type": "text",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        with patch("app.websocket.chat._persist_message", new_callable=AsyncMock, return_value=stub_stored):
            await chat_websocket(ws, session_id=session_id, token=token)

    # send_json should include message_ack and the echoed message
    sent = [c[0][0] for c in ws.send_json.call_args_list]
    types = [m.get("type") for m in sent]
    assert "message_ack" in types
    assert "message" in types


@pytest.mark.asyncio
async def test_chat_ws_text_message_empty_content():
    """chat_websocket sends error for text message with empty content."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "text", "content": ""})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    sent = [c[0][0] for c in ws.send_json.call_args_list]
    error_msg = next((m for m in sent if m.get("type") == "error"), None)
    assert error_msg is not None
    assert "Empty message content" in error_msg["message"]


@pytest.mark.asyncio
async def test_chat_ws_invalid_json_sends_error():
    """chat_websocket sends error for invalid JSON input."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=["{{not valid json}}"])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    sent = [c[0][0] for c in ws.send_json.call_args_list]
    error_msg = next((m for m in sent if m.get("type") == "error"), None)
    assert error_msg is not None
    assert "Invalid JSON" in error_msg["message"]


@pytest.mark.asyncio
async def test_chat_ws_unknown_message_type_sends_error():
    """chat_websocket sends error for unknown message types."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[json.dumps({"type": "unknown_action"})])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    sent = [c[0][0] for c in ws.send_json.call_args_list]
    error_msg = next((m for m in sent if m.get("type") == "error"), None)
    assert error_msg is not None
    assert "Unknown message type" in error_msg["message"]


@pytest.mark.asyncio
async def test_chat_ws_image_message():
    """chat_websocket handles image message type like text."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    msg = json.dumps({"type": "image", "content": "data:image/png;base64,abc"})
    ws = _make_mock_ws(messages=[msg])

    stub_stored = {
        "id": str(uuid.uuid4()),
        "session_id": session_id,
        "sender_id": user_id,
        "content": "data:image/png;base64,abc",
        "message_type": "image",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        with patch("app.websocket.chat._persist_message", new_callable=AsyncMock, return_value=stub_stored):
            await chat_websocket(ws, session_id=session_id, token=token)

    sent = [c[0][0] for c in ws.send_json.call_args_list]
    assert any(m.get("type") == "message_ack" for m in sent)


@pytest.mark.asyncio
async def test_chat_ws_disconnects_sends_user_left():
    """chat_websocket sends user_left notification to session on disconnect."""
    from app.websocket.chat import chat_websocket

    user_id = str(uuid.uuid4())
    session_id = str(uuid.uuid4())
    token = _make_valid_token(user_id)
    ws = _make_mock_ws(messages=[])

    with patch("app.websocket.chat.ws_manager") as mock_mgr:
        mock_mgr.connect = AsyncMock()
        mock_mgr.disconnect = AsyncMock()
        mock_mgr.send_to_session = AsyncMock(return_value=0)
        await chat_websocket(ws, session_id=session_id, token=token)

    # Last send_to_session call should be user_left
    calls = mock_mgr.send_to_session.call_args_list
    user_left = next(
        (c for c in calls if c[0][1].get("type") == "user_left"), None
    )
    assert user_left is not None
    assert user_left[0][1]["user_id"] == user_id
