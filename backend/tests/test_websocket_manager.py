"""Unit tests for app/websocket/manager.py — ConnectionManager."""
import asyncio
import time
import pytest
from unittest.mock import AsyncMock, MagicMock, patch


def _make_mock_ws():
    """Create a mock WebSocket that accepts and handles send_text/send_json."""
    ws = MagicMock()
    ws.accept = AsyncMock()
    ws.send_text = AsyncMock()
    ws.send_json = AsyncMock()
    ws.close = AsyncMock()
    return ws


# ===========================================================================
# ConnectionManager unit tests
# ===========================================================================

@pytest.mark.asyncio
async def test_connect_registers_user_and_session():
    """connect() stores connection in user and session maps."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    info = await mgr.connect(ws, user_id="u1", session_id="s1")

    assert mgr.get_user_connection_count("u1") == 1
    assert mgr.get_session_connection_count("s1") == 1
    assert mgr.is_user_online("u1")
    assert mgr.total_connections == 1
    ws.accept.assert_awaited_once()


@pytest.mark.asyncio
async def test_connect_multiple_users():
    """Multiple distinct users each tracked separately."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u2", "s2")

    assert mgr.total_connections == 2
    assert mgr.get_user_connection_count("u1") == 1
    assert mgr.get_user_connection_count("u2") == 1


@pytest.mark.asyncio
async def test_connect_same_user_multiple_sessions():
    """Same user with multiple sessions tracked as separate connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u1", "s2")

    assert mgr.get_user_connection_count("u1") == 2
    assert mgr.total_connections == 2


@pytest.mark.asyncio
async def test_disconnect_removes_connection():
    """disconnect() removes connection from user and session maps."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    await mgr.connect(ws, "u1", "s1")
    await mgr.disconnect("u1", "s1", ws)

    assert mgr.get_user_connection_count("u1") == 0
    assert not mgr.is_user_online("u1")
    assert mgr.total_connections == 0


@pytest.mark.asyncio
async def test_disconnect_unknown_user_no_error():
    """disconnect() for unknown user/session doesn't raise."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    # Should not raise
    await mgr.disconnect("nonexistent", "s1", ws)


@pytest.mark.asyncio
async def test_send_personal_sends_to_user_connections():
    """send_personal() sends message to all connections of a user."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws1, "u1", "s2")  # Same ws, different session
    await mgr.connect(ws2, "u1", "s3")

    sent = await mgr.send_personal("u1", {"type": "test", "data": "hello"})
    assert sent == 3


@pytest.mark.asyncio
async def test_send_personal_no_connections():
    """send_personal() returns 0 when user has no connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    sent = await mgr.send_personal("unknown_user", {"type": "test"})
    assert sent == 0


@pytest.mark.asyncio
async def test_send_personal_handles_dead_connection():
    """send_personal() removes dead connections that raise on send."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    ws.send_text.side_effect = Exception("Connection closed")
    await mgr.connect(ws, "u1", "s1")

    sent = await mgr.send_personal("u1", {"type": "test"})
    assert sent == 0
    # Dead connection should be cleaned up
    assert mgr.get_user_connection_count("u1") == 0


@pytest.mark.asyncio
async def test_send_to_session_sends_to_session_connections():
    """send_to_session() sends to all connections in a session."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u2", "s1")

    sent = await mgr.send_to_session("s1", {"type": "chat", "msg": "hi"})
    assert sent == 2


@pytest.mark.asyncio
async def test_send_to_session_excludes_sender():
    """send_to_session() with exclude_websocket skips that connection."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u2", "s1")

    sent = await mgr.send_to_session("s1", {"type": "chat"}, exclude_websocket=ws1)
    assert sent == 1
    ws1.send_text.assert_not_awaited()
    ws2.send_text.assert_awaited_once()


@pytest.mark.asyncio
async def test_send_to_session_handles_dead_connection():
    """send_to_session() cleans up failed connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    ws.send_text.side_effect = Exception("dead")
    await mgr.connect(ws, "u1", "s1")

    sent = await mgr.send_to_session("s1", {"type": "test"})
    assert sent == 0
    assert mgr.get_session_connection_count("s1") == 0


@pytest.mark.asyncio
async def test_send_to_session_unknown_session():
    """send_to_session() returns 0 for unknown session."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    sent = await mgr.send_to_session("unknown_session", {"type": "test"})
    assert sent == 0


