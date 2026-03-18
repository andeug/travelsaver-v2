"""
Unit tests for WebSocket modules using mock objects — no real WebSocket connections needed.

Covers:
- app/websocket/manager.py  (ConnectionManager methods)
- app/websocket/event_handlers.py  (handler functions and registration)
- app/websocket/bookings.py  (push_booking_update, session helpers)
- app/websocket/chat.py  (_authenticate, _persist_message helpers)
- app/websocket/notifications.py  (push_notification_to_user, session helpers)
"""

import asyncio
import json
import time
import uuid
from unittest.mock import AsyncMock, MagicMock, Mock, patch, call

import pytest


# ---------------------------------------------------------------------------
# Helpers / factories
# ---------------------------------------------------------------------------

def make_ws(*, accept_raises=False, send_text_raises=False, send_json_raises=False):
    """Return a mock WebSocket with async methods."""
    ws = MagicMock()
    if accept_raises:
        ws.accept = AsyncMock(side_effect=RuntimeError("accept failed"))
    else:
        ws.accept = AsyncMock()
    if send_text_raises:
        ws.send_text = AsyncMock(side_effect=RuntimeError("send failed"))
    else:
        ws.send_text = AsyncMock()
    if send_json_raises:
        ws.send_json = AsyncMock(side_effect=RuntimeError("send_json failed"))
    else:
        ws.send_json = AsyncMock()
    ws.close = AsyncMock()
    return ws


# ===========================================================================
# ConnectionManager — manager.py
# ===========================================================================

