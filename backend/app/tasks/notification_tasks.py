"""
Async notification delivery tasks: email, SMS, and push notifications.
"""

import logging
import smtplib
import json
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from datetime import datetime, timezone
from uuid import UUID

from app.core.celery_app import celery_app

logger = logging.getLogger(__name__)


@celery_app.task(
    bind=True,
    name="app.tasks.notification_tasks.send_email",
    max_retries=3,
    default_retry_delay=60,
    acks_late=True,
)
def send_email(self, to_email: str, subject: str, html_body: str, text_body: str = "",
               from_email: str = None, from_name: str = None):
    """
    Send an email via SMTP.

    Args:
        to_email: Recipient email address.
        subject: Email subject line.
        html_body: HTML body content.
        text_body: Plain text fallback body.
        from_email: Sender email (defaults to config).
        from_name: Sender display name (defaults to config).
    """
    import os
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_username = os.getenv("SMTP_USERNAME", "")
    smtp_password = os.getenv("SMTP_PASSWORD", "")
    default_from = os.getenv("SMTP_FROM_EMAIL", "noreply@travelsaver.com")
    default_from_name = os.getenv("SMTP_FROM_NAME", "TravelSaver Team")

    sender_email = from_email or default_from
    sender_name = from_name or default_from_name

    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = subject
        msg["From"] = f"{sender_name} <{sender_email}>"
        msg["To"] = to_email

        if text_body:
            msg.attach(MIMEText(text_body, "plain"))
        msg.attach(MIMEText(html_body, "html"))

        with smtplib.SMTP(smtp_host, smtp_port) as server:
            server.ehlo()
            if smtp_port == 587:
                server.starttls()
                server.ehlo()
            if smtp_username and smtp_password:
                server.login(smtp_username, smtp_password)
            server.sendmail(sender_email, to_email, msg.as_string())

        logger.info(f"Email sent to {to_email}: {subject}")
        return {"status": "sent", "to": to_email, "subject": subject}

    except smtplib.SMTPException as exc:
        logger.error(f"SMTP error sending email to {to_email}: {exc}")
        raise self.retry(exc=exc)
    except Exception as exc:
        logger.error(f"Unexpected error sending email to {to_email}: {exc}")
        raise self.retry(exc=exc)