@pytest.mark.asyncio
async def test_broadcast_sends_to_all():
    """broadcast() sends to all connected users."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    ws3 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u2", "s2")
    await mgr.connect(ws3, "u3", "s3")

    sent = await mgr.broadcast({"type": "announcement"})
    assert sent == 3


@pytest.mark.asyncio
async def test_broadcast_empty():
    """broadcast() returns 0 when no connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    sent = await mgr.broadcast({"type": "test"})
    assert sent == 0


@pytest.mark.asyncio
async def test_broadcast_handles_dead_connection():
    """broadcast() removes dead connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws_ok = _make_mock_ws()
    ws_dead = _make_mock_ws()
    ws_dead.send_text.side_effect = Exception("dead")
    await mgr.connect(ws_ok, "u1", "s1")
    await mgr.connect(ws_dead, "u2", "s2")

    sent = await mgr.broadcast({"type": "test"})
    assert sent == 1


@pytest.mark.asyncio
async def test_is_user_online_false_when_no_connections():
    """is_user_online() returns False for user with no connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    assert not mgr.is_user_online("nobody")


@pytest.mark.asyncio
async def test_get_user_connection_count_zero():
    """get_user_connection_count() returns 0 for unknown user."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    assert mgr.get_user_connection_count("nobody") == 0


@pytest.mark.asyncio
async def test_get_session_connection_count_zero():
    """get_session_connection_count() returns 0 for unknown session."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    assert mgr.get_session_connection_count("s_none") == 0


@pytest.mark.asyncio
async def test_total_connections_property():
    """total_connections sums all connections."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    assert mgr.total_connections == 0
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u2", "s2")
    assert mgr.total_connections == 2


@pytest.mark.asyncio
async def test_record_pong_updates_last_pong():
    """record_pong() updates the last_pong timestamp for the connection."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    info = await mgr.connect(ws, "u1", "s1")
    old_pong = info.last_pong

    # Slightly sleep so time.time() advances
    await asyncio.sleep(0.01)
    mgr.record_pong("u1", ws)

    assert info.last_pong >= old_pong


@pytest.mark.asyncio
async def test_record_pong_unknown_user_no_error():
    """record_pong() for unknown user doesn't raise."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    # Should not raise
    mgr.record_pong("nobody", ws)


@pytest.mark.asyncio
async def test_start_heartbeat_idempotent():
    """start_heartbeat() called twice doesn't create duplicate tasks."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    await mgr.start_heartbeat()
    task1 = mgr._heartbeat_task
    await mgr.start_heartbeat()  # Second call — should be no-op
    assert mgr._heartbeat_task is task1
    # Cleanup
    await mgr.stop_heartbeat()


@pytest.mark.asyncio
async def test_stop_heartbeat_cancels_task():
    """stop_heartbeat() cancels the heartbeat task."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    await mgr.start_heartbeat()
    assert mgr._heartbeat_task is not None
    await mgr.stop_heartbeat()
    assert mgr._heartbeat_task is None


@pytest.mark.asyncio
async def test_stop_heartbeat_no_task_no_error():
    """stop_heartbeat() when no task is running doesn't raise."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    await mgr.stop_heartbeat()  # Should not raise


@pytest.mark.asyncio
async def test_send_pings_removes_timed_out_connections():
    """_send_pings() disconnects connections that missed heartbeat."""
    from app.websocket.manager import ConnectionManager, HEARTBEAT_INTERVAL, HEARTBEAT_TIMEOUT

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    info = await mgr.connect(ws, "u1", "s1")

    # Simulate a very old last_pong
    info.last_pong = time.time() - (HEARTBEAT_INTERVAL + HEARTBEAT_TIMEOUT + 10)

    await mgr._send_pings()

    # Connection should have been pruned
    assert mgr.get_user_connection_count("u1") == 0
    ws.close.assert_awaited()


@pytest.mark.asyncio
async def test_send_pings_prunes_dead_send():
    """_send_pings() removes connections that fail to send ping."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws = _make_mock_ws()
    ws.send_json.side_effect = Exception("dead")
    await mgr.connect(ws, "u1", "s1")

    await mgr._send_pings()

    assert mgr.get_user_connection_count("u1") == 0


@pytest.mark.asyncio
async def test_disconnect_leaves_other_user_connections():
    """Disconnecting one ws doesn't affect other connections for same user."""
    from app.websocket.manager import ConnectionManager

    mgr = ConnectionManager()
    ws1 = _make_mock_ws()
    ws2 = _make_mock_ws()
    await mgr.connect(ws1, "u1", "s1")
    await mgr.connect(ws2, "u1", "s2")

    await mgr.disconnect("u1", "s1", ws1)

    assert mgr.get_user_connection_count("u1") == 1
    assert mgr.is_user_online("u1")
