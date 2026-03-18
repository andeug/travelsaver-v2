"""Multi-channel notification service.

Supports four delivery channels:
  - email   (SMTP, SendGrid-ready)
  - sms     (Twilio-ready)
  - push    (Firebase FCM-ready)
  - in_app  (persisted to the ``notifications`` table)

Each channel degrades gracefully when the backing integration is not
configured -- messages are logged instead of sent.
"""

import json
import logging
import smtplib
import uuid
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_, desc, update

from app.core.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Enums & DTOs
# ---------------------------------------------------------------------------

class NotificationChannel(str, Enum):
    EMAIL = "email"
    SMS = "sms"
    PUSH = "push"
    IN_APP = "in_app"


class NotificationPriority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class SendNotificationRequest(BaseModel):
    """Request to send a notification through one or more channels."""
    user_id: str
    title: str
    message: str
    notification_type: str = "info"
    channels: list[NotificationChannel] = [NotificationChannel.IN_APP]
    priority: NotificationPriority = NotificationPriority.MEDIUM
    action_url: Optional[str] = None
    data: dict[str, Any] = {}
    # Email-specific
    email_subject: Optional[str] = None
    email_html: Optional[str] = None
    # SMS-specific
    phone_number: Optional[str] = None
    # Push-specific
    device_token: Optional[str] = None
    image_url: Optional[str] = None


class NotificationResult(BaseModel):
    """Delivery result per channel."""
    channel: str
    success: bool
    message_id: Optional[str] = None
    error: Optional[str] = None


