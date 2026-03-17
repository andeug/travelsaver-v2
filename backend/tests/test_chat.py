"""Tests for live chat endpoints in app/api/v1/support.py."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


@pytest.mark.asyncio
async def test_create_chat_session(client: AsyncClient, test_user: User):
    """POST /support/chat/sessions creates a new waiting session."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["user_id"] == str(test_user.id)
    assert data["status"] == "waiting"
    assert data["agent_id"] is None


@pytest.mark.asyncio
async def test_create_chat_session_reuses_existing(client: AsyncClient, test_user: User):
    """POST /support/chat/sessions returns existing active/waiting session for same user."""
    headers = auth_headers(test_user)
    resp1 = await client.post("/api/v1/support/chat/sessions", headers=headers)
    assert resp1.status_code == 201
    session_id_1 = resp1.json()["id"]

    resp2 = await client.post("/api/v1/support/chat/sessions", headers=headers)
    # Should reuse: returns 201 but same id
    assert resp2.status_code == 201
    session_id_2 = resp2.json()["id"]
    assert session_id_1 == session_id_2


@pytest.mark.asyncio
async def test_create_chat_session_unauthenticated(client: AsyncClient):
    """POST /support/chat/sessions without auth returns 401."""
    resp = await client.post("/api/v1/support/chat/sessions")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_chat_sessions_staff(
    client: AsyncClient, test_user: User, staff_user: User
):
    """GET /support/chat/sessions returns sessions list for staff."""
    # Create a session as regular user
    await client.post(
        "/api/v1/support/chat/sessions", headers=auth_headers(test_user)
    )

    headers = auth_headers(staff_user)
    resp = await client.get("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_list_chat_sessions_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /support/chat/sessions returns 403 for regular users."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_my_chat_sessions(client: AsyncClient, test_user: User):
    """GET /support/chat/my-sessions returns the user's own sessions."""
    headers = auth_headers(test_user)
    # Create a session first
    await client.post("/api/v1/support/chat/sessions", headers=headers)

    resp = await client.get("/api/v1/support/chat/my-sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert len(data["items"]) >= 1
    # All sessions belong to the requesting user
    for item in data["items"]:
        assert item["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_get_chat_session(client: AsyncClient, test_user: User):
    """GET /support/chat/sessions/{id} returns session details."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=headers
    )
    session_id = create_resp.json()["id"]

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session_id}", headers=headers
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == session_id
    assert resp.json()["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_send_chat_message(client: AsyncClient, test_user: User):
    """POST /support/chat/sessions/{id}/messages sends a message."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=headers
    )
    session_id = create_resp.json()["id"]

    msg_resp = await client.post(
        f"/api/v1/support/chat/sessions/{session_id}/messages",
        json={"content": "Hello, I need help!", "message_type": "text"},
        headers=headers,
    )
    assert msg_resp.status_code == 201
    data = msg_resp.json()
    assert data["content"] == "Hello, I need help!"
    assert data["message_type"] == "text"
    assert data["sender_id"] == str(test_user.id)
    assert data["session_id"] == session_id


@pytest.mark.asyncio
async def test_get_chat_messages(client: AsyncClient, test_user: User):
    """GET /support/chat/sessions/{id}/messages returns message list."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=headers
    )
    session_id = create_resp.json()["id"]

    # Send two messages
    await client.post(
        f"/api/v1/support/chat/sessions/{session_id}/messages",
        json={"content": "First message"},
        headers=headers,
    )
    await client.post(
        f"/api/v1/support/chat/sessions/{session_id}/messages",
        json={"content": "Second message"},
        headers=headers,
    )

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session_id}/messages",
        headers=headers,
    )
    assert resp.status_code == 200
    messages = resp.json()
    assert len(messages) >= 2
    contents = [m["content"] for m in messages]
    assert "First message" in contents
    assert "Second message" in contents


@pytest.mark.asyncio
async def test_accept_chat_session(
    client: AsyncClient, test_user: User, staff_user: User
):
    """PUT /support/chat/sessions/{id}/accept sets status=active and agent_id."""
    # Create session as user
    user_headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=user_headers
    )
    session_id = create_resp.json()["id"]
    assert create_resp.json()["status"] == "waiting"

    # Staff accepts
    staff_headers = auth_headers(staff_user)
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/accept",
        headers=staff_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "active"
    assert data["agent_id"] == str(staff_user.id)


@pytest.mark.asyncio
async def test_accept_chat_session_forbidden_for_user(
    client: AsyncClient, test_user: User
):
    """PUT /support/chat/sessions/{id}/accept returns 403 for regular user."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=headers
    )
    session_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/accept",
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_release_chat_session(
    client: AsyncClient, test_user: User, staff_user: User
):
    """PUT /support/chat/sessions/{id}/release sets status back to waiting."""
    user_headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=user_headers
    )
    session_id = create_resp.json()["id"]

    staff_headers = auth_headers(staff_user)
    # Accept first
    await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/accept",
        headers=staff_headers,
    )

    # Release
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/release",
        headers=staff_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "waiting"
    assert data["agent_id"] is None


@pytest.mark.asyncio
async def test_close_chat_session(client: AsyncClient, test_user: User):
    """PUT /support/chat/sessions/{id}/close closes the session."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=headers
    )
    session_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/close",
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Chat session closed successfully"


@pytest.mark.asyncio
async def test_close_chat_session_other_user_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Another regular user cannot close someone else's session."""
    h1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/chat/sessions", headers=h1
    )
    session_id = create_resp.json()["id"]

    h2 = auth_headers(test_user2)
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session_id}/close",
        headers=h2,
    )
    assert resp.status_code == 403
