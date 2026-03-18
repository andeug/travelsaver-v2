"""
Comprehensive pytest tests for Celery task modules.

Covers:
  - app/tasks/analytics_tasks.py
  - app/tasks/booking_tasks.py
  - app/tasks/notification_tasks.py

All database access is mocked via unittest.mock.patch so no live database is
required.  Every task is a *bound* Celery task (bind=True), so we invoke the
underlying function through ``task.__wrapped__.__func__(mock_self, ...)``.

For Celery ``bind=True`` tasks, ``task.__wrapped__`` is a *bound method* whose
``__self__`` is the real task instance.  To substitute a mock self we must reach
through to the underlying function via ``__func__`` and pass our mock as the
first positional argument.
"""

from __future__ import annotations

import json
import smtplib
import uuid
from datetime import datetime, timezone
from unittest.mock import MagicMock, Mock, call, patch

import pytest

# ---------------------------------------------------------------------------
# Import the tasks under test (Celery app must be importable without a broker)
# ---------------------------------------------------------------------------
from app.tasks.analytics_tasks import (
    aggregate_daily_metrics,
    aggregate_destination_popularity,
    generate_ai_insights,
    track_event,
)
from app.tasks.booking_tasks import (
    calculate_booking_rewards,
    estimate_carbon_footprint,
    process_booking_cancellation,
    process_booking_confirmation,
    send_booking_confirmation_email,
    track_booking_analytics,
)
from app.tasks.notification_tasks import (
    _build_email_html,
    _create_in_app_notification,
    send_email,
    send_multi_channel_notification,
    send_push_notification,
    send_sms,
)

# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

FAKE_USER_ID = str(uuid.uuid4())
FAKE_BOOKING_ID = str(uuid.uuid4())


def make_mock_self() -> Mock:
    """Return a minimal mock that mimics the Celery task *self* object."""
    mock_self = Mock()
    mock_self.retry = Mock(side_effect=Exception("celery_retry"))
    return mock_self


def make_mock_session() -> MagicMock:
    """Return a MagicMock that quacks like a SQLAlchemy Session."""
    session = MagicMock()
    # Default scalar returns so queries don't blow up
    session.query.return_value.filter.return_value.scalar.return_value = 0
    session.query.return_value.filter.return_value.all.return_value = []
    session.query.return_value.filter.return_value.first.return_value = None
    session.query.return_value.all.return_value = []
    session.get.return_value = None
    return session


def make_mock_db():
    """Return ``(engine, session)`` pair of MagicMocks."""
    engine = MagicMock()
    session = make_mock_session()
    return engine, session


# ============================================================================
# notification_tasks tests
# ============================================================================


class TestSendEmail:
    """Tests for notification_tasks.send_email"""

    def _run(self, mock_self, *args, **kwargs):
        return send_email.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_send_email_success
    # ------------------------------------------------------------------
    def test_send_email_success(self):
        mock_self = make_mock_self()
        mock_server = MagicMock()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {
                 "SMTP_HOST": "smtp.example.com",
                 "SMTP_PORT": "587",
                 "SMTP_USERNAME": "user@example.com",
                 "SMTP_PASSWORD": "secret",
                 "SMTP_FROM_EMAIL": "noreply@example.com",
                 "SMTP_FROM_NAME": "Test Sender",
             }):
            mock_smtp_cls.return_value.__enter__ = Mock(return_value=mock_server)
            mock_smtp_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(
                mock_self,
                to_email="recipient@example.com",
                subject="Hello",
                html_body="<p>Hi</p>",
                text_body="Hi",
            )

        assert result["status"] == "sent"
        assert result["to"] == "recipient@example.com"
        assert result["subject"] == "Hello"

    # ------------------------------------------------------------------
    # test_send_email_no_text_body
    # ------------------------------------------------------------------
    def test_send_email_no_text_body(self):
        mock_self = make_mock_self()
        mock_server = MagicMock()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {"SMTP_PORT": "587"}):
            mock_smtp_cls.return_value.__enter__ = Mock(return_value=mock_server)
            mock_smtp_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(
                mock_self,
                to_email="r@example.com",
                subject="S",
                html_body="<p>body</p>",
                text_body="",
            )

        assert result["status"] == "sent"
        # No plain-text part should have been attached (only html)
        # We can't inspect MIMEMultipart internals easily, but the call must succeed.

    # ------------------------------------------------------------------
    # test_send_email_no_credentials
    # ------------------------------------------------------------------
    def test_send_email_no_credentials(self):
        """When SMTP_USERNAME is empty the task should not call login()."""
        mock_self = make_mock_self()
        mock_server = MagicMock()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {
                 "SMTP_USERNAME": "",
                 "SMTP_PASSWORD": "",
                 "SMTP_PORT": "587",
             }):
            mock_smtp_cls.return_value.__enter__ = Mock(return_value=mock_server)
            mock_smtp_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(
                mock_self,
                to_email="r@example.com",
                subject="S",
                html_body="<p>b</p>",
            )

        assert result["status"] == "sent"
        mock_server.login.assert_not_called()

    # ------------------------------------------------------------------
    # test_send_email_smtp_exception_retries
    # ------------------------------------------------------------------
    def test_send_email_smtp_exception_retries(self):
        mock_self = make_mock_self()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {"SMTP_PORT": "587"}):
            mock_smtp_cls.side_effect = smtplib.SMTPException("connection refused")

            with pytest.raises(Exception, match="celery_retry"):
                self._run(
                    mock_self,
                    to_email="r@example.com",
                    subject="S",
                    html_body="<p>b</p>",
                )

        mock_self.retry.assert_called_once()

    # ------------------------------------------------------------------
    # test_send_email_generic_exception_retries
    # ------------------------------------------------------------------
    def test_send_email_generic_exception_retries(self):
        mock_self = make_mock_self()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {"SMTP_PORT": "587"}):
            mock_smtp_cls.side_effect = RuntimeError("unexpected")

            with pytest.raises(Exception, match="celery_retry"):
                self._run(
                    mock_self,
                    to_email="r@example.com",
                    subject="S",
                    html_body="<p>b</p>",
                )

        mock_self.retry.assert_called_once()

    # ------------------------------------------------------------------
    # test_send_email_port_465_no_starttls
    # ------------------------------------------------------------------
    def test_send_email_port_465_no_starttls(self):
        """Port != 587 should skip STARTTLS."""
        mock_self = make_mock_self()
        mock_server = MagicMock()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {
                 "SMTP_PORT": "465",
                 "SMTP_USERNAME": "",
                 "SMTP_PASSWORD": "",
             }):
            mock_smtp_cls.return_value.__enter__ = Mock(return_value=mock_server)
            mock_smtp_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(
                mock_self,
                to_email="r@example.com",
                subject="S",
                html_body="<p>b</p>",
            )

        assert result["status"] == "sent"
        mock_server.starttls.assert_not_called()

    # ------------------------------------------------------------------
    # test_send_email_custom_from
    # ------------------------------------------------------------------
    def test_send_email_custom_from(self):
        mock_self = make_mock_self()
        mock_server = MagicMock()

        with patch("smtplib.SMTP") as mock_smtp_cls, \
             patch.dict("os.environ", {"SMTP_PORT": "587", "SMTP_USERNAME": "", "SMTP_PASSWORD": ""}):
            mock_smtp_cls.return_value.__enter__ = Mock(return_value=mock_server)
            mock_smtp_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(
                mock_self,
                to_email="r@example.com",
                subject="S",
                html_body="<p>b</p>",
                from_email="custom@domain.com",
                from_name="Custom Sender",
            )

        assert result["status"] == "sent"


