"""Chat and messaging service.

Manages live chat sessions, support ticket messaging, communication
preferences, and the unified multi-channel communication dispatcher
(email templates, SMS, push, in-app, WhatsApp).
"""

import json
import logging
import uuid
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Enums
# ---------------------------------------------------------------------------

class Channel(str, Enum):
    EMAIL = "email"
    SMS = "sms"
    PUSH_NOTIFICATION = "push"
    IN_APP = "in_app"
    WHATSAPP = "whatsapp"


class MessagePriority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class MessageTemplate(str, Enum):
    WELCOME = "welcome"
    EMAIL_VERIFICATION = "email_verification"
    PASSWORD_RESET = "password_reset"
    BOOKING_CONFIRMED = "booking_confirmed"
    BOOKING_CANCELLED = "booking_cancelled"
    BOOKING_REMINDER = "booking_reminder"
    PAYMENT_RECEIVED = "payment_received"
    PAYMENT_FAILED = "payment_failed"
    REFUND_PROCESSED = "refund_processed"
    WALLET_TOP_UP = "wallet_top_up"
    WALLET_LOW_BALANCE = "wallet_low_balance"
    SAVINGS_DEPOSIT = "savings_deposit"
    SAVINGS_MILESTONE = "savings_milestone"
    SAVINGS_GOAL_COMPLETE = "savings_goal_complete"
    GUIDE_BOOKED = "guide_booked"
    TICKET_CREATED = "ticket_created"
    TICKET_REPLY = "ticket_reply"
    TICKET_RESOLVED = "ticket_resolved"
    TIER_UPGRADE = "tier_upgrade"
    REWARD_REDEEMED = "reward_redeemed"
    NEW_DESTINATION = "new_destination"
    PRICE_DROP = "price_drop"
    TRAVEL_TIPS = "travel_tips"
    SAVINGS_STREAK = "savings_streak"
    TRAVEL_BUDDY_MATCH = "travel_buddy_match"


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class SendMessageRequest(BaseModel):
    user_id: str
    template: MessageTemplate
    channels: list[Channel]
    priority: MessagePriority = MessagePriority.MEDIUM
    data: dict[str, Any] = {}
    scheduled_at: Optional[str] = None


class ChatMessageCreate(BaseModel):
    content: str
    message_type: str = "text"


class PreferencesUpdate(BaseModel):
    email_enabled: Optional[bool] = None
    sms_enabled: Optional[bool] = None
    push_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    marketing_enabled: Optional[bool] = None
    booking_alerts: Optional[bool] = None
    payment_alerts: Optional[bool] = None
    savings_alerts: Optional[bool] = None
    community_alerts: Optional[bool] = None
    quiet_hours_start: Optional[str] = None
    quiet_hours_end: Optional[str] = None


# ---------------------------------------------------------------------------
# Template config
# ---------------------------------------------------------------------------

