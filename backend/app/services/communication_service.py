"""Unified communication service for all notification channels."""
import uuid
import json
import logging
from enum import Enum
from typing import Optional, List
from datetime import datetime, timezone

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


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


class SendMessageRequest(BaseModel):
    user_id: str
    template: MessageTemplate
    channels: List[Channel]
    priority: MessagePriority = MessagePriority.MEDIUM
    data: dict = {}
    scheduled_at: Optional[str] = None


TEMPLATE_CHANNELS = {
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

TEMPLATES = {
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
    MessageTemplate.SAVINGS_MILESTONE: {
        "push": {"title": "Savings Milestone!", "body": "You're {milestone}% toward {goal_name}! KES {saved:,.0f} saved."},
        "in_app": {"title": "Savings Milestone Reached!", "body": "You've reached {milestone}% of your {goal_name} goal (KES {saved:,.0f}/{target:,.0f})"},
    },
    MessageTemplate.WELCOME: {
        "email": {"subject": "Welcome to TravelSaver!", "body": "Hi {name},\n\nWelcome to TravelSaver! Start saving for your dream African adventure.\n\nSave Smart. Travel Far.\nTravelSaver Team"},
        "push": {"title": "Welcome to TravelSaver!", "body": "Start saving for your dream trip across Africa!"},
        "in_app": {"title": "Welcome!", "body": "Welcome to TravelSaver, {name}! Start exploring amazing African destinations."},
    },
    MessageTemplate.WALLET_TOP_UP: {
        "sms": {"body": "TravelSaver: KES {amount:,.0f} added to wallet via {payment_method}. Balance: KES {balance:,.0f}"},
        "in_app": {"title": "Wallet Top-Up", "body": "KES {amount:,.0f} added to your wallet via {payment_method}."},
    },
    MessageTemplate.REFUND_PROCESSED: {
        "email": {"subject": "Refund Processed - KES {amount:,.0f}", "body": "Hi {name},\n\nYour refund of KES {amount:,.0f} has been processed.\nRef: {reference}\nNew Balance: KES {balance:,.0f}\n\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Refund of KES {amount:,.0f} processed. Ref: {reference}. Balance: KES {balance:,.0f}"},
        "in_app": {"title": "Refund Processed", "body": "KES {amount:,.0f} refunded to your wallet. Balance: KES {balance:,.0f}"},
    },
    MessageTemplate.PASSWORD_RESET: {
        "email": {"subject": "Password Reset Request", "body": "Hi {name},\n\nA password reset was requested for your account. If this wasn't you, please ignore this email.\n\nTravelSaver Team"},
    },
    MessageTemplate.GUIDE_BOOKED: {
        "email": {"subject": "Guide Booking Confirmed - {guide_name}", "body": "Hi {name},\n\nYour guide booking with {guide_name} for {destination} is confirmed!\nDate: {date}\nRate: KES {rate:,.0f}/day\n\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Guide {guide_name} booked for {destination} on {date}. KES {rate:,.0f}/day."},
        "in_app": {"title": "Guide Booked", "body": "Guide {guide_name} booked for {destination} on {date}."},
    },
    MessageTemplate.TICKET_REPLY: {
        "email": {"subject": "Support Ticket Update - #{ticket_id}", "body": "Hi {name},\n\nYour support ticket #{ticket_id} has a new reply.\n\nTravelSaver Support"},
        "in_app": {"title": "Ticket Update", "body": "New reply on your support ticket #{ticket_id}."},
    },
    MessageTemplate.TICKET_RESOLVED: {
        "email": {"subject": "Ticket Resolved - #{ticket_id}", "body": "Hi {name},\n\nYour support ticket #{ticket_id} has been resolved.\n\nTravelSaver Support"},
        "in_app": {"title": "Ticket Resolved", "body": "Your support ticket #{ticket_id} has been resolved."},
    },
    MessageTemplate.TIER_UPGRADE: {
        "email": {"subject": "Tier Upgrade - Welcome to {tier}!", "body": "Hi {name},\n\nCongratulations! You've been upgraded to {tier} tier!\n\nEnjoy your new benefits.\nTravelSaver Team"},
        "push": {"title": "Tier Upgrade!", "body": "You've reached {tier} tier! New benefits unlocked."},
        "in_app": {"title": "Tier Upgrade", "body": "Congratulations! You're now a {tier} member."},
    },
    MessageTemplate.REWARD_REDEEMED: {
        "email": {"subject": "Reward Redeemed - {reward_name}", "body": "Hi {name},\n\nYou've redeemed: {reward_name} for {points} points.\n\nTravelSaver Team"},
        "in_app": {"title": "Reward Redeemed", "body": "You've redeemed {reward_name} for {points} points."},
    },
    MessageTemplate.BOOKING_CANCELLED: {
        "email": {"subject": "Booking Cancelled - Ref: {booking_ref}", "body": "Hi {name},\n\nYour booking {booking_ref} to {destination} has been cancelled.\nRefund: KES {refund_amount:,.0f}\n\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Booking {booking_ref} cancelled. Refund: KES {refund_amount:,.0f}."},
        "in_app": {"title": "Booking Cancelled", "body": "Booking {booking_ref} cancelled. Refund of KES {refund_amount:,.0f} processed."},
    },
    MessageTemplate.PAYMENT_FAILED: {
        "email": {"subject": "Payment Failed", "body": "Hi {name},\n\nYour payment of KES {amount:,.0f} via {payment_method} failed.\nReason: {reason}\n\nPlease try again.\nTravelSaver Team"},
        "sms": {"body": "TravelSaver: Payment of KES {amount:,.0f} via {payment_method} failed. Please try again."},
        "push": {"title": "Payment Failed", "body": "Payment of KES {amount:,.0f} failed. Please try again."},
        "in_app": {"title": "Payment Failed", "body": "Payment of KES {amount:,.0f} via {payment_method} failed: {reason}"},
    },
    MessageTemplate.SAVINGS_GOAL_COMPLETE: {
        "email": {"subject": "Savings Goal Complete! - {goal_name}", "body": "Hi {name},\n\nCongratulations! You've reached your savings goal: {goal_name}!\nTotal saved: KES {saved:,.0f}\n\nTime to book your trip!\nTravelSaver Team"},
        "push": {"title": "Goal Complete!", "body": "{goal_name} savings goal reached! KES {saved:,.0f} saved."},
        "in_app": {"title": "Goal Complete!", "body": "You've completed your {goal_name} savings goal! KES {saved:,.0f} saved."},
    },
}


class CommunicationService:
    """Unified communication service. Demo mode logs instead of sending."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.demo_mode = True

    async def send(self, request: SendMessageRequest) -> dict:
        results = {}
        for channel in request.channels:
            rendered = self._render_template(request.template, request.data, channel.value)
            if channel == Channel.IN_APP:
                results["in_app"] = await self._send_in_app(request, rendered)
            else:
                msg_id = f"{channel.value}-{uuid.uuid4().hex[:8]}"
                results[channel.value] = {"sent": True, "message_id": msg_id}
                logger.info(f"[{channel.value.upper()}] to user {request.user_id}: {rendered}")

        await self._log_message(request, results)
        return results

    async def send_transactional(self, user_id: str, template: MessageTemplate, data: dict) -> dict:
        channels = TEMPLATE_CHANNELS.get(template, [Channel.IN_APP])
        return await self.send(SendMessageRequest(
            user_id=user_id, template=template, channels=channels,
            priority=MessagePriority.HIGH, data=data,
        ))

    async def _send_in_app(self, request: SendMessageRequest, rendered: dict) -> dict:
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

    def _render_template(self, template: MessageTemplate, data: dict, channel: str) -> dict:
        channel_templates = TEMPLATES.get(template, {})
        tmpl = channel_templates.get(channel, {"title": template.value, "body": str(data)})
        rendered = {}
        for key, val in tmpl.items():
            try:
                rendered[key] = val.format(**data)
            except (KeyError, IndexError, ValueError):
                rendered[key] = val
        return rendered

    async def _log_message(self, request: SendMessageRequest, results: dict):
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