class SendResult(BaseModel):
    """Aggregated result of a multi-channel send."""
    results: list[NotificationResult]
    notification_id: Optional[str] = None  # in-app notification ID


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class NotificationService:
    """Multi-channel notification dispatcher.

    Instantiate with an ``AsyncSession``; the caller manages the transaction.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def send(self, request: SendNotificationRequest) -> SendResult:
        """Dispatch a notification across the requested channels.

        Returns a :class:`SendResult` containing per-channel outcomes.
        """
        results: list[NotificationResult] = []
        notification_id: Optional[str] = None

        for channel in request.channels:
            try:
                if channel == NotificationChannel.IN_APP:
                    nid = await self._send_in_app(request)
                    notification_id = nid
                    results.append(NotificationResult(
                        channel=channel.value, success=True, message_id=nid,
                    ))
                elif channel == NotificationChannel.EMAIL:
                    mid = await self._send_email(request)
                    results.append(NotificationResult(
                        channel=channel.value, success=True, message_id=mid,
                    ))
                elif channel == NotificationChannel.SMS:
                    mid = await self._send_sms(request)
                    results.append(NotificationResult(
                        channel=channel.value, success=True, message_id=mid,
                    ))
                elif channel == NotificationChannel.PUSH:
                    mid = await self._send_push(request)
                    results.append(NotificationResult(
                        channel=channel.value, success=True, message_id=mid,
                    ))
            except Exception as exc:
                logger.error(
                    "Failed to send %s notification to user %s: %s",
                    channel.value, request.user_id, exc,
                )
                results.append(NotificationResult(
                    channel=channel.value, success=False, error=str(exc),
                ))

        return SendResult(results=results, notification_id=notification_id)

    async def send_to_user(
        self,
        user_id: str,
        title: str,
        message: str,
        notification_type: str = "info",
        action_url: Optional[str] = None,
    ) -> str:
        """Convenience: send a simple in-app notification.  Returns notification ID."""
        result = await self.send(SendNotificationRequest(
            user_id=user_id,
            title=title,
            message=message,
            notification_type=notification_type,
            channels=[NotificationChannel.IN_APP],
            action_url=action_url,
        ))
        return result.notification_id or ""

    async def broadcast(
        self,
        title: str,
        message: str,
        notification_type: str = "info",
        channels: Optional[list[NotificationChannel]] = None,
    ) -> dict[str, Any]:
        """Send the same notification to all active users."""
        from app.models.user import User

        stmt = select(User.id).where(User.is_active == True)  # noqa: E712
        rows = (await self.db.execute(stmt)).scalars().all()

        sent = 0
        failed = 0
        for uid in rows:
            try:
                await self.send(SendNotificationRequest(
                    user_id=str(uid),
                    title=title,
                    message=message,
                    notification_type=notification_type,
                    channels=channels or [NotificationChannel.IN_APP],
                ))
                sent += 1
            except Exception:
                failed += 1

        logger.info("Broadcast complete: sent=%d failed=%d", sent, failed)
        return {"sent": sent, "failed": failed, "total_users": len(rows)}

    async def mark_read(self, user_id: uuid.UUID, notification_id: uuid.UUID) -> bool:
        """Mark a single notification as read."""
        from app.models.notification import Notification

        stmt = select(Notification).where(
            and_(Notification.id == notification_id, Notification.user_id == user_id)
        )
        notif = (await self.db.execute(stmt)).scalars().first()
        if not notif:
            return False
        notif.is_read = True
        await self.db.flush()
        return True

    async def mark_all_read(self, user_id: uuid.UUID) -> int:
        """Mark all unread notifications as read for a user.  Returns count updated."""
        from app.models.notification import Notification

        stmt = select(Notification).where(
            and_(
                Notification.user_id == user_id,
                Notification.is_read == False,  # noqa: E712
            )
        )
        rows = (await self.db.execute(stmt)).scalars().all()
        for n in rows:
            n.is_read = True
        return len(rows)

    async def get_unread_count(self, user_id: uuid.UUID) -> int:
        """Return the number of unread notifications for a user."""
        from app.models.notification import Notification

        stmt = select(func.count(Notification.id)).where(
            and_(
                Notification.user_id == user_id,
                Notification.is_read == False,  # noqa: E712
            )
        )
        return (await self.db.execute(stmt)).scalar() or 0

    async def get_user_notifications(
        self,
        user_id: uuid.UUID,
        *,
        unread_only: bool = False,
        notification_type: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list, int]:
        """Return paginated notifications and total count."""
        from app.models.notification import Notification

        base = select(Notification).where(Notification.user_id == user_id)

        if unread_only:
            base = base.where(Notification.is_read == False)  # noqa: E712
        if notification_type:
            base = base.where(Notification.notification_type == notification_type)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (
            await self.db.execute(
                base.order_by(desc(Notification.created_at)).offset(skip).limit(limit)
            )
        ).scalars().all()

        return list(rows), total

    async def delete_notification(self, user_id: uuid.UUID, notification_id: uuid.UUID) -> bool:
        """Delete a single notification owned by the user."""
        from app.models.notification import Notification

        stmt = select(Notification).where(
            and_(Notification.id == notification_id, Notification.user_id == user_id)
        )
        notif = (await self.db.execute(stmt)).scalars().first()
        if not notif:
            return False
        await self.db.delete(notif)
        return True

    # ------------------------------------------------------------------
    # Channel implementations
    # ------------------------------------------------------------------

    async def _send_in_app(self, request: SendNotificationRequest) -> str:
        """Persist notification to the database."""
        from app.models.notification import Notification

        notification = Notification(
            user_id=uuid.UUID(request.user_id),
            title=request.title,
            message=request.message,
            notification_type=request.notification_type,
            action_url=request.action_url,
        )
        self.db.add(notification)
        await self.db.flush()
        logger.info("[IN_APP] Notification %s -> user %s", notification.id, request.user_id)
        return str(notification.id)

    async def _send_email(self, request: SendNotificationRequest) -> str:
        """Send email via SMTP.  Falls back to logging in demo/dev mode.

        If ``request.data`` contains a ``template`` key the corresponding HTML
        template is rendered using :func:`app.templates.render_template`.  All
        entries in ``request.data`` are forwarded as template variables.
        """
        subject = request.email_subject or request.title

        # Render HTML from a template if one is specified
        if "template" in request.data:
            from app.templates import render_template
            from datetime import datetime

            template_vars = dict(request.data)
            template_name = template_vars.pop("template")
            template_vars.setdefault("current_year", str(datetime.now().year))
            template_vars.setdefault("unsubscribe_url",
                                     f"{settings.FRONTEND_URL}/settings/notifications")
            body_html = render_template(template_name, template_vars)
        else:
            body_html = request.email_html or f"<p>{request.message}</p>"

        msg_id = f"email-{uuid.uuid4().hex[:12]}"

        if settings.DEBUG or not settings.ENABLE_EMAIL_NOTIFICATIONS:
            logger.info(
                "[EMAIL-DEMO] To user %s | Subject: %s | Body: %s",
                request.user_id, subject, request.message[:120],
            )
            return msg_id

        # Production SMTP send
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = f"{settings.SMTP_FROM_NAME} <{settings.SMTP_FROM_EMAIL}>"
            msg["To"] = request.data.get("email", "")

            msg.attach(MIMEText(request.message, "plain"))
            msg.attach(MIMEText(body_html, "html"))

            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
                if settings.SMTP_USE_TLS:
                    server.starttls()
                server.login(settings.SMTP_USERNAME, settings.SMTP_PASSWORD)
                server.send_message(msg)

            logger.info("[EMAIL] Sent to %s", msg["To"])
        except Exception as exc:
            logger.error("[EMAIL] Send failed: %s", exc)
            raise

        return msg_id

    async def _send_sms(self, request: SendNotificationRequest) -> str:
        """Send SMS via Twilio.  Falls back to logging when credentials are absent."""
        phone = request.phone_number or request.data.get("phone")
        msg_id = f"sms-{uuid.uuid4().hex[:12]}"

        if not settings.TWILIO_ACCOUNT_SID or not settings.TWILIO_AUTH_TOKEN:
            logger.info(
                "[SMS-DEMO] To %s | %s", phone or request.user_id, request.message[:120],
            )
            return msg_id

        # Production Twilio send
        try:
            from twilio.rest import Client  # type: ignore[import-untyped]

            client = Client(settings.TWILIO_ACCOUNT_SID, settings.TWILIO_AUTH_TOKEN)
            tw_message = client.messages.create(
                body=request.message,
                from_=settings.TWILIO_ACCOUNT_SID,  # placeholder; use Twilio phone number
                to=phone or "",
            )
            msg_id = tw_message.sid
            logger.info("[SMS] Sent SID %s to %s", msg_id, phone)
        except Exception as exc:
            logger.error("[SMS] Send failed: %s", exc)
            raise

        return msg_id

    async def _send_push(self, request: SendNotificationRequest) -> str:
        """Send push notification via Firebase FCM.

        Falls back to logging when no device token is available.
        """
        device_token = request.device_token or request.data.get("device_token")
        msg_id = f"push-{uuid.uuid4().hex[:12]}"

        if not device_token:
            logger.info(
                "[PUSH-DEMO] User %s | %s: %s",
                request.user_id, request.title, request.message[:120],
            )
            return msg_id

        # Production Firebase send
        try:
            import firebase_admin  # type: ignore[import-untyped]
            from firebase_admin import messaging  # type: ignore[import-untyped]

            notification = messaging.Notification(
                title=request.title,
                body=request.message,
                image=request.image_url,
            )
            message = messaging.Message(
                notification=notification,
                token=device_token,
                data=request.data if request.data else None,
            )
            response = messaging.send(message)
            msg_id = response
            logger.info("[PUSH] Sent %s to token %s...", msg_id, device_token[:12])
        except Exception as exc:
            logger.error("[PUSH] Send failed: %s", exc)
            raise

        return msg_id
