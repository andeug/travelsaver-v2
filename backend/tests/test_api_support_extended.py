"""Extended pytest tests for app/api/v1/support.py — targeting uncovered lines.

Covers:
  - Ticket listing with filters (lines 216-222)
  - Ticket get / 403 isolation (239-254)
  - Ticket update / 404 / 403 (267-289)
  - Ticket messages add / 403 / 404 (302-328)
  - Ticket messages list / 403 / 404 (340-363)
  - FAQ get / 404 / view-count increment (418-429)
  - FAQ create (staff only) (467-479)
  - My-chat-sessions listing (503-522)
  - Chat session create / idempotency (542-560)
  - Chat session get / 403 / 404 (572-587)
  - Chat send message / 403 / 404 (600-627)
  - Chat get messages (639-677)
  - Accept chat session / 404 / 403 (692-704)
  - Release chat session / 404 / 403 (719-741)
  - Close chat session / 403 / 404 / rating (754-776)
"""
import uuid

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole
from app.models.support import (
    Ticket,
    TicketStatus,
    TicketPriority,
    TicketCategory,
    TicketMessage,
    FAQ,
    LiveChatSession,
    ChatMessage,
)
from app.core.security import hash_password
from app.models.user import UserProfile
from app.models.communication import NotificationPreference


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _ticket_payload(**overrides) -> dict:
    base = {
        "subject": "Test Issue",
        "description": "A detailed description of the issue.",
        "priority": "medium",
        "category": "general",
    }
    base.update(overrides)
    return base


async def _make_ticket(db: AsyncSession, user: User, **kwargs) -> Ticket:
    """Create a ticket directly in the DB (no HTTP round-trip)."""
    ticket_num = f"TK{uuid.uuid4().hex[:12].upper()}"
    ticket = Ticket(
        user_id=user.id,
        subject=kwargs.get("subject", "Direct ticket"),
        description=kwargs.get("description", "Test description"),
        priority=kwargs.get("priority", TicketPriority.MEDIUM),
        category=kwargs.get("category", TicketCategory.GENERAL),
        ticket_number=ticket_num,
        status=kwargs.get("status", TicketStatus.OPEN),
    )
    db.add(ticket)
    await db.flush()
    return ticket


async def _make_chat_session(db: AsyncSession, user: User, status: str = "waiting") -> LiveChatSession:
    session = LiveChatSession(user_id=user.id, status=status)
    db.add(session)
    await db.flush()
    return session