class TestSendSms:
    """Tests for notification_tasks.send_sms"""

    def _run(self, mock_self, *args, **kwargs):
        return send_sms.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_send_sms_not_configured
    # ------------------------------------------------------------------
    def test_send_sms_not_configured(self):
        mock_self = make_mock_self()

        with patch.dict("os.environ", {"TWILIO_ACCOUNT_SID": "", "TWILIO_AUTH_TOKEN": ""}):
            result = self._run(mock_self, phone_number="+1234567890", message="Hello")

        assert result["status"] == "skipped"
        assert result["reason"] == "twilio_not_configured"

    # ------------------------------------------------------------------
    # test_send_sms_success
    # ------------------------------------------------------------------
    def test_send_sms_success(self):
        mock_self = make_mock_self()
        mock_response = MagicMock()
        mock_response.json.return_value = {"sid": "SM123"}

        with patch("httpx.Client") as mock_client_cls, \
             patch.dict("os.environ", {
                 "TWILIO_ACCOUNT_SID": "ACtest",
                 "TWILIO_AUTH_TOKEN": "auth_token_test",
                 "TWILIO_FROM_NUMBER": "+10000000000",
             }):
            mock_ctx = MagicMock()
            mock_ctx.post.return_value = mock_response
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            result = self._run(mock_self, phone_number="+1234567890", message="Test SMS")

        assert result["status"] == "sent"
        assert result["sid"] == "SM123"
        assert result["to"] == "+1234567890"

    # ------------------------------------------------------------------
    # test_send_sms_exception_retries
    # ------------------------------------------------------------------
    def test_send_sms_exception_retries(self):
        mock_self = make_mock_self()

        with patch("httpx.Client") as mock_client_cls, \
             patch.dict("os.environ", {
                 "TWILIO_ACCOUNT_SID": "ACtest",
                 "TWILIO_AUTH_TOKEN": "token",
                 "TWILIO_FROM_NUMBER": "+10000000000",
             }):
            mock_ctx = MagicMock()
            mock_ctx.post.side_effect = RuntimeError("network error")
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            with pytest.raises(Exception, match="celery_retry"):
                self._run(mock_self, phone_number="+1234567890", message="msg")

        mock_self.retry.assert_called_once()


class TestSendPushNotification:
    """Tests for notification_tasks.send_push_notification"""

    def _run(self, mock_self, *args, **kwargs):
        return send_push_notification.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_send_push_notification_returns_sent
    # ------------------------------------------------------------------
    def test_send_push_notification_returns_sent(self):
        mock_self = make_mock_self()
        result = self._run(
            mock_self,
            user_id=FAKE_USER_ID,
            title="New Alert",
            body="You have a new message",
        )

        assert result["status"] == "sent"
        assert result["user_id"] == FAKE_USER_ID
        assert result["title"] == "New Alert"

    # ------------------------------------------------------------------
    # test_send_push_notification_with_data_and_badge
    # ------------------------------------------------------------------
    def test_send_push_notification_with_data_and_badge(self):
        mock_self = make_mock_self()
        result = self._run(
            mock_self,
            user_id=FAKE_USER_ID,
            title="T",
            body="B",
            data={"key": "value"},
            badge=3,
        )
        assert result["status"] == "sent"


