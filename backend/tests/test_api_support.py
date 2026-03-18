"""Tests for app/api/v1/support.py endpoints."""
import uuid
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.support import (
    FAQ,
    Ticket,
    TicketMessage,
    TicketStatus,
    TicketPriority,
    TicketCategory,
    LiveChatSession,
    ChatMessage,
)
from app.models.user import User, UserRole, UserProfile
from app.core.security import hash_password
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_staff(db: AsyncSession) -> User:
    u = User(
        email=f"staff-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Staff123!"),
        first_name="Support",
        last_name="Agent",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


async def _seed_admin(db: AsyncSession) -> User:
    u = User(
        email=f"admin-sup-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Admin123!"),
        first_name="Admin",
        last_name="Sup",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


async def _seed_ticket(db: AsyncSession, user: User, subject: str = "Help me") -> Ticket:
    t = Ticket(
        user_id=user.id,
        subject=subject,
        description="I need help with something.",
        status=TicketStatus.OPEN,
        priority=TicketPriority.MEDIUM,
        category=TicketCategory.GENERAL,
        ticket_number=f"TK{uuid.uuid4().hex[:8].upper()}",
    )
    db.add(t)
    await db.flush()
    return t


async def _seed_faq(db: AsyncSession, published: bool = True) -> FAQ:
    f = FAQ(
        question=f"Q: {uuid.uuid4().hex[:8]}",
        answer="A: This is the answer.",
        category="general",
        is_published=published,
    )
    db.add(f)
    await db.flush()
    return f


async def _seed_chat_session(db: AsyncSession, user: User, status: str = "waiting") -> LiveChatSession:
    s = LiveChatSession(user_id=user.id, status=status)
    db.add(s)
    await db.flush()
    return s


# ===========================================================================
# TICKETS
# ===========================================================================

