"""Tests for support endpoints: tickets CRUD, user isolation, FAQ list."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.support import FAQ
from app.models.user import User
from tests.conftest import auth_headers


def _ticket_payload(**overrides) -> dict:
    base = {
        "subject": "Cannot load dashboard",
        "description": "After logging in, the dashboard shows a blank page.",
        "priority": "high",
        "category": "technical",
    }
    base.update(overrides)
    return base


@pytest.mark.asyncio
async def test_create_ticket(client: AsyncClient, test_user: User):
    """Create a support ticket returns 201."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/support/tickets",
        json=_ticket_payload(),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["subject"] == "Cannot load dashboard"
    assert data["status"] == "open"
    assert data["priority"] == "high"
    assert "ticket_number" in data


@pytest.mark.asyncio
async def test_create_ticket_unauthorized(client: AsyncClient):
    """Creating a ticket without auth returns 401."""
    resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload()
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_tickets(client: AsyncClient, test_user: User):
    """List tickets returns paginated results for the requesting user."""
    headers = auth_headers(test_user)
    # Create two tickets
    await client.post(
        "/api/v1/support/tickets",
        json=_ticket_payload(subject="Ticket A"),
        headers=headers,
    )
    await client.post(
        "/api/v1/support/tickets",
        json=_ticket_payload(subject="Ticket B"),
        headers=headers,
    )

    resp = await client.get("/api/v1/support/tickets", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2


@pytest.mark.asyncio
async def test_get_ticket(client: AsyncClient, test_user: User):
    """GET /{ticket_id} returns the correct ticket."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=headers
    )
    ticket_id = create_resp.json()["id"]

    resp = await client.get(
        f"/api/v1/support/tickets/{ticket_id}", headers=headers
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == ticket_id


@pytest.mark.asyncio
async def test_get_ticket_not_found(client: AsyncClient, test_user: User):
    """GET non-existent ticket returns 404."""
    headers = auth_headers(test_user)
    resp = await client.get(
        f"/api/v1/support/tickets/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_user_cannot_see_other_user_ticket(
    client: AsyncClient, test_user: User, test_user2: User
):
    """User2 cannot access User1's ticket (returns 403)."""
    h1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=h1
    )
    ticket_id = create_resp.json()["id"]

    h2 = auth_headers(test_user2)
    resp = await client.get(
        f"/api/v1/support/tickets/{ticket_id}", headers=h2
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_staff_can_see_all_tickets(
    client: AsyncClient, test_user: User, staff_user: User
):
    """Staff user can list all tickets."""
    # Create a ticket as regular user
    h_user = auth_headers(test_user)
    await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=h_user
    )

    h_staff = auth_headers(staff_user)
    resp = await client.get("/api/v1/support/tickets", headers=h_staff)
    assert resp.status_code == 200
    assert resp.json()["total"] >= 1


@pytest.mark.asyncio
async def test_add_message_to_ticket(client: AsyncClient, test_user: User):
    """Add a message to an existing ticket."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=headers
    )
    ticket_id = create_resp.json()["id"]

    msg_resp = await client.post(
        f"/api/v1/support/tickets/{ticket_id}/messages",
        json={"content": "Here is a screenshot of the error."},
        headers=headers,
    )
    assert msg_resp.status_code == 201
    assert msg_resp.json()["content"] == "Here is a screenshot of the error."


@pytest.mark.asyncio
async def test_list_faqs_public(client: AsyncClient, db: AsyncSession):
    """FAQ listing is publicly accessible and returns published FAQs."""
    faq = FAQ(
        question="How do I reset my password?",
        answer="Go to Settings > Security > Reset Password.",
        category="account",
        is_published=True,
        sort_order=1,
    )
    db.add(faq)
    await db.flush()

    resp = await client.get("/api/v1/support/faqs")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    assert any(
        "password" in item["question"].lower() for item in data["items"]
    )


@pytest.mark.asyncio
async def test_staff_update_ticket(
    client: AsyncClient, test_user: User, staff_user: User
):
    """Staff can update ticket status."""
    h_user = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=h_user
    )
    ticket_id = create_resp.json()["id"]

    h_staff = auth_headers(staff_user)
    update_resp = await client.put(
        f"/api/v1/support/tickets/{ticket_id}",
        json={"status": "in_progress"},
        headers=h_staff,
    )
    assert update_resp.status_code == 200
    assert update_resp.json()["status"] == "in_progress"


@pytest.mark.asyncio
async def test_regular_user_cannot_update_ticket(
    client: AsyncClient, test_user: User
):
    """Regular user cannot update ticket fields (staff only)."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/support/tickets", json=_ticket_payload(), headers=headers
    )
    ticket_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/support/tickets/{ticket_id}",
        json={"status": "resolved"},
        headers=headers,
    )
    assert resp.status_code == 403