class TestConnectionManagerConnect:

    @pytest.mark.asyncio
    async def test_accept_is_called(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        ws.accept.assert_called_once()

    @pytest.mark.asyncio
    async def test_returns_connection_info(self):
        from app.websocket.manager import ConnectionManager, ConnectionInfo
        mgr = ConnectionManager()
        ws = make_ws()
        info = await mgr.connect(ws, "user-1", "session-1")
        assert isinstance(info, ConnectionInfo)

    @pytest.mark.asyncio
    async def test_connection_info_has_correct_user_id(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        info = await mgr.connect(ws, "user-42", "session-99")
        assert info.user_id == "user-42"

    @pytest.mark.asyncio
    async def test_connection_info_has_correct_session_id(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        info = await mgr.connect(ws, "user-1", "session-xyz")
        assert info.session_id == "session-xyz"

    @pytest.mark.asyncio
    async def test_user_connection_registered(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        assert mgr.get_user_connection_count("user-1") == 1

    @pytest.mark.asyncio
    async def test_session_connection_registered(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        assert mgr.get_session_connection_count("session-1") == 1

    @pytest.mark.asyncio
    async def test_multiple_users_in_same_session(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "session-shared")
        await mgr.connect(ws2, "user-2", "session-shared")
        assert mgr.get_session_connection_count("session-shared") == 2

    @pytest.mark.asyncio
    async def test_same_user_multiple_connections(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "session-a")
        await mgr.connect(ws2, "user-1", "session-b")
        assert mgr.get_user_connection_count("user-1") == 2

    @pytest.mark.asyncio
    async def test_total_connections_after_connect(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        assert mgr.total_connections == 1


class TestConnectionManagerDisconnect:

    @pytest.mark.asyncio
    async def test_disconnect_removes_user_connection(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        await mgr.disconnect("user-1", "session-1", ws)
        assert mgr.get_user_connection_count("user-1") == 0

    @pytest.mark.asyncio
    async def test_disconnect_removes_session_connection(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        await mgr.disconnect("user-1", "session-1", ws)
        assert mgr.get_session_connection_count("session-1") == 0

    @pytest.mark.asyncio
    async def test_disconnect_cleans_empty_user_key(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        await mgr.disconnect("user-1", "session-1", ws)
        assert "user-1" not in mgr._user_connections

    @pytest.mark.asyncio
    async def test_disconnect_cleans_empty_session_key(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        await mgr.disconnect("user-1", "session-1", ws)
        assert "session-1" not in mgr._session_connections

    @pytest.mark.asyncio
    async def test_disconnect_only_removes_target_websocket(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "session-a")
        await mgr.connect(ws2, "user-1", "session-b")
        await mgr.disconnect("user-1", "session-a", ws1)
        assert mgr.get_user_connection_count("user-1") == 1

    @pytest.mark.asyncio
    async def test_disconnect_nonexistent_user_noop(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        # Should not raise
        await mgr.disconnect("ghost-user", "ghost-session", ws)

    @pytest.mark.asyncio
    async def test_total_connections_after_disconnect(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        await mgr.disconnect("user-1", "session-1", ws)
        assert mgr.total_connections == 0


class TestConnectionManagerSendPersonal:

    @pytest.mark.asyncio
    async def test_send_personal_sends_json(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        msg = {"type": "test", "data": "hello"}
        await mgr.send_personal("user-1", msg)
        ws.send_text.assert_called_once_with(json.dumps(msg))

    @pytest.mark.asyncio
    async def test_send_personal_returns_sent_count(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        count = await mgr.send_personal("user-1", {"type": "x"})
        assert count == 1

    @pytest.mark.asyncio
    async def test_send_personal_to_nonexistent_user_returns_zero(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        count = await mgr.send_personal("no-such-user", {"type": "x"})
        assert count == 0

    @pytest.mark.asyncio
    async def test_send_personal_multiple_connections(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "session-a")
        await mgr.connect(ws2, "user-1", "session-b")
        count = await mgr.send_personal("user-1", {"type": "broadcast-personal"})
        assert count == 2
        ws1.send_text.assert_called_once()
        ws2.send_text.assert_called_once()

    @pytest.mark.asyncio
    async def test_send_personal_dead_connection_pruned(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws(send_text_raises=True)
        await mgr.connect(ws, "user-1", "session-1")
        count = await mgr.send_personal("user-1", {"type": "x"})
        # Dead connection removed
        assert count == 0
        assert mgr.get_user_connection_count("user-1") == 0

    @pytest.mark.asyncio
    async def test_send_personal_partial_failure(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws_ok = make_ws()
        ws_bad = make_ws(send_text_raises=True)
        await mgr.connect(ws_ok, "user-1", "session-ok")
        await mgr.connect(ws_bad, "user-1", "session-bad")
        count = await mgr.send_personal("user-1", {"type": "x"})
        assert count == 1


class TestConnectionManagerSendToSession:

    @pytest.mark.asyncio
    async def test_send_to_session_delivers_message(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "session-1")
        count = await mgr.send_to_session("session-1", {"type": "y"})
        assert count == 1
        ws.send_text.assert_called_once()

    @pytest.mark.asyncio
    async def test_send_to_session_excludes_websocket(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "session-1")
        await mgr.connect(ws2, "user-2", "session-1")
        count = await mgr.send_to_session("session-1", {"type": "chat"}, exclude_websocket=ws1)
        assert count == 1
        ws1.send_text.assert_not_called()
        ws2.send_text.assert_called_once()

    @pytest.mark.asyncio
    async def test_send_to_session_unknown_session_returns_zero(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        count = await mgr.send_to_session("ghost-session", {"type": "z"})
        assert count == 0

    @pytest.mark.asyncio
    async def test_send_to_session_dead_connection_pruned(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws(send_text_raises=True)
        await mgr.connect(ws, "user-1", "session-1")
        count = await mgr.send_to_session("session-1", {"type": "x"})
        assert count == 0
        assert mgr.get_session_connection_count("session-1") == 0

    @pytest.mark.asyncio
    async def test_send_to_session_multiple_recipients(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2, ws3 = make_ws(), make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "sess")
        await mgr.connect(ws2, "user-2", "sess")
        await mgr.connect(ws3, "user-3", "sess")
        count = await mgr.send_to_session("sess", {"type": "room_msg"})
        assert count == 3


class TestConnectionManagerBroadcast:

    @pytest.mark.asyncio
    async def test_broadcast_reaches_all_users(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "user-1", "s1")
        await mgr.connect(ws2, "user-2", "s2")
        count = await mgr.broadcast({"type": "system"})
        assert count == 2

    @pytest.mark.asyncio
    async def test_broadcast_no_connections_returns_zero(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        count = await mgr.broadcast({"type": "system"})
        assert count == 0

    @pytest.mark.asyncio
    async def test_broadcast_dead_connections_pruned(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws_ok = make_ws()
        ws_bad = make_ws(send_text_raises=True)
        await mgr.connect(ws_ok, "user-1", "s1")
        await mgr.connect(ws_bad, "user-2", "s2")
        count = await mgr.broadcast({"type": "system"})
        assert count == 1
        assert mgr.total_connections == 1

    @pytest.mark.asyncio
    async def test_broadcast_sends_same_payload_to_all(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        await mgr.connect(ws1, "u1", "s1")
        await mgr.connect(ws2, "u2", "s2")
        msg = {"type": "alert", "text": "hello"}
        await mgr.broadcast(msg)
        expected = json.dumps(msg)
        ws1.send_text.assert_called_once_with(expected)
        ws2.send_text.assert_called_once_with(expected)


class TestConnectionManagerQueryHelpers:

    @pytest.mark.asyncio
    async def test_is_user_online_true(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "s1")
        assert mgr.is_user_online("user-1") is True

    @pytest.mark.asyncio
    async def test_is_user_online_false(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        assert mgr.is_user_online("nobody") is False

    @pytest.mark.asyncio
    async def test_is_user_online_false_after_disconnect(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "s1")
        await mgr.disconnect("user-1", "s1", ws)
        assert mgr.is_user_online("user-1") is False

    @pytest.mark.asyncio
    async def test_total_connections_zero_initially(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        assert mgr.total_connections == 0

    @pytest.mark.asyncio
    async def test_total_connections_multiple_users(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        for i in range(5):
            ws = make_ws()
            await mgr.connect(ws, f"user-{i}", f"session-{i}")
        assert mgr.total_connections == 5

    @pytest.mark.asyncio
    async def test_get_user_connection_count_zero(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        assert mgr.get_user_connection_count("missing-user") == 0

    @pytest.mark.asyncio
    async def test_get_session_connection_count_zero(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        assert mgr.get_session_connection_count("missing-session") == 0


class TestConnectionManagerRecordPong:

    @pytest.mark.asyncio
    async def test_record_pong_updates_last_pong(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        info = await mgr.connect(ws, "user-1", "s1")
        old_pong = info.last_pong
        time.sleep(0.01)
        mgr.record_pong("user-1", ws)
        assert info.last_pong > old_pong

    @pytest.mark.asyncio
    async def test_record_pong_nonexistent_user_noop(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        # Should not raise
        mgr.record_pong("ghost", ws)

    @pytest.mark.asyncio
    async def test_record_pong_wrong_websocket_noop(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws1, ws2 = make_ws(), make_ws()
        info = await mgr.connect(ws1, "user-1", "s1")
        original_pong = info.last_pong
        # ws2 is not registered for user-1
        mgr.record_pong("user-1", ws2)
        assert info.last_pong == original_pong


class TestConnectionManagerHeartbeat:

    @pytest.mark.asyncio
    async def test_start_heartbeat_creates_task(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        await mgr.start_heartbeat()
        assert mgr._heartbeat_task is not None
        await mgr.stop_heartbeat()

    @pytest.mark.asyncio
    async def test_start_heartbeat_idempotent(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        await mgr.start_heartbeat()
        task1 = mgr._heartbeat_task
        await mgr.start_heartbeat()  # Second call should not replace task
        task2 = mgr._heartbeat_task
        assert task1 is task2
        await mgr.stop_heartbeat()

    @pytest.mark.asyncio
    async def test_stop_heartbeat_clears_task(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        await mgr.start_heartbeat()
        await mgr.stop_heartbeat()
        assert mgr._heartbeat_task is None

    @pytest.mark.asyncio
    async def test_stop_heartbeat_when_no_task_noop(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        # Should not raise
        await mgr.stop_heartbeat()

    @pytest.mark.asyncio
    async def test_send_pings_removes_timed_out_connections(self):
        from app.websocket.manager import ConnectionManager, HEARTBEAT_INTERVAL, HEARTBEAT_TIMEOUT
        mgr = ConnectionManager()
        ws = make_ws()
        info = await mgr.connect(ws, "user-1", "s1")
        # Force last_pong to be old
        info.last_pong = time.time() - (HEARTBEAT_INTERVAL + HEARTBEAT_TIMEOUT + 5)
        await mgr._send_pings()
        assert mgr.get_user_connection_count("user-1") == 0
        ws.close.assert_called_once()

    @pytest.mark.asyncio
    async def test_send_pings_sends_ping_to_active_connection(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws()
        await mgr.connect(ws, "user-1", "s1")
        await mgr._send_pings()
        ws.send_json.assert_called_once()
        call_args = ws.send_json.call_args[0][0]
        assert call_args["type"] == "ping"
        assert "ts" in call_args

    @pytest.mark.asyncio
    async def test_send_pings_removes_dead_send_json_connections(self):
        from app.websocket.manager import ConnectionManager
        mgr = ConnectionManager()
        ws = make_ws(send_json_raises=True)
        await mgr.connect(ws, "user-1", "s1")
        await mgr._send_pings()
        assert mgr.get_user_connection_count("user-1") == 0


# ===========================================================================
# ConnectionInfo dataclass
# ===========================================================================

class TestConnectionInfo:

    def test_connection_info_defaults(self):
        from app.websocket.manager import ConnectionInfo
        ws = MagicMock()
        before = time.time()
        info = ConnectionInfo(websocket=ws, user_id="u1", session_id="s1")
        after = time.time()
        assert before <= info.connected_at <= after
        assert before <= info.last_pong <= after

    def test_connection_info_stores_websocket(self):
        from app.websocket.manager import ConnectionInfo
        ws = MagicMock()
        info = ConnectionInfo(websocket=ws, user_id="u1", session_id="s1")
        assert info.websocket is ws


# ===========================================================================
# event_handlers.py — handler functions
# ===========================================================================

class TestOnBookingCreated:

    @pytest.mark.asyncio
    async def test_pushes_booking_update_when_booking_id_present(self):
        from app.websocket.event_handlers import _on_booking_created
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"booking_id": "bk-1", "user_id": "u-1"}}
            await _on_booking_created(envelope)
            mock_push.assert_called_once()
            call_args = mock_push.call_args
            assert call_args[0][0] == "bk-1"
            assert call_args[0][1]["event"] == "booking_created"

    @pytest.mark.asyncio
    async def test_pushes_notification_when_user_id_present(self):
        from app.websocket.event_handlers import _on_booking_created
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"booking_id": "bk-1", "user_id": "u-1"}}
            await _on_booking_created(envelope)
            mock_notif.assert_called_once()
            notif_args = mock_notif.call_args[0]
            assert notif_args[0] == "u-1"
            assert "Booking Created" in notif_args[1]["title"]

    @pytest.mark.asyncio
    async def test_no_booking_id_skips_push_booking(self):
        from app.websocket.event_handlers import _on_booking_created
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"user_id": "u-1"}}
            await _on_booking_created(envelope)
            mock_push.assert_not_called()

    @pytest.mark.asyncio
    async def test_no_user_id_skips_notification(self):
        from app.websocket.event_handlers import _on_booking_created
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"booking_id": "bk-1"}}
            await _on_booking_created(envelope)
            mock_notif.assert_not_called()

    @pytest.mark.asyncio
    async def test_empty_envelope_noop(self):
        from app.websocket.event_handlers import _on_booking_created
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            await _on_booking_created({})
            mock_push.assert_not_called()
            mock_notif.assert_not_called()


class TestOnBookingConfirmed:

    @pytest.mark.asyncio
    async def test_pushes_confirmed_status(self):
        from app.websocket.event_handlers import _on_booking_confirmed
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"booking_id": "bk-2", "user_id": "u-2"}}
            await _on_booking_confirmed(envelope)
            push_data = mock_push.call_args[0][1]
            assert push_data["status"] == "confirmed"
            assert push_data["event"] == "booking_confirmed"

    @pytest.mark.asyncio
    async def test_notification_says_confirmed(self):
        from app.websocket.event_handlers import _on_booking_confirmed
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"booking_id": "bk-2", "user_id": "u-2", "booking_reference": "REF-001"}}
            await _on_booking_confirmed(envelope)
            notif = mock_notif.call_args[0][1]
            assert "Confirmed" in notif["title"]


class TestOnBookingCancelled:

    @pytest.mark.asyncio
    async def test_pushes_cancelled_status(self):
        from app.websocket.event_handlers import _on_booking_cancelled
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"booking_id": "bk-3", "user_id": "u-3"}}
            await _on_booking_cancelled(envelope)
            push_data = mock_push.call_args[0][1]
            assert push_data["status"] == "cancelled"

    @pytest.mark.asyncio
    async def test_notification_says_cancelled(self):
        from app.websocket.event_handlers import _on_booking_cancelled
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"booking_id": "bk-3", "user_id": "u-3"}}
            await _on_booking_cancelled(envelope)
            notif = mock_notif.call_args[0][1]
            assert "Cancelled" in notif["title"]


class TestOnPaymentCompleted:

    @pytest.mark.asyncio
    async def test_pushes_payment_completed_event(self):
        from app.websocket.event_handlers import _on_payment_completed
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"booking_id": "bk-4", "user_id": "u-4", "amount": "500", "currency": "KES"}}
            await _on_payment_completed(envelope)
            push_data = mock_push.call_args[0][1]
            assert push_data["event"] == "payment_completed"

    @pytest.mark.asyncio
    async def test_notification_includes_amount(self):
        from app.websocket.event_handlers import _on_payment_completed
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"booking_id": "bk-4", "user_id": "u-4", "amount": "500", "currency": "KES"}}
            await _on_payment_completed(envelope)
            notif = mock_notif.call_args[0][1]
            assert "500" in notif["message"]
            assert "KES" in notif["message"]

    @pytest.mark.asyncio
    async def test_no_booking_id_omits_booking_push(self):
        from app.websocket.event_handlers import _on_payment_completed
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"user_id": "u-4", "amount": "100", "currency": "USD"}}
            await _on_payment_completed(envelope)
            mock_push.assert_not_called()


class TestOnPaymentFailed:

    @pytest.mark.asyncio
    async def test_pushes_notification_on_failure(self):
        from app.websocket.event_handlers import _on_payment_failed
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"user_id": "u-5"}}
            await _on_payment_failed(envelope)
            mock_notif.assert_called_once()
            notif = mock_notif.call_args[0][1]
            assert "Failed" in notif["title"]

    @pytest.mark.asyncio
    async def test_no_user_id_noop(self):
        from app.websocket.event_handlers import _on_payment_failed
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            await _on_payment_failed({"data": {}})
            mock_notif.assert_not_called()

    @pytest.mark.asyncio
    async def test_notification_type_is_payment(self):
        from app.websocket.event_handlers import _on_payment_failed
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            await _on_payment_failed({"data": {"user_id": "u-5"}})
            notif = mock_notif.call_args[0][1]
            assert notif["notification_type"] == "payment"


class TestOnPaymentRefunded:

    @pytest.mark.asyncio
    async def test_pushes_refunded_status(self):
        from app.websocket.event_handlers import _on_payment_refunded
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock) as mock_push, \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock):
            envelope = {"data": {"booking_id": "bk-6", "user_id": "u-6", "amount": "300", "currency": "USD"}}
            await _on_payment_refunded(envelope)
            push_data = mock_push.call_args[0][1]
            assert push_data["status"] == "refunded"

    @pytest.mark.asyncio
    async def test_notification_says_refund_processed(self):
        from app.websocket.event_handlers import _on_payment_refunded
        with patch("app.websocket.bookings.push_booking_update", new_callable=AsyncMock), \
             patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"user_id": "u-6", "amount": "300", "currency": "USD"}}
            await _on_payment_refunded(envelope)
            notif = mock_notif.call_args[0][1]
            assert "Refund" in notif["title"]


class TestOnNotificationSent:

    @pytest.mark.asyncio
    async def test_pushes_notification_to_user(self):
        from app.websocket.event_handlers import _on_notification_sent
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {
                "data": {
                    "user_id": "u-7",
                    "title": "Welcome!",
                    "message": "Thanks for joining.",
                    "notification_type": "info",
                }
            }
            await _on_notification_sent(envelope)
            mock_notif.assert_called_once()
            notif = mock_notif.call_args[0][1]
            assert notif["title"] == "Welcome!"

    @pytest.mark.asyncio
    async def test_no_user_id_noop(self):
        from app.websocket.event_handlers import _on_notification_sent
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            await _on_notification_sent({"data": {}})
            mock_notif.assert_not_called()

    @pytest.mark.asyncio
    async def test_passes_notification_id(self):
        from app.websocket.event_handlers import _on_notification_sent
        notif_id = str(uuid.uuid4())
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"user_id": "u-7", "notification_id": notif_id}}
            await _on_notification_sent(envelope)
            notif = mock_notif.call_args[0][1]
            assert notif["notification_id"] == notif_id

    @pytest.mark.asyncio
    async def test_default_notification_type_info(self):
        from app.websocket.event_handlers import _on_notification_sent
        with patch("app.websocket.notifications.push_notification_to_user", new_callable=AsyncMock) as mock_notif:
            envelope = {"data": {"user_id": "u-7"}}
            await _on_notification_sent(envelope)
            notif = mock_notif.call_args[0][1]
            assert notif["notification_type"] == "info"


class TestRegisterWebSocketEventHandlers:

    def test_registers_seven_handlers(self):
        from app.websocket.event_handlers import register_websocket_event_handlers
        from app.events.event_bus import EventType
        bus = MagicMock()
        register_websocket_event_handlers(bus)
        assert bus.subscribe.call_count == 7

    def test_registers_booking_created(self):
        from app.websocket.event_handlers import register_websocket_event_handlers, _on_booking_created
        from app.events.event_bus import EventType
        bus = MagicMock()
        register_websocket_event_handlers(bus)
        calls = [c[0] for c in bus.subscribe.call_args_list]
        event_types = [c[0] for c in calls]
        assert EventType.BOOKING_CREATED in event_types

    def test_registers_payment_failed(self):
        from app.websocket.event_handlers import register_websocket_event_handlers
        from app.events.event_bus import EventType
        bus = MagicMock()
        register_websocket_event_handlers(bus)
        calls = [c[0] for c in bus.subscribe.call_args_list]
        event_types = [c[0] for c in calls]
        assert EventType.PAYMENT_FAILED in event_types

    def test_registers_notification_sent(self):
        from app.websocket.event_handlers import register_websocket_event_handlers
        from app.events.event_bus import EventType
        bus = MagicMock()
        register_websocket_event_handlers(bus)
        calls = [c[0] for c in bus.subscribe.call_args_list]
        event_types = [c[0] for c in calls]
        assert EventType.NOTIFICATION_SENT in event_types


# ===========================================================================
# bookings.py — push_booking_update, _booking_session_id
# ===========================================================================

class TestBookingSessionId:

    def test_session_id_has_prefix(self):
        from app.websocket.bookings import _booking_session_id
        sid = _booking_session_id("booking-123")
        assert sid.startswith("booking:")

    def test_session_id_contains_booking_id(self):
        from app.websocket.bookings import _booking_session_id
        sid = _booking_session_id("booking-abc")
        assert "booking-abc" in sid

    def test_different_bookings_different_sessions(self):
        from app.websocket.bookings import _booking_session_id
        assert _booking_session_id("bk-1") != _booking_session_id("bk-2")


class TestPushBookingUpdate:

    @pytest.mark.asyncio
    async def test_push_booking_update_calls_send_to_session(self):
        from app.websocket.bookings import push_booking_update
        with patch("app.websocket.bookings.ws_manager") as mock_mgr:
            mock_mgr.send_to_session = AsyncMock(return_value=1)
            result = await push_booking_update("bk-1", {"status": "confirmed"})
            assert result == 1
            mock_mgr.send_to_session.assert_called_once()

    @pytest.mark.asyncio
    async def test_push_booking_update_payload_type(self):
        from app.websocket.bookings import push_booking_update
        with patch("app.websocket.bookings.ws_manager") as mock_mgr:
            mock_mgr.send_to_session = AsyncMock(return_value=0)
            await push_booking_update("bk-1", {"status": "pending"})
            payload = mock_mgr.send_to_session.call_args[0][1]
            assert payload["type"] == "booking_update"

    @pytest.mark.asyncio
    async def test_push_booking_update_includes_booking_id(self):
        from app.websocket.bookings import push_booking_update
        with patch("app.websocket.bookings.ws_manager") as mock_mgr:
            mock_mgr.send_to_session = AsyncMock(return_value=0)
            await push_booking_update("bk-99", {"status": "cancelled"})
            payload = mock_mgr.send_to_session.call_args[0][1]
            assert payload["booking_id"] == "bk-99"

    @pytest.mark.asyncio
    async def test_push_booking_update_includes_timestamp(self):
        from app.websocket.bookings import push_booking_update
        with patch("app.websocket.bookings.ws_manager") as mock_mgr:
            mock_mgr.send_to_session = AsyncMock(return_value=0)
            await push_booking_update("bk-1", {})
            payload = mock_mgr.send_to_session.call_args[0][1]
            assert "timestamp" in payload

    @pytest.mark.asyncio
    async def test_push_booking_update_session_id_uses_prefix(self):
        from app.websocket.bookings import push_booking_update, _BOOKING_SESSION_PREFIX
        with patch("app.websocket.bookings.ws_manager") as mock_mgr:
            mock_mgr.send_to_session = AsyncMock(return_value=0)
            await push_booking_update("bk-55", {})
            session_id_used = mock_mgr.send_to_session.call_args[0][0]
            assert session_id_used == f"{_BOOKING_SESSION_PREFIX}bk-55"


# ===========================================================================
# notifications.py — push_notification_to_user, _notification_session_id
# ===========================================================================

class TestNotificationSessionId:

    def test_session_id_has_prefix(self):
        from app.websocket.notifications import _notification_session_id
        sid = _notification_session_id("user-1")
        assert sid.startswith("notifications:")

    def test_session_id_contains_user_id(self):
        from app.websocket.notifications import _notification_session_id
        sid = _notification_session_id("user-abc")
        assert "user-abc" in sid

    def test_different_users_different_sessions(self):
        from app.websocket.notifications import _notification_session_id
        assert _notification_session_id("u-1") != _notification_session_id("u-2")


class TestPushNotificationToUser:

    @pytest.mark.asyncio
    async def test_calls_send_personal(self):
        from app.websocket.notifications import push_notification_to_user
        with patch("app.websocket.notifications.ws_manager") as mock_mgr:
            mock_mgr.send_personal = AsyncMock(return_value=1)
            result = await push_notification_to_user("u-1", {"title": "Hi"})
            assert result == 1
            mock_mgr.send_personal.assert_called_once()

    @pytest.mark.asyncio
    async def test_payload_type_is_notification(self):
        from app.websocket.notifications import push_notification_to_user
        with patch("app.websocket.notifications.ws_manager") as mock_mgr:
            mock_mgr.send_personal = AsyncMock(return_value=0)
            await push_notification_to_user("u-1", {"title": "Test"})
            payload = mock_mgr.send_personal.call_args[0][1]
            assert payload["type"] == "notification"

    @pytest.mark.asyncio
    async def test_payload_has_data(self):
        from app.websocket.notifications import push_notification_to_user
        notif = {"title": "Alert", "message": "Check this out"}
        with patch("app.websocket.notifications.ws_manager") as mock_mgr:
            mock_mgr.send_personal = AsyncMock(return_value=0)
            await push_notification_to_user("u-1", notif)
            payload = mock_mgr.send_personal.call_args[0][1]
            assert payload["data"] == notif

    @pytest.mark.asyncio
    async def test_payload_has_timestamp(self):
        from app.websocket.notifications import push_notification_to_user
        with patch("app.websocket.notifications.ws_manager") as mock_mgr:
            mock_mgr.send_personal = AsyncMock(return_value=0)
            await push_notification_to_user("u-1", {})
            payload = mock_mgr.send_personal.call_args[0][1]
            assert "timestamp" in payload

    @pytest.mark.asyncio
    async def test_sends_to_correct_user(self):
        from app.websocket.notifications import push_notification_to_user
        with patch("app.websocket.notifications.ws_manager") as mock_mgr:
            mock_mgr.send_personal = AsyncMock(return_value=0)
            await push_notification_to_user("user-xyz", {})
            user_id_arg = mock_mgr.send_personal.call_args[0][0]
            assert user_id_arg == "user-xyz"


# ===========================================================================
# chat.py — _authenticate, _persist_message helpers
# ===========================================================================

class TestAuthenticate:

    @pytest.mark.asyncio
    async def test_returns_none_when_no_token(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        result = await _authenticate(ws, None)
        assert result is None
        ws.close.assert_called_once_with(code=4001, reason="Authentication required")

    @pytest.mark.asyncio
    async def test_returns_none_when_empty_token(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        result = await _authenticate(ws, "")
        assert result is None

    @pytest.mark.asyncio
    async def test_returns_user_id_when_valid_token(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        with patch("app.websocket.chat.decode_token", return_value={"sub": "user-42"}):
            result = await _authenticate(ws, "valid-token")
        assert result == "user-42"

    @pytest.mark.asyncio
    async def test_returns_none_when_token_has_no_sub(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        with patch("app.websocket.chat.decode_token", return_value={}):
            result = await _authenticate(ws, "bad-token")
        assert result is None
        ws.close.assert_called_once_with(code=4001, reason="Invalid token")

    @pytest.mark.asyncio
    async def test_returns_none_when_decode_raises(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        with patch("app.websocket.chat.decode_token", side_effect=ValueError("bad")):
            result = await _authenticate(ws, "invalid")
        assert result is None
        ws.close.assert_called_once_with(code=4001, reason="Invalid token")

    @pytest.mark.asyncio
    async def test_does_not_close_on_valid_token(self):
        from app.websocket.chat import _authenticate
        ws = make_ws()
        with patch("app.websocket.chat.decode_token", return_value={"sub": "u-1"}):
            await _authenticate(ws, "good-token")
        ws.close.assert_not_called()


class TestPersistMessage:

    @pytest.mark.asyncio
    async def test_returns_dict_with_expected_keys(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-1", "user-1", "Hello!", "text")
        for key in ("id", "session_id", "sender_id", "content", "message_type", "created_at"):
            assert key in result

    @pytest.mark.asyncio
    async def test_returns_correct_content(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-1", "user-1", "Test content", "text")
        assert result["content"] == "Test content"

    @pytest.mark.asyncio
    async def test_returns_correct_session_id(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-abc", "user-1", "msg", "text")
        assert result["session_id"] == "sess-abc"

    @pytest.mark.asyncio
    async def test_returns_correct_sender_id(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-1", "sender-99", "msg", "text")
        assert result["sender_id"] == "sender-99"

    @pytest.mark.asyncio
    async def test_returns_correct_message_type(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-1", "user-1", "img data", "image")
        assert result["message_type"] == "image"

    @pytest.mark.asyncio
    async def test_id_is_valid_uuid_string(self):
        from app.websocket.chat import _persist_message
        with patch("app.websocket.chat.async_session_maker", None):
            result = await _persist_message("sess-1", "user-1", "msg", "text")
        # Should not raise
        uuid.UUID(result["id"])