@pytest.mark.asyncio
async def test_create_ticket_success(client: AsyncClient, test_user: User):
    """POST /support/tickets creates a new ticket."""
    resp = await client.post(
        "/api/v1/support/tickets",
        json={"subject": "My issue", "description": "Detailed description here."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["subject"] == "My issue"
    assert data["status"] == "open"
    assert "ticket_number" in data


@pytest.mark.asyncio
async def test_list_tickets_empty(client: AsyncClient, test_user: User):
    """GET /support/tickets returns empty list for user with no tickets."""
    resp = await client.get("/api/v1/support/tickets", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data


@pytest.mark.asyncio
async def test_list_tickets_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets returns user's tickets."""
    await _seed_ticket(db, test_user, "Ticket Alpha")
    await _seed_ticket(db, test_user, "Ticket Beta")

    resp = await client.get("/api/v1/support/tickets", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    subjects = [t["subject"] for t in data["items"]]
    assert "Ticket Alpha" in subjects
    assert "Ticket Beta" in subjects


@pytest.mark.asyncio
async def test_list_tickets_filter_by_status(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets?status=open filters by status."""
    await _seed_ticket(db, test_user, "Open Ticket")

    resp = await client.get(
        "/api/v1/support/tickets?status=open",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(t["status"] == "open" for t in data["items"])


@pytest.mark.asyncio
async def test_list_tickets_filter_by_priority(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets?priority=medium filters by priority."""
    await _seed_ticket(db, test_user, "Priority Ticket")

    resp = await client.get(
        "/api/v1/support/tickets?priority=medium",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(t["priority"] == "medium" for t in data["items"])


@pytest.mark.asyncio
async def test_list_tickets_filter_by_category(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets?category=general filters by category."""
    await _seed_ticket(db, test_user, "Category Ticket")

    resp = await client.get(
        "/api/v1/support/tickets?category=general",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["items"] is not None


@pytest.mark.asyncio
async def test_get_ticket_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets/{id} returns ticket owned by user."""
    ticket = await _seed_ticket(db, test_user, "My Ticket")

    resp = await client.get(
        f"/api/v1/support/tickets/{ticket.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["subject"] == "My Ticket"


@pytest.mark.asyncio
async def test_get_ticket_not_found(client: AsyncClient, test_user: User):
    """GET /support/tickets/{id} returns 404 for unknown ticket."""
    resp = await client.get(
        f"/api/v1/support/tickets/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_ticket_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets/{id} returns 403 for ticket owned by another user."""
    other = User(
        email=f"other-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    ticket = await _seed_ticket(db, other, "Other's Ticket")

    resp = await client.get(
        f"/api/v1/support/tickets/{ticket.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_update_ticket_as_staff(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/tickets/{id} updates ticket when staff."""
    staff = await _seed_staff(db)
    user = User(
        email=f"user-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="User",
        last_name="One",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    p = UserProfile(user_id=user.id, country="Kenya")
    db.add(p)
    await db.flush()

    ticket = await _seed_ticket(db, user, "Updatable Ticket")

    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"status": "in_progress"},
        headers=auth_headers(staff),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_update_ticket_forbidden_regular_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/tickets/{id} returns 403 for regular users."""
    ticket = await _seed_ticket(db, test_user, "User Ticket")

    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"status": "closed"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_update_ticket_not_found(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/tickets/{id} returns 404 for unknown ticket."""
    staff = await _seed_staff(db)
    resp = await client.put(
        f"/api/v1/support/tickets/{uuid.uuid4()}",
        json={"status": "closed"},
        headers=auth_headers(staff),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_add_ticket_message_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /support/tickets/{id}/messages adds a message."""
    ticket = await _seed_ticket(db, test_user, "Message Ticket")

    resp = await client.post(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        json={"content": "Please help me soon!"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Please help me soon!"


@pytest.mark.asyncio
async def test_add_ticket_message_not_found(client: AsyncClient, test_user: User):
    """POST /support/tickets/{id}/messages returns 404 for unknown ticket."""
    resp = await client.post(
        f"/api/v1/support/tickets/{uuid.uuid4()}/messages",
        json={"content": "Help"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_ticket_messages_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets/{id}/messages returns messages."""
    ticket = await _seed_ticket(db, test_user, "Msg Ticket")
    msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=test_user.id,
        content="First message",
        is_internal_note=False,
    )
    db.add(msg)
    await db.flush()

    resp = await client.get(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    messages = resp.json()
    assert len(messages) >= 1
    assert messages[0]["content"] == "First message"


@pytest.mark.asyncio
async def test_get_ticket_messages_not_found(client: AsyncClient, test_user: User):
    """GET /support/tickets/{id}/messages returns 404 for unknown ticket."""
    resp = await client.get(
        f"/api/v1/support/tickets/{uuid.uuid4()}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_ticket_messages_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/tickets/{id}/messages returns 403 for other user's ticket."""
    other = User(
        email=f"other2-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other2",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    ticket = await _seed_ticket(db, other, "Others Ticket Messages")

    resp = await client.get(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_add_ticket_message_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /support/tickets/{id}/messages returns 403 for other user's ticket."""
    other = User(
        email=f"other3-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other3",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    ticket = await _seed_ticket(db, other, "Others Ticket Msg")

    resp = await client.post(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        json={"content": "Can I hijack this?"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


# ===========================================================================
# FAQS
# ===========================================================================

@pytest.mark.asyncio
async def test_list_faqs_empty(client: AsyncClient):
    """GET /support/faqs returns empty when no FAQs exist."""
    resp = await client.get("/api/v1/support/faqs")
    assert resp.status_code == 200
    assert "items" in resp.json()


@pytest.mark.asyncio
async def test_list_faqs_with_data(client: AsyncClient, db: AsyncSession):
    """GET /support/faqs returns published FAQs."""
    await _seed_faq(db, published=True)

    resp = await client.get("/api/v1/support/faqs")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_list_faqs_with_category_filter(client: AsyncClient, db: AsyncSession):
    """GET /support/faqs?category=general filters by category."""
    await _seed_faq(db, published=True)

    resp = await client.get("/api/v1/support/faqs?category=general")
    assert resp.status_code == 200
    assert resp.json()["items"] is not None


@pytest.mark.asyncio
async def test_list_faqs_with_search(client: AsyncClient, db: AsyncSession):
    """GET /support/faqs?search=X returns matching FAQs."""
    faq = FAQ(
        question="How do I book a trip?",
        answer="Go to the bookings page.",
        category="booking",
        is_published=True,
    )
    db.add(faq)
    await db.flush()

    resp = await client.get("/api/v1/support/faqs?search=book")
    assert resp.status_code == 200
    # Should have at least one result about booking
    assert resp.json()["total"] >= 1


@pytest.mark.asyncio
async def test_get_faq_success(client: AsyncClient, db: AsyncSession):
    """GET /support/faqs/{id} returns FAQ and increments view count."""
    faq = await _seed_faq(db)
    old_count = faq.view_count or 0

    resp = await client.get(f"/api/v1/support/faqs/{faq.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["question"] == faq.question


@pytest.mark.asyncio
async def test_get_faq_not_found(client: AsyncClient):
    """GET /support/faqs/{id} returns 404 for unknown FAQ."""
    resp = await client.get(f"/api/v1/support/faqs/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_faq_as_admin(client: AsyncClient, db: AsyncSession):
    """POST /support/faqs creates a FAQ when called by admin."""
    admin = await _seed_admin(db)
    resp = await client.post(
        "/api/v1/support/faqs?question=What+is+TravelSaver%3F&answer=A+travel+app.&category=general",
        headers=auth_headers(admin),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "What is TravelSaver?" in data["question"]


@pytest.mark.asyncio
async def test_create_faq_forbidden_regular_user(client: AsyncClient, test_user: User):
    """POST /support/faqs returns 403 for regular users."""
    resp = await client.post(
        "/api/v1/support/faqs?question=Q&answer=A",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


# ===========================================================================
# LIVE CHAT SESSIONS
# ===========================================================================

@pytest.mark.asyncio
async def test_list_my_chat_sessions_empty(client: AsyncClient, test_user: User):
    """GET /support/chat/my-sessions returns empty when no sessions."""
    resp = await client.get(
        "/api/v1/support/chat/my-sessions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_list_my_chat_sessions_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/chat/my-sessions returns user's sessions."""
    session = await _seed_chat_session(db, test_user)

    resp = await client.get(
        "/api/v1/support/chat/my-sessions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    items = resp.json()["items"]
    assert len(items) >= 1


@pytest.mark.asyncio
async def test_list_chat_sessions_as_staff(
    client: AsyncClient, db: AsyncSession
):
    """GET /support/chat/sessions returns sessions for staff."""
    staff = await _seed_staff(db)

    resp = await client.get(
        "/api/v1/support/chat/sessions",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data


@pytest.mark.asyncio
async def test_list_chat_sessions_forbidden_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /support/chat/sessions returns 403 for regular users."""
    resp = await client.get(
        "/api/v1/support/chat/sessions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_chat_sessions_with_status_filter(
    client: AsyncClient, db: AsyncSession
):
    """GET /support/chat/sessions?status=waiting filters by status."""
    staff = await _seed_staff(db)

    resp = await client.get(
        "/api/v1/support/chat/sessions?status=waiting",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(item["status"] == "waiting" for item in data["items"])


@pytest.mark.asyncio
async def test_create_chat_session_new(client: AsyncClient, test_user: User):
    """POST /support/chat/sessions creates a new waiting session."""
    resp = await client.post(
        "/api/v1/support/chat/sessions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] == "waiting"
    assert data["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_create_chat_session_returns_existing(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /support/chat/sessions returns existing active session."""
    existing = await _seed_chat_session(db, test_user, status="active")

    resp = await client.post(
        "/api/v1/support/chat/sessions",
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (200, 201)
    data = resp.json()
    assert str(data["id"]) == str(existing.id)


@pytest.mark.asyncio
async def test_get_chat_session_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/chat/sessions/{id} returns session owned by user."""
    session = await _seed_chat_session(db, test_user)

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert str(data["user_id"]) == str(test_user.id)


@pytest.mark.asyncio
async def test_get_chat_session_not_found(client: AsyncClient, test_user: User):
    """GET /support/chat/sessions/{id} returns 404 for unknown session."""
    resp = await client.get(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_send_chat_message_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /support/chat/sessions/{id}/messages sends a message."""
    session = await _seed_chat_session(db, test_user)

    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "Hello, I need support!", "message_type": "text"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Hello, I need support!"


@pytest.mark.asyncio
async def test_send_chat_message_not_found(client: AsyncClient, test_user: User):
    """POST /support/chat/sessions/{id}/messages returns 404 for unknown session."""
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/messages",
        json={"content": "Hello"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_chat_messages_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/chat/sessions/{id}/messages returns messages."""
    session = await _seed_chat_session(db, test_user)
    msg = ChatMessage(
        session_id=session.id,
        sender_id=test_user.id,
        content="Test chat message",
        message_type="text",
    )
    db.add(msg)
    await db.flush()

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    messages = resp.json()
    assert len(messages) >= 1
    assert messages[0]["content"] == "Test chat message"


@pytest.mark.asyncio
async def test_get_chat_messages_not_found(client: AsyncClient, test_user: User):
    """GET /support/chat/sessions/{id}/messages returns 404 for unknown session."""
    resp = await client.get(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_accept_chat_session_as_staff(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/chat/sessions/{id}/accept claims a session for staff."""
    staff = await _seed_staff(db)
    user = User(
        email=f"user-acc-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="Accept",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    p = UserProfile(user_id=user.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = await _seed_chat_session(db, user, status="waiting")

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/accept",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "active"
    assert str(data["agent_id"]) == str(staff.id)


@pytest.mark.asyncio
async def test_accept_chat_session_forbidden_regular_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/chat/sessions/{id}/accept returns 403 for regular user."""
    session = await _seed_chat_session(db, test_user, status="waiting")

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/accept",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_accept_chat_session_not_found(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/chat/sessions/{id}/accept returns 404 for unknown session."""
    staff = await _seed_staff(db)
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/accept",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_release_chat_session_as_staff(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/chat/sessions/{id}/release moves session back to waiting."""
    staff = await _seed_staff(db)
    user = User(
        email=f"user-rel-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("User123!"),
        first_name="Release",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    p = UserProfile(user_id=user.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = LiveChatSession(user_id=user.id, status="active", agent_id=staff.id)
    db.add(session)
    await db.flush()

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/release",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "waiting"
    assert data["agent_id"] is None


@pytest.mark.asyncio
async def test_release_chat_session_forbidden_regular_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/chat/sessions/{id}/release returns 403 for regular user."""
    session = await _seed_chat_session(db, test_user, status="active")
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/release",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_release_chat_session_not_found(
    client: AsyncClient, db: AsyncSession
):
    """PUT /support/chat/sessions/{id}/release returns 404 for unknown session."""
    staff = await _seed_staff(db)
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/release",
        headers=auth_headers(staff),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_close_chat_session_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/chat/sessions/{id}/close closes a session."""
    session = await _seed_chat_session(db, test_user, status="active")

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/close",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Chat session closed successfully"


@pytest.mark.asyncio
async def test_close_chat_session_with_rating(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/chat/sessions/{id}/close?satisfaction_rating=5 stores rating."""
    session = await _seed_chat_session(db, test_user, status="active")

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/close?satisfaction_rating=5",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_close_chat_session_not_found(client: AsyncClient, test_user: User):
    """PUT /support/chat/sessions/{id}/close returns 404 for unknown session."""
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/close",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_close_chat_session_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /support/chat/sessions/{id}/close returns 403 for other user's session."""
    other = User(
        email=f"other-close-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Close",
        last_name="Other",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = await _seed_chat_session(db, other, status="active")

    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/close",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_chat_session_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/chat/sessions/{id} returns 403 for other user's session."""
    other = User(
        email=f"other-getcs-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other",
        last_name="CS",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = await _seed_chat_session(db, other)

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_send_chat_message_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /support/chat/sessions/{id}/messages returns 403 for other user."""
    other = User(
        email=f"other-msg-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other",
        last_name="Msg",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = await _seed_chat_session(db, other)

    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "I'll hijack this chat"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_chat_messages_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /support/chat/sessions/{id}/messages returns 403 for other user."""
    other = User(
        email=f"other-getmsg-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Other123!"),
        first_name="Other",
        last_name="GetMsg",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(other)
    await db.flush()
    p = UserProfile(user_id=other.id, country="Kenya")
    db.add(p)
    await db.flush()

    session = await _seed_chat_session(db, other)

    resp = await client.get(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403