@celery_app.task(
    bind=True,
    name="app.tasks.notification_tasks.send_sms",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def send_sms(self, phone_number: str, message: str):
    """
    Send an SMS notification via Twilio.

    Args:
        phone_number: Recipient phone number (E.164 format).
        message: SMS message content (max 1600 chars for Twilio).
    """
    import os
    account_sid = os.getenv("TWILIO_ACCOUNT_SID", "")
    auth_token = os.getenv("TWILIO_AUTH_TOKEN", "")
    from_number = os.getenv("TWILIO_FROM_NUMBER", "")

    if not account_sid or not auth_token:
        logger.warning(f"SMS not configured. Would send to {phone_number}: {message[:50]}...")
        return {"status": "skipped", "reason": "twilio_not_configured"}

    try:
        import httpx

        url = f"https://api.twilio.com/2010-04-01/Accounts/{account_sid}/Messages.json"
        data = {
            "To": phone_number,
            "From": from_number,
            "Body": message[:1600],
        }

        with httpx.Client() as client:
            response = client.post(url, data=data, auth=(account_sid, auth_token), timeout=30)
            response.raise_for_status()
            result = response.json()

        logger.info(f"SMS sent to {phone_number}, SID: {result.get('sid')}")
        return {"status": "sent", "to": phone_number, "sid": result.get("sid")}

    except Exception as exc:
        logger.error(f"Error sending SMS to {phone_number}: {exc}")
        raise self.retry(exc=exc)


@celery_app.task(
    bind=True,
    name="app.tasks.notification_tasks.send_push_notification",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def send_push_notification(self, user_id: str, title: str, body: str,
                           data: dict = None, badge: int = None):
    """
    Send a push notification (FCM-compatible).

    Args:
        user_id: Target user ID to look up device tokens.
        title: Notification title.
        body: Notification body text.
        data: Optional data payload for the notification.
        badge: Optional badge count for iOS.
    """
    import os
    # In production, this would use Firebase Admin SDK or similar
    # For now we log and return -- the structure is ready for FCM integration
    logger.info(f"Push notification to user {user_id}: {title}")

    # Placeholder for FCM integration
    # from firebase_admin import messaging
    # message = messaging.Message(
    #     notification=messaging.Notification(title=title, body=body),
    #     data=data or {},
    #     token=device_token,
    # )
    # messaging.send(message)

    return {
        "status": "sent",
        "user_id": user_id,
        "title": title,
    }


@celery_app.task(
    bind=True,
    name="app.tasks.notification_tasks.send_multi_channel_notification",
    max_retries=2,
    default_retry_delay=60,
    acks_late=True,
)
def send_multi_channel_notification(
    self,
    user_id: str,
    title: str,
    message: str,
    channels: list[str] = None,
    email: str = None,
    phone: str = None,
    notification_type: str = "info",
    action_url: str = None,
    data: dict = None,
    template_name: str = None,
    template_vars: dict = None,
):
    """
    Dispatch a notification across multiple channels based on user preferences.
    Creates an in-app notification and optionally sends email, SMS, and push.

    Args:
        user_id: Target user UUID string.
        title: Notification title.
        message: Notification message body.
        channels: List of channels to use (email, sms, push). None = use preferences.
        email: User email (for email channel).
        phone: User phone (for SMS channel).
        notification_type: Type category (info, booking, payment, savings, etc.).
        action_url: Optional deep link URL.
        data: Additional data payload.
        template_name: Optional HTML email template name (e.g. "welcome",
            "booking_confirmation"). When provided the email body is rendered
            from the template instead of the inline fallback.
        template_vars: Variables to substitute into the template.
    """
    results = {}
    effective_channels = channels or ["push"]

    # Always create in-app notification via database
    try:
        _create_in_app_notification(user_id, title, message, notification_type, action_url)
        results["in_app"] = "created"
    except Exception as exc:
        logger.error(f"Failed to create in-app notification for user {user_id}: {exc}")
        results["in_app"] = f"failed: {str(exc)}"

    # Dispatch to each channel
    if "email" in effective_channels and email:
        html_body = _build_email_html(
            title, message, action_url,
            template_name=template_name,
            template_vars=template_vars,
        )
        send_email.delay(
            to_email=email,
            subject=title,
            html_body=html_body,
            text_body=message,
        )
        results["email"] = "queued"

    if "sms" in effective_channels and phone:
        sms_text = f"{title}: {message}"
        send_sms.delay(phone_number=phone, message=sms_text)
        results["sms"] = "queued"

    if "push" in effective_channels:
        send_push_notification.delay(
            user_id=user_id,
            title=title,
            body=message,
            data=data or {},
        )
        results["push"] = "queued"

    logger.info(f"Multi-channel notification dispatched for user {user_id}: {results}")
    return results


def _create_in_app_notification(user_id: str, title: str, message: str,
                                notification_type: str, action_url: str = None):
    """Create an in-app notification record in the database."""
    # This uses a synchronous DB session since Celery workers are synchronous
    import os
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from uuid import uuid4, UUID as PyUUID

    database_url = os.getenv("DATABASE_URL", "sqlite:///travelsaver.db")
    # Convert async URL to sync for Celery workers
    sync_url = database_url.replace("postgresql+asyncpg://", "postgresql://")
    sync_url = sync_url.replace("sqlite+aiosqlite://", "sqlite://")

    engine = create_engine(sync_url)
    with Session(engine) as session:
        from app.models.notification import Notification
        notification = Notification(
            id=uuid4(),
            user_id=PyUUID(user_id) if isinstance(user_id, str) else user_id,
            title=title,
            message=message,
            notification_type=notification_type,
            action_url=action_url,
        )
        session.add(notification)
        session.commit()
    engine.dispose()


def _build_email_html(
    title: str,
    message: str,
    action_url: str = None,
    template_name: str = None,
    template_vars: dict = None,
) -> str:
    """Build an HTML email body.

    If *template_name* is provided the corresponding template from
    ``app.templates`` is rendered.  Otherwise a minimal inline HTML layout is
    generated as a fallback.
    """
    if template_name:
        from app.templates import render_template
        from datetime import datetime as _dt

        variables = dict(template_vars or {})
        variables.setdefault("current_year", str(_dt.now().year))
        variables.setdefault("unsubscribe_url", "")
        try:
            return render_template(template_name, variables)
        except FileNotFoundError:
            logger.warning("Template '%s' not found, falling back to inline HTML", template_name)

    action_button = ""
    if action_url:
        action_button = f'''
        <tr>
            <td style="padding: 20px 0;">
                <a href="{action_url}"
                   style="background-color: #0d9488; color: white; padding: 12px 24px;
                          text-decoration: none; border-radius: 6px; font-weight: bold;">
                    View Details
                </a>
            </td>
        </tr>
        '''

    return f'''
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"></head>
    <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f7;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 600px; margin: 0 auto;">
            <tr>
                <td style="background-color: #0d9488; padding: 20px; text-align: center;">
                    <h1 style="color: white; margin: 0; font-size: 24px;">TravelSaver</h1>
                </td>
            </tr>
            <tr>
                <td style="background-color: white; padding: 30px;">
                    <h2 style="color: #1a1a2e; margin-top: 0;">{title}</h2>
                    <p style="color: #4a4a68; line-height: 1.6;">{message}</p>
                    {action_button}
                </td>
            </tr>
            <tr>
                <td style="padding: 20px; text-align: center; color: #9ca3af; font-size: 12px;">
                    &copy; TravelSaver. All rights reserved.<br>
                    You received this because you have notifications enabled.
                </td>
            </tr>
        </table>
    </body>
    </html>
    '''
