"""Tests for CommunicationService — direct service-layer tests."""
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.services.communication_service import (
    CommunicationService,
    SendMessageRequest,
    Channel,
    MessagePriority,
    MessageTemplate,
)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_send_message_via_template(db: AsyncSession, test_user: User):
    """send dispatches a templated message and returns channel results."""
    svc = CommunicationService(db)
    req = SendMessageRequest(
        user_id=str(test_user.id),
        template=MessageTemplate.WELCOME,
        channels=[Channel.EMAIL, Channel.IN_APP],
        priority=MessagePriority.MEDIUM,
        data={"name": "Test User"},
    )
    results = await svc.send(req)
    assert "email" in results
    assert results["email"]["sent"] is True
    assert "in_app" in results
    assert results["in_app"]["sent"] is True
    assert "notification_id" in results["in_app"]


@pytest.mark.asyncio
async def test_create_chat_session(db: AsyncSession, test_user: User):
    """get_or_create_chat_session creates a new waiting session."""
    svc = CommunicationService(db)
    session = await svc.get_or_create_chat_session(test_user.id)
    assert session.id is not None
    assert session.user_id == test_user.id
    assert session.status == "waiting"


@pytest.mark.asyncio
async def test_accept_chat_session(db: AsyncSession, test_user: User, staff_user: User):
    """accept_chat_session assigns agent and activates session."""
    svc = CommunicationService(db)
    session = await svc.get_or_create_chat_session(test_user.id)
    updated = await svc.accept_chat_session(session.id, staff_user.id)
    assert updated.status == "active"
    assert updated.agent_id == staff_user.id


@pytest.mark.asyncio
async def test_send_chat_message(db: AsyncSession, test_user: User):
    """send_chat_message creates a message in the session."""
    svc = CommunicationService(db)
    session = await svc.get_or_create_chat_session(test_user.id)
    msg = await svc.send_chat_message(session.id, test_user.id, "Hello support!")
    assert msg.id is not None
    assert msg.content == "Hello support!"
    assert msg.session_id == session.id
    assert msg.sender_id == test_user.id


@pytest.mark.asyncio
async def test_close_chat_session(db: AsyncSession, test_user: User):
    """close_chat_session marks session as closed with optional rating."""
    svc = CommunicationService(db)
    session = await svc.get_or_create_chat_session(test_user.id)
    await svc.close_chat_session(session.id, satisfaction_rating=5)
    # Re-fetch to verify
    from sqlalchemy import select
    from app.models.support import LiveChatSession
    refreshed = (await db.execute(
        select(LiveChatSession).where(LiveChatSession.id == session.id)
    )).scalars().first()
    assert refreshed.status == "closed"
    assert refreshed.satisfaction_rating == 5
    assert refreshed.ended_at is not None


@pytest.mark.asyncio
async def test_get_communication_stats(db: AsyncSession, test_user: User):
    """get_admin_stats returns stats grouped by template."""
    svc = CommunicationService(db)
    # Send a message so there's at least one log entry
    await svc.send(SendMessageRequest(
        user_id=str(test_user.id),
        template=MessageTemplate.WELCOME,
        channels=[Channel.IN_APP],
        data={"name": "Stats User"},
    ))
    stats = await svc.get_admin_stats()
    assert "by_template" in stats
    assert isinstance(stats["by_template"], list)