class TestSendMultiChannelNotification:
    """Tests for notification_tasks.send_multi_channel_notification"""

    def _run(self, mock_self, *args, **kwargs):
        return send_multi_channel_notification.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_send_multi_channel_all_channels
    # ------------------------------------------------------------------
    def test_send_multi_channel_all_channels(self):
        mock_self = make_mock_self()

        with patch("app.tasks.notification_tasks._create_in_app_notification") as mock_inapp, \
             patch("app.tasks.notification_tasks.send_email") as mock_email_task, \
             patch("app.tasks.notification_tasks.send_sms") as mock_sms_task, \
             patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_email_task.delay = Mock()
            mock_sms_task.delay = Mock()
            mock_push_task.delay = Mock()

            result = self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="Alert",
                message="Check your booking",
                channels=["email", "sms", "push"],
                email="user@example.com",
                phone="+1234567890",
            )

        mock_inapp.assert_called_once()
        mock_email_task.delay.assert_called_once()
        mock_sms_task.delay.assert_called_once()
        mock_push_task.delay.assert_called_once()
        assert result["in_app"] == "created"
        assert result["email"] == "queued"
        assert result["sms"] == "queued"
        assert result["push"] == "queued"

    # ------------------------------------------------------------------
    # test_send_multi_channel_push_only_default
    # ------------------------------------------------------------------
    def test_send_multi_channel_push_only_default(self):
        """When channels=None the default is ['push']."""
        mock_self = make_mock_self()

        with patch("app.tasks.notification_tasks._create_in_app_notification"), \
             patch("app.tasks.notification_tasks.send_email") as mock_email_task, \
             patch("app.tasks.notification_tasks.send_sms") as mock_sms_task, \
             patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_email_task.delay = Mock()
            mock_sms_task.delay = Mock()
            mock_push_task.delay = Mock()

            result = self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="T",
                message="M",
            )

        mock_email_task.delay.assert_not_called()
        mock_sms_task.delay.assert_not_called()
        mock_push_task.delay.assert_called_once()
        assert "push" in result

    # ------------------------------------------------------------------
    # test_send_multi_channel_email_no_address
    # ------------------------------------------------------------------
    def test_send_multi_channel_email_no_address(self):
        """email channel requested but email=None: email task should NOT be dispatched."""
        mock_self = make_mock_self()

        with patch("app.tasks.notification_tasks._create_in_app_notification"), \
             patch("app.tasks.notification_tasks.send_email") as mock_email_task, \
             patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_email_task.delay = Mock()
            mock_push_task.delay = Mock()

            result = self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="T",
                message="M",
                channels=["email"],
                email=None,
            )

        mock_email_task.delay.assert_not_called()
        assert "email" not in result

    # ------------------------------------------------------------------
    # test_send_multi_channel_sms_no_phone
    # ------------------------------------------------------------------
    def test_send_multi_channel_sms_no_phone(self):
        """sms channel requested but phone=None: sms task should NOT be dispatched."""
        mock_self = make_mock_self()

        with patch("app.tasks.notification_tasks._create_in_app_notification"), \
             patch("app.tasks.notification_tasks.send_sms") as mock_sms_task, \
             patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_sms_task.delay = Mock()
            mock_push_task.delay = Mock()

            result = self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="T",
                message="M",
                channels=["sms"],
                phone=None,
            )

        mock_sms_task.delay.assert_not_called()
        assert "sms" not in result

    # ------------------------------------------------------------------
    # test_send_multi_channel_in_app_failure_continues
    # ------------------------------------------------------------------
    def test_send_multi_channel_in_app_failure_continues(self):
        """If _create_in_app_notification raises, the task should continue and dispatch push."""
        mock_self = make_mock_self()

        with patch(
            "app.tasks.notification_tasks._create_in_app_notification",
            side_effect=RuntimeError("DB error"),
        ), patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_push_task.delay = Mock()

            result = self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="T",
                message="M",
                channels=["push"],
            )

        assert "failed" in result["in_app"]
        mock_push_task.delay.assert_called_once()

    # ------------------------------------------------------------------
    # test_send_multi_channel_with_template
    # ------------------------------------------------------------------
    def test_send_multi_channel_with_template(self):
        mock_self = make_mock_self()

        with patch("app.tasks.notification_tasks._create_in_app_notification"), \
             patch("app.tasks.notification_tasks._build_email_html", return_value="<html>t</html>") as mock_build, \
             patch("app.tasks.notification_tasks.send_email") as mock_email_task, \
             patch("app.tasks.notification_tasks.send_push_notification") as mock_push_task:

            mock_email_task.delay = Mock()
            mock_push_task.delay = Mock()

            self._run(
                mock_self,
                user_id=FAKE_USER_ID,
                title="Welcome",
                message="Hello",
                channels=["email"],
                email="u@example.com",
                template_name="welcome",
                template_vars={"name": "Alice"},
            )

        mock_build.assert_called_once_with(
            "Welcome", "Hello", None,
            template_name="welcome",
            template_vars={"name": "Alice"},
        )


class TestBuildEmailHtml:
    """Tests for notification_tasks._build_email_html"""

    # ------------------------------------------------------------------
    # test_build_email_html_no_action
    # ------------------------------------------------------------------
    def test_build_email_html_no_action(self):
        html = _build_email_html("Subject", "Body message")
        assert "Subject" in html
        assert "Body message" in html
        assert "View Details" not in html

    # ------------------------------------------------------------------
    # test_build_email_html_with_action
    # ------------------------------------------------------------------
    def test_build_email_html_with_action(self):
        html = _build_email_html("Subject", "Body", action_url="https://example.com/view")
        assert "View Details" in html
        assert "https://example.com/view" in html

    # ------------------------------------------------------------------
    # test_build_email_html_with_template
    # ------------------------------------------------------------------
    def test_build_email_html_with_template(self):
        with patch("app.templates.render_template", return_value="<html>rendered</html>") as mock_rt:
            html = _build_email_html(
                "T", "M",
                template_name="welcome",
                template_vars={"user": "Alice"},
            )
        assert html == "<html>rendered</html>"
        mock_rt.assert_called_once()

    # ------------------------------------------------------------------
    # test_build_email_html_template_not_found_falls_back
    # ------------------------------------------------------------------
    def test_build_email_html_template_not_found_falls_back(self):
        with patch("app.templates.render_template", side_effect=FileNotFoundError("no template")):
            html = _build_email_html("Fallback Title", "Fallback body", template_name="missing")
        # Should fall back to inline HTML
        assert "Fallback Title" in html
        assert "Fallback body" in html

    # ------------------------------------------------------------------
    # test_build_email_html_no_template_name
    # ------------------------------------------------------------------
    def test_build_email_html_no_template_name(self):
        html = _build_email_html("No Template", "Just inline")
        assert "<!DOCTYPE html>" in html
        assert "TravelSaver" in html