@pytest_asyncio.fixture
async def content_manager(db: AsyncSession) -> User:
    user = User(
        email=f"cm-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="Content",
        last_name="Manager",
        role=UserRole.CONTENT_MANAGER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya")
    db.add(profile)
    await db.flush()
    return user


# ===========================================================================
# TICKET LISTING WITH FILTERS  (lines 196-227)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_tickets_filter_by_status(client: AsyncClient, db: AsyncSession, test_user: User):
    """List tickets filtered by status returns only matching tickets."""
    await _make_ticket(db, test_user, subject="Open ticket", status=TicketStatus.OPEN)
    await _make_ticket(db, test_user, subject="Resolved ticket", status=TicketStatus.RESOLVED)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/tickets?status=open", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    for item in data["items"]:
        assert item["status"] == "open"


@pytest.mark.asyncio
async def test_list_tickets_filter_by_priority(client: AsyncClient, db: AsyncSession, test_user: User):
    """List tickets filtered by priority works correctly."""
    await _make_ticket(db, test_user, subject="High prio", priority=TicketPriority.HIGH)
    await _make_ticket(db, test_user, subject="Low prio", priority=TicketPriority.LOW)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/tickets?priority=high", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    for item in data["items"]:
        assert item["priority"] == "high"


@pytest.mark.asyncio
async def test_list_tickets_filter_by_category(client: AsyncClient, db: AsyncSession, test_user: User):
    """List tickets filtered by category works correctly."""
    await _make_ticket(db, test_user, subject="Payment issue", category=TicketCategory.PAYMENT)
    await _make_ticket(db, test_user, subject="General question", category=TicketCategory.GENERAL)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/tickets?category=payment", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["category"] == "payment"


@pytest.mark.asyncio
async def test_list_tickets_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pagination parameters (skip/limit) work for ticket listing."""
    for i in range(5):
        await _make_ticket(db, test_user, subject=f"Paginated ticket {i}")

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/tickets?skip=0&limit=2", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2
    assert data["skip"] == 0


@pytest.mark.asyncio
async def test_list_tickets_staff_sees_all(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can list tickets from all users."""
    await _make_ticket(db, test_user, subject="User's ticket")

    headers = auth_headers(staff_user)
    resp = await client.get("/api/v1/support/tickets", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_list_tickets_user_sees_only_own(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Regular user only sees their own tickets."""
    await _make_ticket(db, test_user, subject="User1 ticket")
    await _make_ticket(db, test_user2, subject="User2 ticket")

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/tickets", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["user_id"] == str(test_user.id)


# ===========================================================================
# TICKET GET / PERMISSION ISOLATION  (lines 239-254)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_ticket_staff_access_other_user_ticket(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can access any user's ticket."""
    ticket = await _make_ticket(db, test_user, subject="Staff accessible ticket")

    headers = auth_headers(staff_user)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == str(ticket.id)


@pytest.mark.asyncio
async def test_get_ticket_user_forbidden_on_other_ticket(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Regular user gets 403 when accessing another user's ticket."""
    ticket = await _make_ticket(db, test_user, subject="Private ticket")

    headers = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_ticket_own_ticket_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Owner can always access their own ticket."""
    ticket = await _make_ticket(db, test_user, subject="My own ticket")

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["subject"] == "My own ticket"


@pytest.mark.asyncio
async def test_get_ticket_not_found_returns_404(client: AsyncClient, test_user: User):
    """Non-existent ticket returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/tickets/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


# ===========================================================================
# TICKET UPDATE  (lines 267-289)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_ticket_not_found(client: AsyncClient, staff_user: User):
    """Updating a non-existent ticket returns 404."""
    headers = auth_headers(staff_user)
    resp = await client.put(
        f"/api/v1/support/tickets/{uuid.uuid4()}",
        json={"status": "resolved"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_ticket_staff_changes_priority(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can change ticket priority."""
    ticket = await _make_ticket(db, test_user, priority=TicketPriority.MEDIUM)

    headers = auth_headers(staff_user)
    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"priority": "urgent"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["priority"] == "urgent"


@pytest.mark.asyncio
async def test_update_ticket_staff_assigns_ticket(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can assign a ticket to themselves."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(staff_user)
    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"assigned_to": str(staff_user.id)},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["assigned_to"] == str(staff_user.id)


@pytest.mark.asyncio
async def test_update_ticket_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update their own ticket (staff only)."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"status": "resolved"},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_update_ticket_status_to_closed(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can close a ticket."""
    ticket = await _make_ticket(db, test_user, status=TicketStatus.RESOLVED)

    headers = auth_headers(staff_user)
    resp = await client.put(
        f"/api/v1/support/tickets/{ticket.id}",
        json={"status": "closed"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["status"] == "closed"


# ===========================================================================
# TICKET MESSAGES ADD  (lines 302-328)
# ===========================================================================

@pytest.mark.asyncio
async def test_add_message_to_nonexistent_ticket(client: AsyncClient, test_user: User):
    """Adding a message to a non-existent ticket returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/support/tickets/{uuid.uuid4()}/messages",
        json={"content": "Hello?"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_add_message_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot add a message to User1's ticket."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(test_user2)
    resp = await client.post(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        json={"content": "I want in!"},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_add_internal_note_by_staff(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can add internal notes to tickets."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(staff_user)
    resp = await client.post(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        json={"content": "Internal note for the team.", "is_internal_note": True},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["is_internal_note"] is True
    assert data["content"] == "Internal note for the team."


@pytest.mark.asyncio
async def test_add_message_with_attachment(client: AsyncClient, db: AsyncSession, test_user: User):
    """Adding a message with an attachment URL works."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/support/tickets/{ticket.id}/messages",
        json={
            "content": "See attached screenshot.",
            "attachment_url": "https://cdn.example.com/screenshot.png",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["attachment_url"] == "https://cdn.example.com/screenshot.png"


# ===========================================================================
# TICKET MESSAGES LIST  (lines 340-363)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_messages_for_ticket_owner(client: AsyncClient, db: AsyncSession, test_user: User):
    """Ticket owner can list messages for their ticket."""
    ticket = await _make_ticket(db, test_user)
    msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=test_user.id,
        content="First message",
        is_internal_note=False,
    )
    db.add(msg)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}/messages", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert data[0]["content"] == "First message"


@pytest.mark.asyncio
async def test_list_messages_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot list messages from User1's ticket."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}/messages", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_messages_ticket_not_found(client: AsyncClient, test_user: User):
    """Listing messages for a non-existent ticket returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/tickets/{uuid.uuid4()}/messages", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_list_messages_staff_can_access(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can list messages for any user's ticket."""
    ticket = await _make_ticket(db, test_user)
    msg = TicketMessage(
        ticket_id=ticket.id,
        sender_id=test_user.id,
        content="Staff visible message",
        is_internal_note=False,
    )
    db.add(msg)
    await db.flush()

    headers = auth_headers(staff_user)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}/messages", headers=headers)
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_list_messages_empty_for_new_ticket(client: AsyncClient, db: AsyncSession, test_user: User):
    """New ticket has no messages; list returns empty array."""
    ticket = await _make_ticket(db, test_user)

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/tickets/{ticket.id}/messages", headers=headers)
    assert resp.status_code == 200
    assert resp.json() == []


# ===========================================================================
# FAQ GET / VIEW COUNT  (lines 410-429)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_faq_increments_view_count(client: AsyncClient, db: AsyncSession):
    """Getting an FAQ increments its view_count."""
    faq = FAQ(
        question="What is TravelSaver?",
        answer="A smart travel savings platform.",
        category="general",
        is_published=True,
        view_count=0,
    )
    db.add(faq)
    await db.flush()

    resp1 = await client.get(f"/api/v1/support/faqs/{faq.id}")
    assert resp1.status_code == 200
    assert resp1.json()["view_count"] == 1

    resp2 = await client.get(f"/api/v1/support/faqs/{faq.id}")
    assert resp2.json()["view_count"] == 2


@pytest.mark.asyncio
async def test_get_faq_not_found(client: AsyncClient):
    """Getting a non-existent FAQ returns 404."""
    resp = await client.get(f"/api/v1/support/faqs/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_faq_returns_all_fields(client: AsyncClient, db: AsyncSession):
    """FAQ response contains expected fields."""
    faq = FAQ(
        question="How to book a safari?",
        answer="Use the Destinations tab.",
        category="booking",
        is_published=True,
        sort_order=5,
        helpful_count=10,
    )
    db.add(faq)
    await db.flush()

    resp = await client.get(f"/api/v1/support/faqs/{faq.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["question"] == "How to book a safari?"
    assert data["category"] == "booking"
    assert data["sort_order"] == 5


# ===========================================================================
# FAQ LIST WITH SEARCH/FILTER  (lines 367-407)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_faqs_filter_by_category(client: AsyncClient, db: AsyncSession):
    """FAQ list can be filtered by category."""
    db.add(FAQ(question="Payment FAQ", answer="Use M-Pesa.", category="payment", is_published=True))
    db.add(FAQ(question="Account FAQ", answer="Reset password.", category="account", is_published=True))
    await db.flush()

    resp = await client.get("/api/v1/support/faqs?category=payment")
    assert resp.status_code == 200
    data = resp.json()
    assert all("payment" in item["category"].lower() for item in data["items"])


@pytest.mark.asyncio
async def test_list_faqs_search(client: AsyncClient, db: AsyncSession):
    """FAQ list supports full-text search."""
    db.add(FAQ(question="How to cancel a booking?", answer="Go to My Bookings and click Cancel.", category="booking", is_published=True))
    db.add(FAQ(question="How to top up wallet?", answer="Use M-Pesa paybill.", category="payment", is_published=True))
    await db.flush()

    resp = await client.get("/api/v1/support/faqs?search=cancel")
    assert resp.status_code == 200
    data = resp.json()
    assert any("cancel" in item["question"].lower() for item in data["items"])


@pytest.mark.asyncio
async def test_list_faqs_only_published(client: AsyncClient, db: AsyncSession):
    """FAQ list only returns published FAQs."""
    db.add(FAQ(question="Draft FAQ", answer="Not published.", category="general", is_published=False))
    db.add(FAQ(question="Published FAQ", answer="This is live.", category="general", is_published=True))
    await db.flush()

    resp = await client.get("/api/v1/support/faqs")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_published"] is True


# ===========================================================================
# FAQ CREATE (staff only)  (lines 432-451)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_faq_as_support_agent(client: AsyncClient, staff_user: User):
    """Support agent can create an FAQ."""
    headers = auth_headers(staff_user)
    resp = await client.post(
        "/api/v1/support/faqs",
        params={"question": "How do I withdraw?", "answer": "Go to Wallet > Withdraw."},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["question"] == "How do I withdraw?"
    assert data["is_published"] is False  # defaults to unpublished


@pytest.mark.asyncio
async def test_create_faq_as_admin(client: AsyncClient, admin_user: User):
    """Admin can create an FAQ."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/support/faqs",
        params={
            "question": "What currencies are supported?",
            "answer": "KES and USD.",
            "category": "payment",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["category"] == "payment"


@pytest.mark.asyncio
async def test_create_faq_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot create an FAQ (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/support/faqs",
        params={"question": "My question?", "answer": "My answer."},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_faq_unauthenticated(client: AsyncClient):
    """Unauthenticated request to create FAQ returns 401."""
    resp = await client.post(
        "/api/v1/support/faqs",
        params={"question": "Anonymous?", "answer": "Should fail."},
    )
    assert resp.status_code == 401


# ===========================================================================
# MY CHAT SESSIONS  (lines 454-479)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_my_chat_sessions_empty(client: AsyncClient, test_user: User):
    """User with no chat sessions gets empty list."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/chat/my-sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert isinstance(data["items"], list)


@pytest.mark.asyncio
async def test_list_my_chat_sessions_returns_own_sessions(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User only sees their own sessions in my-sessions list."""
    s1 = await _make_chat_session(db, test_user, status="active")
    s2 = await _make_chat_session(db, test_user2, status="active")

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/chat/my-sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    session_ids = [item["id"] for item in data["items"]]
    assert str(s1.id) in session_ids
    assert str(s2.id) not in session_ids


@pytest.mark.asyncio
async def test_list_my_chat_sessions_includes_message_count(client: AsyncClient, db: AsyncSession, test_user: User):
    """My sessions list includes message_count for each session."""
    session = await _make_chat_session(db, test_user, status="active")
    msg = ChatMessage(
        session_id=session.id,
        sender_id=test_user.id,
        content="Hello agent",
        message_type="text",
    )
    db.add(msg)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/chat/my-sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    session_item = next((i for i in data["items"] if i["id"] == str(session.id)), None)
    assert session_item is not None
    assert session_item["message_count"] == 1


@pytest.mark.asyncio
async def test_list_my_chat_sessions_requires_auth(client: AsyncClient):
    """Unauthenticated request to my-sessions returns 401."""
    resp = await client.get("/api/v1/support/chat/my-sessions")
    assert resp.status_code == 401


# ===========================================================================
# CHAT SESSIONS LIST (staff only)  (lines 483-522)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_chat_sessions_staff_only(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can list all chat sessions."""
    await _make_chat_session(db, test_user)

    headers = auth_headers(staff_user)
    resp = await client.get("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_chat_sessions_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot list all chat sessions."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_chat_sessions_filter_by_status(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can filter chat sessions by status."""
    await _make_chat_session(db, test_user, status="waiting")
    await _make_chat_session(db, test_user, status="closed")

    headers = auth_headers(staff_user)
    resp = await client.get("/api/v1/support/chat/sessions?status=waiting", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["status"] == "waiting"


# ===========================================================================
# CHAT SESSION CREATE / IDEMPOTENCY  (lines 525-560)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_chat_session_new(client: AsyncClient, test_user: User):
    """Creating a chat session for a user with no active sessions creates one."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["status"] in ("waiting", "active")
    assert data["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_create_chat_session_idempotent(client: AsyncClient, test_user: User):
    """Creating a chat session when one is already active returns the existing session."""
    headers = auth_headers(test_user)
    resp1 = await client.post("/api/v1/support/chat/sessions", headers=headers)
    assert resp1.status_code == 201
    id1 = resp1.json()["id"]

    # Second call should return the same session
    resp2 = await client.post("/api/v1/support/chat/sessions", headers=headers)
    # Returns 200 or 201 depending on whether existing was found
    assert resp2.status_code in (200, 201)
    id2 = resp2.json()["id"]
    assert id1 == id2


@pytest.mark.asyncio
async def test_create_chat_session_requires_auth(client: AsyncClient):
    """Unauthenticated request to create chat session returns 401."""
    resp = await client.post("/api/v1/support/chat/sessions")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_chat_session_response_has_created_at(client: AsyncClient, test_user: User):
    """Chat session creation response includes created_at alias for started_at."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/support/chat/sessions", headers=headers)
    assert resp.status_code in (200, 201)
    data = resp.json()
    assert "created_at" in data


# ===========================================================================
# CHAT SESSION GET  (lines 563-587)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_chat_session_owner_access(client: AsyncClient, db: AsyncSession, test_user: User):
    """Session owner can get their chat session."""
    session = await _make_chat_session(db, test_user)

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == str(session.id)


@pytest.mark.asyncio
async def test_get_chat_session_not_found(client: AsyncClient, test_user: User):
    """Getting a non-existent chat session returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_chat_session_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot access User1's chat session."""
    session = await _make_chat_session(db, test_user)

    headers = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_chat_session_staff_can_access_any(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can access any user's chat session."""
    session = await _make_chat_session(db, test_user)

    headers = auth_headers(staff_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}", headers=headers)
    assert resp.status_code == 200


# ===========================================================================
# CHAT SEND MESSAGE  (lines 590-627)
# ===========================================================================

@pytest.mark.asyncio
async def test_send_chat_message_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """User can send a message in their own chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "Hello, I need help!"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Hello, I need help!"
    assert data["sender_id"] == str(test_user.id)
    assert "sender_name" in data


@pytest.mark.asyncio
async def test_send_chat_message_session_not_found(client: AsyncClient, test_user: User):
    """Sending to a non-existent chat session returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{uuid.uuid4()}/messages",
        json={"content": "Anyone there?"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_send_chat_message_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot send messages in User1's chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user2)
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "Sneaky message"},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_send_chat_message_staff_can_reply(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can send messages in any user's chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(staff_user)
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "Hello, how can I help?"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Hello, how can I help?"


@pytest.mark.asyncio
async def test_send_chat_message_custom_type(client: AsyncClient, db: AsyncSession, test_user: User):
    """Chat messages support custom message_type."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/support/chat/sessions/{session.id}/messages",
        json={"content": "File attached", "message_type": "file"},
        headers=headers,
    )
    assert resp.status_code == 201
    assert resp.json()["message_type"] == "file"


# ===========================================================================
# CHAT GET MESSAGES  (lines 630-677)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_chat_messages_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Owner can retrieve chat messages with sender_name enrichment."""
    session = await _make_chat_session(db, test_user, status="active")
    msg = ChatMessage(
        session_id=session.id,
        sender_id=test_user.id,
        content="Can you help?",
        message_type="text",
    )
    db.add(msg)
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}/messages", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1
    assert "sender_name" in data[0]
    assert data[0]["content"] == "Can you help?"


@pytest.mark.asyncio
async def test_get_chat_messages_session_not_found(client: AsyncClient, test_user: User):
    """Getting messages from non-existent session returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{uuid.uuid4()}/messages", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_chat_messages_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot get messages from User1's chat session."""
    session = await _make_chat_session(db, test_user)

    headers = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}/messages", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_get_chat_messages_empty_session(client: AsyncClient, db: AsyncSession, test_user: User):
    """Getting messages from a session with no messages returns empty list."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/support/chat/sessions/{session.id}/messages", headers=headers)
    assert resp.status_code == 200
    assert resp.json() == []


# ===========================================================================
# ACCEPT CHAT SESSION  (lines 680-704)
# ===========================================================================

@pytest.mark.asyncio
async def test_accept_chat_session_success(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can accept a waiting chat session."""
    session = await _make_chat_session(db, test_user, status="waiting")

    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/accept", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "active"
    assert data["agent_id"] == str(staff_user.id)


@pytest.mark.asyncio
async def test_accept_chat_session_not_found(client: AsyncClient, staff_user: User):
    """Accepting a non-existent chat session returns 404."""
    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{uuid.uuid4()}/accept", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_accept_chat_session_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot accept a chat session."""
    session = await _make_chat_session(db, test_user, status="waiting")

    headers = auth_headers(test_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/accept", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_accept_chat_session_response_has_created_at(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Accept response includes created_at alias."""
    session = await _make_chat_session(db, test_user, status="waiting")

    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/accept", headers=headers)
    assert resp.status_code == 200
    assert "created_at" in resp.json()


# ===========================================================================
# RELEASE CHAT SESSION  (lines 707-741)
# ===========================================================================

@pytest.mark.asyncio
async def test_release_chat_session_success(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can release (return to waiting queue) an active chat session."""
    session = await _make_chat_session(db, test_user, status="active")
    session.agent_id = staff_user.id
    await db.flush()

    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/release", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "waiting"
    assert data["agent_id"] is None


@pytest.mark.asyncio
async def test_release_chat_session_not_found(client: AsyncClient, staff_user: User):
    """Releasing a non-existent chat session returns 404."""
    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{uuid.uuid4()}/release", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_release_chat_session_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot release a chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/release", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_release_chat_session_adds_system_message(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Releasing a session adds a system message to the chat."""
    session = await _make_chat_session(db, test_user, status="active")
    session.agent_id = staff_user.id
    await db.flush()

    headers = auth_headers(staff_user)
    await client.put(f"/api/v1/support/chat/sessions/{session.id}/release", headers=headers)

    # Verify system message was created
    msg_stmt = select(ChatMessage).where(
        ChatMessage.session_id == session.id,
        ChatMessage.message_type == "system",
    )
    result = await db.execute(msg_stmt)
    system_msgs = result.scalars().all()
    assert len(system_msgs) >= 1
    assert "left the chat" in system_msgs[0].content


# ===========================================================================
# CLOSE CHAT SESSION  (lines 744-776)
# ===========================================================================

@pytest.mark.asyncio
async def test_close_chat_session_by_owner(client: AsyncClient, db: AsyncSession, test_user: User):
    """Session owner can close their own chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/close", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "Chat session closed successfully"


@pytest.mark.asyncio
async def test_close_chat_session_not_found(client: AsyncClient, test_user: User):
    """Closing a non-existent chat session returns 404."""
    headers = auth_headers(test_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{uuid.uuid4()}/close", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_close_chat_session_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """User2 cannot close User1's chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user2)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/close", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_close_chat_session_with_satisfaction_rating(client: AsyncClient, db: AsyncSession, test_user: User):
    """Session owner can close a session with a satisfaction rating."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/support/chat/sessions/{session.id}/close?satisfaction_rating=5",
        headers=headers,
    )
    assert resp.status_code == 200

    # Verify in DB
    result = await db.execute(select(LiveChatSession).where(LiveChatSession.id == session.id))
    updated = result.scalars().first()
    assert updated.satisfaction_rating == 5
    assert updated.status == "closed"
    assert updated.ended_at is not None


@pytest.mark.asyncio
async def test_close_chat_session_staff_can_close_any(client: AsyncClient, db: AsyncSession, test_user: User, staff_user: User):
    """Staff can close any user's chat session."""
    session = await _make_chat_session(db, test_user, status="active")

    headers = auth_headers(staff_user)
    resp = await client.put(f"/api/v1/support/chat/sessions/{session.id}/close", headers=headers)
    assert resp.status_code == 200