TEMPLATE_CHANNELS: dict[MessageTemplate, list[Channel]] = {
    MessageTemplate.BOOKING_CONFIRMED: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.PAYMENT_RECEIVED: [Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.PAYMENT_FAILED: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.REFUND_PROCESSED: [Channel.EMAIL, Channel.SMS, Channel.IN_APP],
    MessageTemplate.WALLET_TOP_UP: [Channel.SMS, Channel.IN_APP],
    MessageTemplate.SAVINGS_MILESTONE: [Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.SAVINGS_GOAL_COMPLETE: [Channel.EMAIL, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.TICKET_REPLY: [Channel.EMAIL, Channel.IN_APP],
    MessageTemplate.BOOKING_REMINDER: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION],
    MessageTemplate.PASSWORD_RESET: [Channel.EMAIL],
    MessageTemplate.WELCOME: [Channel.EMAIL, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.GUIDE_BOOKED: [Channel.EMAIL, Channel.SMS, Channel.IN_APP],
    MessageTemplate.TICKET_RESOLVED: [Channel.EMAIL, Channel.IN_APP],
    MessageTemplate.TIER_UPGRADE: [Channel.EMAIL, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
    MessageTemplate.REWARD_REDEEMED: [Channel.EMAIL, Channel.IN_APP],
    MessageTemplate.BOOKING_CANCELLED: [Channel.EMAIL, Channel.SMS, Channel.IN_APP],
}

TEMPLATES: dict[MessageTemplate, dict[str, dict[str, str]]] = {
    MessageTemplate.BOOKING_CONFIRMED: {
        "email": {"subject": "Booking Confirmed! Ref: {booking_ref}", "body": "Hi {name},\n\nYour booking to {destination} has been confirmed!\n\nRef: {booking_ref}\nDates: {start_date} - {end_date}\nAmount: KES {amount:,.0f}\n\nHappy travels!\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Booking {booking_ref} to {destination} confirmed! KES {amount:,.0f}."},
        "push": {"title": "Booking Confirmed!", "body": "Your trip to {destination} is booked! Ref: {booking_ref}"},
        "in_app": {"title": "Booking Confirmed", "body": "Your booking to {destination} (Ref: {booking_ref}) is confirmed for {start_date}."},
    },
    MessageTemplate.PAYMENT_RECEIVED: {
        "email": {"subject": "Payment Received - KES {amount:,.0f}", "body": "Hi {name},\n\nWe received your payment of KES {amount:,.0f} via {payment_method}.\nRef: {reference}\nNew Balance: KES {balance:,.0f}\n\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: KES {amount:,.0f} received via {payment_method}. Ref: {reference}. Balance: KES {balance:,.0f}"},
        "push": {"title": "Payment Received", "body": "KES {amount:,.0f} added to your wallet via {payment_method}"},
        "in_app": {"title": "Payment Received", "body": "KES {amount:,.0f} received via {payment_method}. Balance: KES {balance:,.0f}"},
    },
    MessageTemplate.WELCOME: {
        "email": {"subject": "Welcome to TravelSaver!", "body": "Hi {name},\n\nWelcome to TravelSaver! Start saving for your dream African adventure.\n\nSave Smart. Travel Far.\nTravelSaver Team"},
        "push": {"title": "Welcome to TravelSaver!", "body": "Start saving for your dream trip across Africa!"},
        "in_app": {"title": "Welcome!", "body": "Welcome to TravelSaver, {name}! Start exploring amazing African destinations."},
    },
    MessageTemplate.SAVINGS_GOAL_COMPLETE: {
        "email": {"subject": "Savings Goal Complete! - {goal_name}", "body": "Hi {name},\n\nYou've reached your savings goal: {goal_name}!\nTotal saved: KES {saved:,.0f}\n\nTime to book your trip!\nTravelSaver Team"},
        "push": {"title": "Goal Complete!", "body": "{goal_name} savings goal reached! KES {saved:,.0f} saved."},
        "in_app": {"title": "Goal Complete!", "body": "You've completed your {goal_name} savings goal! KES {saved:,.0f} saved."},
    },
    MessageTemplate.BOOKING_CANCELLED: {
        "email": {"subject": "Booking Cancelled - Ref: {booking_ref}", "body": "Hi {name},\n\nYour booking {booking_ref} to {destination} has been cancelled.\nRefund: KES {refund_amount:,.0f}\n\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Booking {booking_ref} cancelled. Refund: KES {refund_amount:,.0f}."},
        "in_app": {"title": "Booking Cancelled", "body": "Booking {booking_ref} cancelled. Refund of KES {refund_amount:,.0f} processed."},
    },
    MessageTemplate.PASSWORD_RESET: {
        "email": {"subject": "Password Reset Request", "body": "Hi {name},\n\nA password reset was requested for your account. If this wasn't you, please ignore this email.\n\nTravelSaver Team"},
    },
    MessageTemplate.TICKET_REPLY: {
        "email": {"subject": "Support Ticket Update - #{ticket_id}", "body": "Hi {name},\n\nYour support ticket #{ticket_id} has a new reply.\n\nTravelSaver Support"},
        "in_app": {"title": "Ticket Update", "body": "New reply on your support ticket #{ticket_id}."},
    },
}


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class CommunicationService:
    """Unified communication service: template rendering, multi-channel dispatch,
    live chat management, and notification preference handling.

    Demo mode logs messages instead of sending through external providers.
    """

    def __init__(self, db: AsyncSession):
        self.db = db
        self.demo_mode = True

    # ------------------------------------------------------------------
    # Template-based sending
    # ------------------------------------------------------------------

    async def send(self, request: SendMessageRequest) -> dict[str, Any]:
        """Dispatch a templated message across requested channels."""
        results: dict[str, Any] = {}

        for channel in request.channels:
            rendered = self._render_template(request.template, request.data, channel.value)

            if channel == Channel.IN_APP:
                results["in_app"] = await self._send_in_app(request, rendered)
            else:
                msg_id = f"{channel.value}-{uuid.uuid4().hex[:8]}"
                results[channel.value] = {"sent": True, "message_id": msg_id}
                logger.info("[%s] to user %s: %s", channel.value.upper(), request.user_id, rendered)

        await self._log_message(request, results)
        return results

    async def send_transactional(
        self, user_id: str, template: MessageTemplate, data: dict[str, Any],
    ) -> dict[str, Any]:
        """Send a transactional notification using default channels for the template."""
        channels = TEMPLATE_CHANNELS.get(template, [Channel.IN_APP])
        return await self.send(SendMessageRequest(
            user_id=user_id,
            template=template,
            channels=channels,
            priority=MessagePriority.HIGH,
            data=data,
        ))

    # ------------------------------------------------------------------
    # Live Chat
    # ------------------------------------------------------------------

    async def get_or_create_chat_session(self, user_id: uuid.UUID) -> Any:
        """Get an existing active/waiting chat session, or create a new one."""
        from app.models.support import LiveChatSession

        stmt = (
            select(LiveChatSession)
            .where(
                LiveChatSession.user_id == user_id,
                LiveChatSession.status.in_(["active", "waiting"]),
            )
            .order_by(desc(LiveChatSession.started_at))
            .limit(1)
        )
        existing = (await self.db.execute(stmt)).scalars().first()
        if existing:
            return existing

        session = LiveChatSession(user_id=user_id, status="waiting")
        self.db.add(session)
        await self.db.flush()
        logger.info("Chat session created for user %s", user_id)
        return session

    async def send_chat_message(
        self,
        session_id: uuid.UUID,
        sender_id: uuid.UUID,
        content: str,
        message_type: str = "text",
    ) -> Any:
        """Add a message to a live chat session."""
        from app.models.support import LiveChatSession, ChatMessage

        session = (await self.db.execute(
            select(LiveChatSession).where(LiveChatSession.id == session_id)
        )).scalars().first()
        if not session:
            raise ValueError("Chat session not found")

        message = ChatMessage(
            session_id=session_id,
            sender_id=sender_id,
            content=content,
            message_type=message_type,
        )
        self.db.add(message)
        await self.db.flush()
        return message

    async def accept_chat_session(
        self, session_id: uuid.UUID, agent_id: uuid.UUID,
    ) -> Any:
        """Assign an agent to a waiting chat session."""
        from app.models.support import LiveChatSession

        session = (await self.db.execute(
            select(LiveChatSession).where(LiveChatSession.id == session_id)
        )).scalars().first()
        if not session:
            raise ValueError("Chat session not found")

        session.status = "active"
        session.agent_id = agent_id
        await self.db.flush()
        return session

    async def close_chat_session(
        self,
        session_id: uuid.UUID,
        satisfaction_rating: Optional[int] = None,
    ) -> None:
        """Close a chat session."""
        from app.models.support import LiveChatSession

        session = (await self.db.execute(
            select(LiveChatSession).where(LiveChatSession.id == session_id)
        )).scalars().first()
        if not session:
            raise ValueError("Chat session not found")

        session.status = "closed"
        session.ended_at = datetime.now(timezone.utc)
        if satisfaction_rating is not None:
            session.satisfaction_rating = satisfaction_rating
        await self.db.flush()

    async def get_chat_messages(self, session_id: uuid.UUID) -> list:
        """Return all messages for a chat session ordered by creation time."""
        from app.models.support import ChatMessage

        stmt = (
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at)
        )
        return list((await self.db.execute(stmt)).scalars().all())

    # ------------------------------------------------------------------
    # Notification Preferences
    # ------------------------------------------------------------------

    async def get_preferences(self, user_id: uuid.UUID) -> Any:
        """Get or create notification preferences for a user."""
        from app.models.communication import NotificationPreference

        stmt = select(NotificationPreference).where(
            NotificationPreference.user_id == user_id,
        )
        prefs = (await self.db.execute(stmt)).scalars().first()
        if not prefs:
            prefs = NotificationPreference(user_id=user_id)
            self.db.add(prefs)
            await self.db.flush()
        return prefs

    async def update_preferences(
        self, user_id: uuid.UUID, update: PreferencesUpdate,
    ) -> Any:
        """Update notification preferences."""
        prefs = await self.get_preferences(user_id)
        for field, value in update.model_dump(exclude_unset=True).items():
            setattr(prefs, field, value)
        await self.db.flush()
        return prefs

    # ------------------------------------------------------------------
    # Communication History
    # ------------------------------------------------------------------

    async def get_communication_history(
        self,
        user_id: uuid.UUID,
        *,
        page: int = 1,
        limit: int = 20,
    ) -> tuple[list, int]:
        """Return paginated communication log entries for a user."""
        from app.models.communication import CommunicationLog

        base = select(CommunicationLog).where(CommunicationLog.user_id == user_id)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(CommunicationLog.created_at))
            .offset((page - 1) * limit)
            .limit(limit)
        )).scalars().all()

        return list(rows), total

    async def get_admin_stats(self) -> dict[str, Any]:
        """Communication statistics grouped by template."""
        from app.models.communication import CommunicationLog

        stmt = select(
            CommunicationLog.template,
            func.count(),
        ).group_by(CommunicationLog.template)
        rows = (await self.db.execute(stmt)).all()

        return {
            "by_template": [{"template": r[0], "count": r[1]} for r in rows],
        }

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    async def _send_in_app(
        self, request: SendMessageRequest, rendered: dict[str, str],
    ) -> dict[str, Any]:
        from app.models.notification import Notification

        notification = Notification(
            user_id=uuid.UUID(request.user_id),
            title=rendered.get("title", str(request.template.value)),
            message=rendered.get("body", ""),
            notification_type=request.template.value,
            action_url=rendered.get("action_url"),
        )
        self.db.add(notification)
        await self.db.flush()
        return {"sent": True, "notification_id": str(notification.id)}

    def _render_template(
        self, template: MessageTemplate, data: dict[str, Any], channel: str,
    ) -> dict[str, str]:
        channel_templates = TEMPLATES.get(template, {})
        tmpl = channel_templates.get(channel, {"title": template.value, "body": str(data)})
        rendered: dict[str, str] = {}
        for key, val in tmpl.items():
            try:
                rendered[key] = val.format(**data)
            except (KeyError, IndexError, ValueError):
                rendered[key] = val
        return rendered

    async def _log_message(
        self, request: SendMessageRequest, results: dict[str, Any],
    ) -> None:
        from app.models.communication import CommunicationLog

        log = CommunicationLog(
            user_id=uuid.UUID(request.user_id),
            template=request.template.value,
            channels=json.dumps([c.value for c in request.channels]),
            priority=request.priority.value,
            data_json=json.dumps(request.data, default=str),
            results_json=json.dumps(results, default=str),
        )
        self.db.add(log)