class TestCreateInAppNotification:
    """Tests for notification_tasks._create_in_app_notification"""

    # ------------------------------------------------------------------
    # test_create_in_app_notification_success
    # ------------------------------------------------------------------
    def test_create_in_app_notification_success(self):
        mock_session = MagicMock()
        mock_engine = MagicMock()

        with patch("sqlalchemy.create_engine", return_value=mock_engine), \
             patch("sqlalchemy.orm.Session") as mock_session_cls:

            mock_session_cls.return_value.__enter__ = Mock(return_value=mock_session)
            mock_session_cls.return_value.__exit__ = Mock(return_value=False)

            with patch("app.models.notification.Notification") as mock_notif_cls:
                mock_notif = MagicMock()
                mock_notif_cls.return_value = mock_notif

                _create_in_app_notification(
                    user_id=FAKE_USER_ID,
                    title="Test Title",
                    message="Test message",
                    notification_type="info",
                    action_url="https://example.com",
                )

        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_create_in_app_notification_uuid_user_id
    # ------------------------------------------------------------------
    def test_create_in_app_notification_uuid_user_id(self):
        """Passing a UUID object (not string) should also work."""
        mock_session = MagicMock()
        mock_engine = MagicMock()
        user_uuid = uuid.uuid4()

        with patch("sqlalchemy.create_engine", return_value=mock_engine), \
             patch("sqlalchemy.orm.Session") as mock_session_cls:

            mock_session_cls.return_value.__enter__ = Mock(return_value=mock_session)
            mock_session_cls.return_value.__exit__ = Mock(return_value=False)

            with patch("app.models.notification.Notification"):
                _create_in_app_notification(
                    user_id=user_uuid,
                    title="T",
                    message="M",
                    notification_type="booking",
                )

        mock_engine.dispose.assert_called_once()


# ============================================================================
# analytics_tasks tests
# ============================================================================

ANALYTICS_PATCH = "app.tasks.analytics_tasks._get_sync_session"


