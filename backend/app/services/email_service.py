import logging
from typing import Any, Dict, List, Optional
from datetime import datetime
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart

from app.core.config import settings

logger = logging.getLogger(__name__)


class EmailTemplate:
    """Base email template class"""

    def __init__(self, subject: str, body_text: str, body_html: str):
        self.subject = subject
        self.body_text = body_text
        self.body_html = body_html


def create_welcome_email_template(user_name: str, user_email: str) -> EmailTemplate:
    """Create a welcome email template"""
    subject = f"Welcome to TravelSaver V2, {user_name}!"

    body_text = f"""
Hello {user_name},

Welcome to TravelSaver V2 - Your Personal Travel Savings Platform!

We're excited to have you on board. With TravelSaver V2, you can:
- Find amazing travel deals tailored to your preferences
- Track and optimize your travel savings
- Plan trips with personalized recommendations
- Access exclusive travel packages

Get started by exploring destinations or setting your travel goals.

Best regards,
TravelSaver Team
"""

    body_html = f"""
<html>
<body>
<h2>Welcome to TravelSaver V2, {user_name}!</h2>
<p>We're excited to have you on board. With TravelSaver V2, you can:</p>
<ul>
  <li>Find amazing travel deals tailored to your preferences</li>
  <li>Track and optimize your travel savings</li>
  <li>Plan trips with personalized recommendations</li>
  <li>Access exclusive travel packages</li>
</ul>
<p>Get started by exploring destinations or setting your travel goals.</p>
<p>Best regards,<br/>TravelSaver Team</p>
</body>
</html>
"""

    return EmailTemplate(subject, body_text, body_html)


def create_booking_confirmation_email_template(
    user_name: str,
    booking_id: str,
    destination: str,
    check_in: str,
    check_out: str,
    total_price: float,
    currency: str
) -> EmailTemplate:
    """Create a booking confirmation email template"""
    subject = f"Booking Confirmation - {destination} (Ref: {booking_id})"

    body_text = f"""
Hello {user_name},

Your booking has been confirmed!

Booking Details:
- Booking ID: {booking_id}
- Destination: {destination}
- Check-in: {check_in}
- Check-out: {check_out}
- Total Price: {currency} {total_price:.2f}

Your booking confirmation has been received. You will receive further details about your travel arrangements shortly.

If you have any questions, please contact our support team.

Best regards,
TravelSaver Team
"""

    body_html = f"""
<html>
<body>
<h2>Your Booking is Confirmed!</h2>
<p>Hello {user_name},</p>
<p>Your booking has been confirmed.</p>
<table border="1" cellpadding="10">
  <tr>
    <td><strong>Booking ID</strong></td>
    <td>{booking_id}</td>
  </tr>
  <tr>
    <td><strong>Destination</strong></td>
    <td>{destination}</td>
  </tr>
  <tr>
    <td><strong>Check-in</strong></td>
    <td>{check_in}</td>
  </tr>
  <tr>
    <td><strong>Check-out</strong></td>
    <td>{check_out}</td>
  </tr>
  <tr>
    <td><strong>Total Price</strong></td>
    <td>{currency} {total_price:.2f}</td>
  </tr>
</table>
<p>You will receive further details about your travel arrangements shortly.</p>
<p>If you have any questions, please contact our support team.</p>
<p>Best regards,<br/>TravelSaver Team</p>
</body>
</html>
"""

    return EmailTemplate(subject, body_text, body_html)


def create_password_reset_email_template(user_name: str, reset_token: str) -> EmailTemplate:
    """Create a password reset email template"""
    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={reset_token}"

    subject = "Reset Your TravelSaver Password"

    body_text = f"""
Hello {user_name},

We received a request to reset your TravelSaver password.

Click the link below to reset your password:
{reset_url}

This link will expire in 24 hours.

If you didn't request a password reset, please ignore this email.

Best regards,
TravelSaver Team
"""

    body_html = f"""
<html>
<body>
<h2>Reset Your Password</h2>
<p>Hello {user_name},</p>
<p>We received a request to reset your TravelSaver password.</p>
<p><a href="{reset_url}" style="background-color: #007bff; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a></p>
<p>This link will expire in 24 hours.</p>
<p>If you didn't request a password reset, please ignore this email.</p>
<p>Best regards,<br/>TravelSaver Team</p>
</body>
</html>
"""

    return EmailTemplate(subject, body_text, body_html)