class TestAggregateDailyMetrics:
    """Tests for analytics_tasks.aggregate_daily_metrics"""

    def _run(self, mock_self, mock_engine, mock_session, **kwargs):
        with patch(ANALYTICS_PATCH, return_value=(mock_engine, mock_session)):
            return aggregate_daily_metrics.__wrapped__.__func__(mock_self, **kwargs)

    # ------------------------------------------------------------------
    # test_aggregate_daily_metrics_with_date
    # ------------------------------------------------------------------
    def test_aggregate_daily_metrics_with_date(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        # Scalar calls return simple ints/floats
        mock_session.query.return_value.filter.return_value.scalar.return_value = 5

        result = self._run(mock_self, mock_engine, mock_session, date_str="2024-01-15")

        assert result["date"] == "2024-01-15"
        mock_session.add.assert_called_once()
        mock_session.commit.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_aggregate_daily_metrics_no_date
    # ------------------------------------------------------------------
    def test_aggregate_daily_metrics_no_date(self):
        """date_str=None should default to yesterday."""
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.query.return_value.filter.return_value.scalar.return_value = 0

        result = self._run(mock_self, mock_engine, mock_session)

        # date key should be present and formatted as YYYY-MM-DD
        assert "date" in result
        assert len(result["date"]) == 10  # YYYY-MM-DD

    # ------------------------------------------------------------------
    # test_aggregate_daily_metrics_exception_retries
    # ------------------------------------------------------------------
    def test_aggregate_daily_metrics_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.query.side_effect = RuntimeError("DB failure")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session, date_str="2024-01-15")

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_aggregate_daily_metrics_metrics_keys
    # ------------------------------------------------------------------
    def test_aggregate_daily_metrics_metrics_keys(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.query.return_value.filter.return_value.scalar.return_value = 3

        result = self._run(mock_self, mock_engine, mock_session, date_str="2024-06-01")

        for key in ("date", "new_users", "active_users", "bookings_count", "total_revenue",
                    "total_deposits", "generated_at"):
            assert key in result


class TestGenerateAiInsights:
    """Tests for analytics_tasks.generate_ai_insights"""

    def _run(self, mock_self, mock_engine, mock_session, **kwargs):
        with patch(ANALYTICS_PATCH, return_value=(mock_engine, mock_session)):
            return generate_ai_insights.__wrapped__.__func__(mock_self, **kwargs)

    def _make_session_with_scalars(self, *values):
        """Return a session whose consecutive scalar() calls return *values* in order."""
        mock_engine, mock_session = make_mock_db()
        scalar_mock = mock_session.query.return_value.filter.return_value.scalar
        scalar_mock.side_effect = list(values)
        return mock_engine, mock_session

    # ------------------------------------------------------------------
    # test_generate_ai_insights_booking_growth
    # ------------------------------------------------------------------
    def test_generate_ai_insights_booking_growth(self):
        """prev=10, recent=20 => 100% growth => booking_trend insight created."""
        mock_self = make_mock_self()
        # scalar call order: recent_bookings, prev_bookings, new_users, prev_new_users,
        #                    total_goals, completed_goals
        mock_engine, mock_session = self._make_session_with_scalars(20, 10, 5, 5, 0, 0)

        result = self._run(mock_self, mock_engine, mock_session, days=7)

        assert "booking_trend" in result["insights_created"]
        mock_session.commit.assert_called_once()
        mock_session.close.assert_called_once()

    # ------------------------------------------------------------------
    # test_generate_ai_insights_no_booking_growth
    # ------------------------------------------------------------------
    def test_generate_ai_insights_no_booking_growth(self):
        """prev=10, recent=10 => 0% change => no booking insight."""
        mock_self = make_mock_self()
        mock_engine, mock_session = self._make_session_with_scalars(10, 10, 5, 5, 0, 0)

        result = self._run(mock_self, mock_engine, mock_session)

        assert "booking_trend" not in result["insights_created"]

    # ------------------------------------------------------------------
    # test_generate_ai_insights_user_growth
    # ------------------------------------------------------------------
    def test_generate_ai_insights_user_growth(self):
        """User registrations >15% change triggers a user_growth insight."""
        mock_self = make_mock_self()
        # bookings: no change; users: prev=10 recent=20 => 100% growth
        mock_engine, mock_session = self._make_session_with_scalars(10, 10, 20, 10, 0, 0)

        result = self._run(mock_self, mock_engine, mock_session)

        assert "user_growth" in result["insights_created"]

    # ------------------------------------------------------------------
    # test_generate_ai_insights_low_savings_completion
    # ------------------------------------------------------------------
    def test_generate_ai_insights_low_savings_completion(self):
        """total_goals=10, completed=1 => 10% rate => savings_completion insight."""
        mock_self = make_mock_self()
        # bookings: no change; users: no change; goals: 10 total, 1 completed
        mock_engine, mock_session = self._make_session_with_scalars(10, 10, 5, 5, 10, 1)

        result = self._run(mock_self, mock_engine, mock_session)

        assert "savings_completion" in result["insights_created"]

    # ------------------------------------------------------------------
    # test_generate_ai_insights_goals_threshold_not_met
    # ------------------------------------------------------------------
    def test_generate_ai_insights_goals_threshold_not_met(self):
        """total_goals=3 (<=5) => no savings insight even with 0% completion."""
        mock_self = make_mock_self()
        mock_engine, mock_session = self._make_session_with_scalars(10, 10, 5, 5, 3, 0)

        result = self._run(mock_self, mock_engine, mock_session)

        assert "savings_completion" not in result["insights_created"]

    # ------------------------------------------------------------------
    # test_generate_ai_insights_prev_bookings_zero
    # ------------------------------------------------------------------
    def test_generate_ai_insights_prev_bookings_zero(self):
        """prev_bookings=0, recent>0 => growth=100% => insight created."""
        mock_self = make_mock_self()
        mock_engine, mock_session = self._make_session_with_scalars(5, 0, 0, 0, 0, 0)

        result = self._run(mock_self, mock_engine, mock_session)

        assert "booking_trend" in result["insights_created"]

    # ------------------------------------------------------------------
    # test_generate_ai_insights_exception_retries
    # ------------------------------------------------------------------
    def test_generate_ai_insights_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.query.side_effect = RuntimeError("query failed")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session)

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()


class TestAggregateDestinationPopularity:
    """Tests for analytics_tasks.aggregate_destination_popularity"""

    def _run(self, mock_self, mock_engine, mock_session, **kwargs):
        with patch(ANALYTICS_PATCH, return_value=(mock_engine, mock_session)):
            return aggregate_destination_popularity.__wrapped__.__func__(mock_self, **kwargs)

    # ------------------------------------------------------------------
    # test_aggregate_destination_popularity_no_destinations
    # ------------------------------------------------------------------
    def test_aggregate_destination_popularity_no_destinations(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        # query(Destination).filter(...).all() returns []
        mock_session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(mock_self, mock_engine, mock_session)

        assert result["status"] == "completed"
        assert result["destinations_updated"] == 0
        mock_session.commit.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_aggregate_destination_popularity_updates_scores
    # ------------------------------------------------------------------
    def test_aggregate_destination_popularity_updates_scores(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        dest1 = MagicMock()
        dest1.id = uuid.uuid4()
        dest1.review_count = 10
        dest1.popularity_score = 0

        dest2 = MagicMock()
        dest2.id = uuid.uuid4()
        dest2.review_count = 5
        dest2.popularity_score = 0

        mock_session.query.return_value.filter.return_value.all.return_value = [dest1, dest2]
        # booking_count and view_count scalars
        mock_session.query.return_value.filter.return_value.scalar.return_value = 2

        result = self._run(mock_self, mock_engine, mock_session, days=30)

        assert result["status"] == "completed"
        assert result["destinations_updated"] == 2
        # Scores should have been set (any numeric value)
        assert isinstance(dest1.popularity_score, (int, float))
        assert isinstance(dest2.popularity_score, (int, float))

    # ------------------------------------------------------------------
    # test_aggregate_destination_popularity_exception_retries
    # ------------------------------------------------------------------
    def test_aggregate_destination_popularity_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.query.side_effect = RuntimeError("db error")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session)

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()


class TestTrackEvent:
    """Tests for analytics_tasks.track_event"""

    def _run(self, mock_self, mock_engine, mock_session, **kwargs):
        with patch(ANALYTICS_PATCH, return_value=(mock_engine, mock_session)):
            return track_event.__wrapped__.__func__(mock_self, **kwargs)

    # ------------------------------------------------------------------
    # test_track_event_success
    # ------------------------------------------------------------------
    def test_track_event_success(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        result = self._run(mock_self, mock_engine, mock_session, event_type="page_view")

        assert result["status"] == "tracked"
        assert result["event_type"] == "page_view"
        mock_session.add.assert_called_once()
        mock_session.commit.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_track_event_with_metadata
    # ------------------------------------------------------------------
    def test_track_event_with_metadata(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        meta = {"page": "/home", "duration_ms": 1200}

        result = self._run(
            mock_self, mock_engine, mock_session,
            event_type="page_view",
            user_id=FAKE_USER_ID,
            metadata=meta,
        )

        # session.add was called with an AnalyticsEvent; result confirms tracking
        mock_session.add.assert_called_once()
        assert result["status"] == "tracked"

    # ------------------------------------------------------------------
    # test_track_event_no_metadata
    # ------------------------------------------------------------------
    def test_track_event_no_metadata(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        result = self._run(mock_self, mock_engine, mock_session, event_type="search")
        # No metadata => event still tracked successfully
        assert result["status"] == "tracked"
        assert result["event_type"] == "search"

    # ------------------------------------------------------------------
    # test_track_event_all_optional_fields
    # ------------------------------------------------------------------
    def test_track_event_all_optional_fields(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        result = self._run(
            mock_self, mock_engine, mock_session,
            event_type="search",
            user_id=FAKE_USER_ID,
            session_id="sess-abc",
            page_url="/search",
            referrer="https://google.com",
            device_type="mobile",
            browser="Chrome",
            country="KE",
            city="Nairobi",
            metadata={"q": "safari"},
        )

        assert result["status"] == "tracked"
        assert result["event_type"] == "search"

    # ------------------------------------------------------------------
    # test_track_event_exception_retries
    # ------------------------------------------------------------------
    def test_track_event_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.add.side_effect = RuntimeError("insert error")

        with patch("app.models.analytics.AnalyticsEvent"):
            with pytest.raises(Exception, match="celery_retry"):
                self._run(mock_self, mock_engine, mock_session, event_type="page_view")

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()


# ============================================================================
# booking_tasks tests
# ============================================================================

BOOKING_PATCH = "app.tasks.booking_tasks._get_sync_session"


class TestProcessBookingConfirmation:
    """Tests for booking_tasks.process_booking_confirmation"""

    def _run(self, mock_self, *args, **kwargs):
        return process_booking_confirmation.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_process_booking_confirmation_dispatches_subtasks
    # ------------------------------------------------------------------
    def test_process_booking_confirmation_dispatches_subtasks(self):
        mock_self = make_mock_self()

        with patch("app.tasks.booking_tasks.send_booking_confirmation_email") as mock_email, \
             patch("app.tasks.booking_tasks.calculate_booking_rewards") as mock_rewards, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_analytics, \
             patch("app.tasks.booking_tasks.estimate_carbon_footprint") as mock_carbon:

            mock_email.delay = Mock()
            mock_rewards.delay = Mock()
            mock_analytics.delay = Mock()
            mock_carbon.delay = Mock()

            result = self._run(mock_self, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "dispatched"
        assert result["booking_id"] == FAKE_BOOKING_ID
        mock_email.delay.assert_called_once_with(FAKE_BOOKING_ID, FAKE_USER_ID)
        mock_rewards.delay.assert_called_once_with(FAKE_BOOKING_ID, FAKE_USER_ID)
        mock_analytics.delay.assert_called_once_with(FAKE_BOOKING_ID, FAKE_USER_ID, "booking_complete")
        mock_carbon.delay.assert_called_once_with(FAKE_BOOKING_ID, FAKE_USER_ID)


class TestSendBookingConfirmationEmail:
    """Tests for booking_tasks.send_booking_confirmation_email"""

    def _run(self, mock_self, mock_engine, mock_session, *args, **kwargs):
        with patch(BOOKING_PATCH, return_value=(mock_engine, mock_session)):
            return send_booking_confirmation_email.__wrapped__.__func__(mock_self, *args, **kwargs)

    def _make_booking(self, booking_id: str) -> MagicMock:
        booking = MagicMock()
        booking.booking_reference = "REF-001"
        booking.booking_type = MagicMock()
        booking.booking_type.value = "trip"
        booking.total_amount = 1500.00
        booking.currency = "USD"
        booking.start_date = datetime(2024, 6, 1, tzinfo=timezone.utc)
        booking.end_date = datetime(2024, 6, 7, tzinfo=timezone.utc)
        booking.travelers_count = 2
        return booking

    def _make_user(self) -> MagicMock:
        user = MagicMock()
        user.email = "traveler@example.com"
        user.first_name = "Alice"
        return user

    # ------------------------------------------------------------------
    # test_send_booking_confirmation_email_success
    # ------------------------------------------------------------------
    def test_send_booking_confirmation_email_success(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(FAKE_BOOKING_ID)
        user = self._make_user()
        mock_session.get.side_effect = [booking, user]

        with patch("app.tasks.notification_tasks.send_email") as mock_send_email:
            mock_send_email.delay = Mock()

            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "queued"
        assert result["email"] == "traveler@example.com"
        mock_send_email.delay.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_send_booking_confirmation_email_booking_not_found
    # ------------------------------------------------------------------
    def test_send_booking_confirmation_email_booking_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        # booking = None, user = some user
        mock_session.get.side_effect = [None, self._make_user()]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "not_found"

    # ------------------------------------------------------------------
    # test_send_booking_confirmation_email_user_not_found
    # ------------------------------------------------------------------
    def test_send_booking_confirmation_email_user_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = [self._make_booking(FAKE_BOOKING_ID), None]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "not_found"

    # ------------------------------------------------------------------
    # test_send_booking_confirmation_email_exception_retries
    # ------------------------------------------------------------------
    def test_send_booking_confirmation_email_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = RuntimeError("DB exploded")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        mock_self.retry.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()


class TestCalculateBookingRewards:
    """Tests for booking_tasks.calculate_booking_rewards"""

    def _run(self, mock_self, mock_engine, mock_session, *args, **kwargs):
        with patch(BOOKING_PATCH, return_value=(mock_engine, mock_session)):
            return calculate_booking_rewards.__wrapped__.__func__(mock_self, *args, **kwargs)

    def _make_booking(self, total_amount=1000.0, currency="USD") -> MagicMock:
        booking = MagicMock()
        booking.total_amount = total_amount
        booking.currency = currency
        booking.cashback_earned = 0.0
        booking.points_earned = 0
        return booking

    def _make_profile(self, tier="bronze", cashback=0.0, points=0) -> MagicMock:
        profile = MagicMock()
        profile.tier = tier
        profile.cashback_earned = cashback
        profile.points_balance = points
        return profile

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_bronze_tier
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_bronze_tier(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(total_amount=1000.0)
        profile = self._make_profile(tier="bronze")
        mock_session.get.return_value = booking
        mock_session.query.return_value.filter.return_value.first.return_value = profile

        with patch("app.tasks.notification_tasks.send_push_notification") as mock_push:
            mock_push.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "awarded"
        assert result["cashback"] == pytest.approx(20.0)   # 2% of 1000
        assert result["points"] == 100                      # (1000/10) * 1.0
        assert result["tier"] == "bronze"
        mock_session.commit.assert_called_once()

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_gold_tier
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_gold_tier(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(total_amount=1000.0)
        profile = self._make_profile(tier="gold")
        mock_session.get.return_value = booking
        mock_session.query.return_value.filter.return_value.first.return_value = profile

        with patch("app.tasks.notification_tasks.send_push_notification") as mock_push:
            mock_push.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "awarded"
        assert result["cashback"] == pytest.approx(50.0)   # 5% of 1000
        assert result["points"] == 200                      # (1000/10) * 2.0

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_platinum_tier
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_platinum_tier(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(total_amount=500.0)
        profile = self._make_profile(tier="platinum")
        mock_session.get.return_value = booking
        mock_session.query.return_value.filter.return_value.first.return_value = profile

        with patch("app.tasks.notification_tasks.send_push_notification") as mock_push:
            mock_push.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["cashback"] == pytest.approx(35.0)   # 7% of 500

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_booking_not_found
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_booking_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.return_value = None

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "booking_not_found"

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_profile_not_found
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_profile_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = self._make_booking()
        mock_session.query.return_value.filter.return_value.first.return_value = None

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "profile_not_found"

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_exception_retries
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = RuntimeError("DB error")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_calculate_booking_rewards_cumulates_profile_totals
    # ------------------------------------------------------------------
    def test_calculate_booking_rewards_cumulates_profile_totals(self):
        """Existing profile cashback/points should be incremented, not replaced."""
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(total_amount=1000.0)
        profile = self._make_profile(tier="silver", cashback=50.0, points=200)
        mock_session.get.return_value = booking
        mock_session.query.return_value.filter.return_value.first.return_value = profile

        with patch("app.tasks.notification_tasks.send_push_notification") as mock_push:
            mock_push.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        # silver: 3% cashback => 30, prev=50 => new total should be 80
        assert profile.cashback_earned == pytest.approx(80.0)
        # silver multiplier 1.5 => 150 points, prev=200 => 350
        assert profile.points_balance == 350


class TestTrackBookingAnalytics:
    """Tests for booking_tasks.track_booking_analytics"""

    def _run(self, mock_self, mock_engine, mock_session, *args, **kwargs):
        with patch(BOOKING_PATCH, return_value=(mock_engine, mock_session)):
            return track_booking_analytics.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_track_booking_analytics_success
    # ------------------------------------------------------------------
    def test_track_booking_analytics_success(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        result = self._run(
            mock_self, mock_engine, mock_session,
            FAKE_BOOKING_ID, FAKE_USER_ID, "booking_complete",
        )

        assert result["status"] == "tracked"
        assert result["event"] == "booking_complete"
        assert result["booking_id"] == FAKE_BOOKING_ID
        mock_session.add.assert_called_once()
        mock_session.commit.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_track_booking_analytics_exception_retries
    # ------------------------------------------------------------------
    def test_track_booking_analytics_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.add.side_effect = RuntimeError("insert failed")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(
                mock_self, mock_engine, mock_session,
                FAKE_BOOKING_ID, FAKE_USER_ID, "booking_cancelled",
            )

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()


class TestEstimateCarbonFootprint:
    """Tests for booking_tasks.estimate_carbon_footprint"""

    def _run(self, mock_self, mock_engine, mock_session, *args, **kwargs):
        with patch(BOOKING_PATCH, return_value=(mock_engine, mock_session)):
            return estimate_carbon_footprint.__wrapped__.__func__(mock_self, *args, **kwargs)

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_booking_not_found
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_booking_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.return_value = None

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "booking_not_found"

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_no_sub_bookings
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_no_sub_bookings(self):
        """When no flight/hotel/car sub-bookings exist, totals should be 0."""
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = MagicMock()  # booking found
        mock_session.query.return_value.filter.return_value.first.return_value = None  # no sub

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "estimated"
        assert result["total_co2_kg"] == 0.0
        assert result["flight_co2"] == 0.0
        assert result["hotel_co2"] == 0.0
        assert result["car_co2"] == 0.0

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_with_flight_one_way
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_with_flight_one_way(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = MagicMock()

        flight = MagicMock()
        flight.is_round_trip = False

        # first() calls: flight, then hotel=None, then car=None
        mock_session.query.return_value.filter.return_value.first.side_effect = [
            flight, None, None
        ]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        # 1500km * 0.255 = 382.5
        assert result["flight_co2"] == pytest.approx(382.5)
        assert result["hotel_co2"] == 0.0
        assert result["car_co2"] == 0.0

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_with_round_trip_flight
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_with_round_trip_flight(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = MagicMock()

        flight = MagicMock()
        flight.is_round_trip = True

        mock_session.query.return_value.filter.return_value.first.side_effect = [
            flight, None, None
        ]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        # round trip doubles: 382.5 * 2 = 765.0
        assert result["flight_co2"] == pytest.approx(765.0)

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_with_hotel
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_with_hotel(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = MagicMock()

        hotel = MagicMock()
        hotel.nights = 3

        mock_session.query.return_value.filter.return_value.first.side_effect = [
            None, hotel, None
        ]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        # 3 nights * 31 kg = 93.0
        assert result["hotel_co2"] == pytest.approx(93.0)

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_with_car
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_with_car(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        mock_session.get.return_value = MagicMock()

        car = MagicMock()
        car.total_days = 5

        mock_session.query.return_value.filter.return_value.first.side_effect = [
            None, None, car
        ]

        result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        # 5 days * 100 km/day * 0.21 = 105.0
        assert result["car_co2"] == pytest.approx(105.0)

    # ------------------------------------------------------------------
    # test_estimate_carbon_footprint_exception_retries
    # ------------------------------------------------------------------
    def test_estimate_carbon_footprint_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = RuntimeError("query error")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()


class TestProcessBookingCancellation:
    """Tests for booking_tasks.process_booking_cancellation"""

    def _run(self, mock_self, mock_engine, mock_session, *args, **kwargs):
        with patch(BOOKING_PATCH, return_value=(mock_engine, mock_session)):
            return process_booking_cancellation.__wrapped__.__func__(mock_self, *args, **kwargs)

    def _make_booking(self, cashback=50.0, points=500, ref="REF-001") -> MagicMock:
        booking = MagicMock()
        booking.booking_reference = ref
        booking.cashback_earned = cashback
        booking.points_earned = points
        return booking

    def _make_user(self, email="user@example.com") -> MagicMock:
        user = MagicMock()
        user.email = email
        return user

    def _make_profile(self, cashback=100.0, points=1000) -> MagicMock:
        profile = MagicMock()
        profile.cashback_earned = cashback
        profile.points_balance = points
        return profile

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_not_found
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_not_found(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = [None, None]

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "error"
        assert result["reason"] == "not_found"

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_reverses_rewards
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_reverses_rewards(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(cashback=50.0, points=500)
        user = self._make_user()
        profile = self._make_profile(cashback=100.0, points=1000)

        mock_session.get.side_effect = [booking, user]
        mock_session.query.return_value.filter.return_value.first.return_value = profile

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "processed"
        # Profile should have rewards reversed
        assert profile.cashback_earned == pytest.approx(50.0)   # 100 - 50
        assert profile.points_balance == 500                      # 1000 - 500
        # Booking rewards should be zeroed
        assert booking.cashback_earned == 0
        assert booking.points_earned == 0
        mock_session.commit.assert_called_once()

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_no_rewards
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_no_rewards(self):
        """cashback_earned=0 should skip reward reversal and profile query."""
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(cashback=0.0, points=0)
        user = self._make_user()

        mock_session.get.side_effect = [booking, user]

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            result = self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        assert result["status"] == "processed"
        # commit should NOT have been called (no reward reversal)
        mock_session.commit.assert_not_called()

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_sends_notification
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_sends_notification(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(cashback=0.0, points=0)
        user = self._make_user(email="cancel@example.com")

        mock_session.get.side_effect = [booking, user]

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID, reason="User requested")

        mock_notif.delay.assert_called_once()
        call_kwargs = mock_notif.delay.call_args[1]
        assert call_kwargs["email"] == "cancel@example.com"
        assert "Reason: User requested" in call_kwargs["message"]

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_tracks_analytics
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_tracks_analytics(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(cashback=0.0, points=0)
        user = self._make_user()

        mock_session.get.side_effect = [booking, user]

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        mock_track.delay.assert_called_once_with(FAKE_BOOKING_ID, FAKE_USER_ID, "booking_cancelled")

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_exception_retries
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_exception_retries(self):
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()
        mock_session.get.side_effect = RuntimeError("failure")

        with pytest.raises(Exception, match="celery_retry"):
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID)

        mock_self.retry.assert_called_once()
        mock_session.rollback.assert_called_once()
        mock_session.close.assert_called_once()
        mock_engine.dispose.assert_called_once()

    # ------------------------------------------------------------------
    # test_process_booking_cancellation_no_reason
    # ------------------------------------------------------------------
    def test_process_booking_cancellation_no_reason(self):
        """Empty reason string should produce the support contact message."""
        mock_self = make_mock_self()
        mock_engine, mock_session = make_mock_db()

        booking = self._make_booking(cashback=0.0, points=0)
        user = self._make_user()
        mock_session.get.side_effect = [booking, user]

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif, \
             patch("app.tasks.booking_tasks.track_booking_analytics") as mock_track:

            mock_notif.delay = Mock()
            mock_track.delay = Mock()
            self._run(mock_self, mock_engine, mock_session, FAKE_BOOKING_ID, FAKE_USER_ID, reason="")

        call_kwargs = mock_notif.delay.call_args[1]
        assert "contact support" in call_kwargs["message"]