def create_newsletter_email_template(
    title: str,
    content: str,
    featured_destination: Optional[str] = None,
    featured_deal: Optional[str] = None
) -> EmailTemplate:
    """Create a newsletter email template"""
    subject = f"TravelSaver Newsletter: {title}"

    body_text = f"""
{content}

{f"Featured Destination: {featured_destination}" if featured_destination else ""}
{f"Featured Deal: {featured_deal}" if featured_deal else ""}

Happy travels!
TravelSaver Team
"""

    featured_section = ""
    if featured_destination:
        featured_section += f"<h3>Featured Destination</h3><p>{featured_destination}</p>"
    if featured_deal:
        featured_section += f"<h3>Featured Deal</h3><p>{featured_deal}</p>"

    body_html = f"""
<html>
<body>
<h2>{title}</h2>
<p>{content}</p>
{featured_section}
<p>Happy travels!<br/>TravelSaver Team</p>
</body>
</html>
"""

    return EmailTemplate(subject, body_text, body_html)


async def send_welcome_email(user: Dict[str, Any]) -> Dict[str, Any]:
    """
    Send a welcome email to a new user.
    """
    try:
        user_name = user.get("name", "User")
        user_email = user.get("email")

        if not user_email:
            raise ValueError("User email is required")

        template = create_welcome_email_template(user_name, user_email)

        result = await _send_email(
            to_email=user_email,
            subject=template.subject,
            body_text=template.body_text,
            body_html=template.body_html
        )

        logger.info(f"Welcome email sent to {user_email}")
        return result

    except Exception as e:
        logger.error(f"Error sending welcome email: {e}")
        raise


async def send_booking_confirmation(booking: Dict[str, Any]) -> Dict[str, Any]:
    """
    Send a booking confirmation email.
    """
    try:
        user_name = booking.get("user_name", "User")
        user_email = booking.get("user_email")
        booking_id = booking.get("booking_id")
        destination = booking.get("destination")
        check_in = booking.get("check_in")
        check_out = booking.get("check_out")
        total_price = booking.get("total_price", 0)
        currency = booking.get("currency", "USD")

        if not user_email:
            raise ValueError("User email is required")

        template = create_booking_confirmation_email_template(
            user_name=user_name,
            booking_id=booking_id,
            destination=destination,
            check_in=check_in,
            check_out=check_out,
            total_price=total_price,
            currency=currency
        )

        result = await _send_email(
            to_email=user_email,
            subject=template.subject,
            body_text=template.body_text,
            body_html=template.body_html
        )

        logger.info(f"Booking confirmation email sent to {user_email} for booking {booking_id}")
        return result

    except Exception as e:
        logger.error(f"Error sending booking confirmation: {e}")
        raise


async def send_password_reset(user: Dict[str, Any], token: str) -> Dict[str, Any]:
    """
    Send a password reset email.
    """
    try:
        user_name = user.get("name", "User")
        user_email = user.get("email")

        if not user_email:
            raise ValueError("User email is required")

        template = create_password_reset_email_template(user_name, token)

        result = await _send_email(
            to_email=user_email,
            subject=template.subject,
            body_text=template.body_text,
            body_html=template.body_html
        )

        logger.info(f"Password reset email sent to {user_email}")
        return result

    except Exception as e:
        logger.error(f"Error sending password reset email: {e}")
        raise


async def send_newsletter(subscribers: List[Dict[str, Any]], content: Dict[str, Any]) -> Dict[str, Any]:
    """
    Send a newsletter to multiple subscribers.
    """
    try:
        title = content.get("title", "TravelSaver Update")
        body_content = content.get("content", "")
        featured_destination = content.get("featured_destination")
        featured_deal = content.get("featured_deal")

        template = create_newsletter_email_template(
            title=title,
            content=body_content,
            featured_destination=featured_destination,
            featured_deal=featured_deal
        )

        sent_count = 0
        failed_emails = []

        for subscriber in subscribers:
            try:
                email = subscriber.get("email")
                if email:
                    await _send_email(
                        to_email=email,
                        subject=template.subject,
                        body_text=template.body_text,
                        body_html=template.body_html
                    )
                    sent_count += 1
            except Exception as e:
                logger.error(f"Failed to send newsletter to {subscriber.get('email')}: {e}")
                failed_emails.append(subscriber.get("email"))

        logger.info(f"Newsletter sent to {sent_count}/{len(subscribers)} subscribers")

        return {
            "status": "completed",
            "sent_count": sent_count,
            "failed_count": len(failed_emails),
            "failed_emails": failed_emails,
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error sending newsletter: {e}")
        raise


async def _send_email(
    to_email: str,
    subject: str,
    body_text: str,
    body_html: str
) -> Dict[str, Any]:
    """
    Internal method to send an email (mock implementation).
    In production, this would use SMTP or a service like SendGrid.
    """
    try:
        # Mock email sending - in production, use actual SMTP or email service
        if settings.DEBUG:
            logger.info(f"[MOCK EMAIL] To: {to_email}")
            logger.info(f"[MOCK EMAIL] Subject: {subject}")
            logger.info(f"[MOCK EMAIL] Body (text): {body_text[:100]}...")
        else:
            # Actual SMTP implementation would go here
            pass

        return {
            "status": "sent",
            "to": to_email,
            "subject": subject,
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error sending email to {to_email}: {e}")
        raise
