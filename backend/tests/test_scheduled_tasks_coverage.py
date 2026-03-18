"""
Comprehensive tests for app/tasks/scheduled_tasks.py.

All tasks use _get_sync_session() internally; we patch it at the module level
so no real DB or Celery worker is required.

For `bind=True` Celery tasks with no extra args we use `task.run()` which calls
the underlying function with the real Task instance as `self`.  For error/retry
tests we also patch `task.retry` to avoid hitting the actual broker.
"""

from unittest.mock import patch, MagicMock, Mock, call
import pytest
import uuid
from datetime import datetime, timezone, timedelta

import app.tasks.scheduled_tasks as _mod  # noqa – ensure module is loaded

MODULE = "app.tasks.scheduled_tasks"


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def make_session():
    session = MagicMock()
    session.query.return_value.filter.return_value.all.return_value = []
    session.query.return_value.filter.return_value.scalar.return_value = 0
    session.query.return_value.filter.return_value.first.return_value = None
    session.query.return_value.filter.return_value.delete.return_value = 0
    session.query.return_value.all.return_value = []
    session.get.return_value = None
    return MagicMock(), session  # (engine, session)


def make_goal(interest_rate=5.0, current_amount=10_000.0, target_amount=50_000.0,
              currency="KES", interest_earned=0.0):
    goal = MagicMock()
    goal.id = uuid.uuid4()
    goal.interest_rate = interest_rate
    goal.current_amount = current_amount
    goal.target_amount = target_amount
    goal.currency = currency
    goal.interest_earned = interest_earned
    goal.is_completed = False
    goal.completed_at = None
    return goal


# ---------------------------------------------------------------------------
# calculate_savings_interest
# ---------------------------------------------------------------------------

class TestCalculateSavingsInterest:
    from app.tasks.scheduled_tasks import calculate_savings_interest as _task

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import calculate_savings_interest
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return calculate_savings_interest.run()

    def test_no_goals_returns_completed_status(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result["status"] == "completed"
        assert result["goals_processed"] == 0
        assert result["total_interest"] == 0.0

    def test_return_keys(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        for key in ("status", "goals_processed", "total_interest"):
            assert key in result

    def test_session_committed_on_success(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.commit.assert_called_once()

    def test_session_closed_on_success(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.close.assert_called_once()

    def test_engine_disposed_on_success(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        engine.dispose.assert_called_once()

    def test_processes_single_goal(self):
        engine, session = make_session()
        goal = make_goal(interest_rate=5.0, current_amount=10_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]

        result = self._run(session, engine)

        assert result["goals_processed"] == 1
        # daily_rate = 5 / 100 / 365 ≈ 0.0137% → interest ≈ 1.37
        assert result["total_interest"] > 0

    def test_transaction_created_for_goal(self):
        engine, session = make_session()
        goal = make_goal()
        session.query.return_value.filter.return_value.all.return_value = [goal]

        self._run(session, engine)

        session.add.assert_called_once()

    def test_interest_below_minimum_skipped(self):
        """Interest < 0.01 should be skipped (no transaction, goals_processed stays 0)."""
        engine, session = make_session()
        # 0.001% annual on 1.0 → far below 0.01
        goal = make_goal(interest_rate=0.001, current_amount=1.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]

        result = self._run(session, engine)

        assert result["goals_processed"] == 0
        session.add.assert_not_called()

    def test_goal_completed_when_target_reached(self):
        engine, session = make_session()
        # current=49_999, rate=36.5% → daily≈50; current+50 >= 50_000
        goal = make_goal(interest_rate=36.5, current_amount=49_999.0, target_amount=50_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]

        self._run(session, engine)

        assert goal.is_completed is True
        assert goal.completed_at is not None

    def test_goal_not_completed_below_target(self):
        engine, session = make_session()
        goal = make_goal(interest_rate=5.0, current_amount=1_000.0, target_amount=100_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]

        self._run(session, engine)

        assert goal.is_completed is False

    def test_multiple_goals_processed(self):
        engine, session = make_session()
        goals = [make_goal(interest_rate=5.0, current_amount=10_000.0) for _ in range(3)]
        session.query.return_value.filter.return_value.all.return_value = goals

        result = self._run(session, engine)

        assert result["goals_processed"] == 3
        assert session.add.call_count == 3

    def test_interest_accumulated(self):
        engine, session = make_session()
        goal = make_goal(interest_rate=36.5, current_amount=10_000.0, interest_earned=100.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]

        self._run(session, engine)

        # interest_earned should have increased
        assert goal.interest_earned > 100.0

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("DB error")

        from app.tasks.scheduled_tasks import calculate_savings_interest
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(calculate_savings_interest, "retry",
                          side_effect=Exception("retry_called")) as mock_retry:
            with pytest.raises(Exception, match="retry_called"):
                calculate_savings_interest.run()

        mock_retry.assert_called_once()
        session.rollback.assert_called_once()

    def test_exception_closes_session(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("DB error")

        from app.tasks.scheduled_tasks import calculate_savings_interest
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(calculate_savings_interest, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception):
                calculate_savings_interest.run()

        session.close.assert_called_once()
        engine.dispose.assert_called_once()


# ---------------------------------------------------------------------------
# process_recurring_payments
# ---------------------------------------------------------------------------

class TestProcessRecurringPayments:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import process_recurring_payments
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return process_recurring_payments.run()

    def test_no_payments_returns_completed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result["status"] == "completed"
        assert result["processed"] == 0
        assert result["failed"] == 0

    def test_payment_with_no_wallet_fails(self):
        engine, session = make_session()

        payment = MagicMock()
        payment.id = uuid.uuid4()
        payment.user_id = uuid.uuid4()
        payment.amount = 1000.0
        payment.frequency = "monthly"
        payment.description = "Test payment"

        session.query.return_value.filter.return_value.all.return_value = [payment]
        # wallet query returns None
        session.query.return_value.filter.return_value.first.return_value = None

        result = self._run(session, engine)

        assert result["failed"] == 1
        assert result["processed"] == 0

    def test_payment_insufficient_balance_fails(self):
        engine, session = make_session()

        payment = MagicMock()
        payment.id = uuid.uuid4()
        payment.user_id = uuid.uuid4()
        payment.amount = 5000.0
        payment.frequency = "daily"
        payment.description = "Daily payment"

        wallet = MagicMock()
        wallet.balance = 100.0
        wallet.is_active = True
        wallet.is_frozen = False

        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["failed"] == 1

    def test_successful_payment_deducts_wallet(self):
        engine, session = make_session()

        payment = MagicMock()
        payment.id = uuid.uuid4()
        payment.user_id = uuid.uuid4()
        payment.amount = 500.0
        payment.frequency = "daily"
        payment.description = "Daily saving"

        wallet = MagicMock()
        wallet.balance = 10_000.0
        wallet.total_spent = 0.0
        wallet.id = uuid.uuid4()
        wallet.currency = "KES"
        wallet.is_active = True
        wallet.is_frozen = False

        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        result = self._run(session, engine)

        assert result["processed"] == 1
        session.add.assert_called()

    def test_session_committed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.commit.assert_called_once()
        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_exception_retries(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        from app.tasks.scheduled_tasks import process_recurring_payments
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(process_recurring_payments, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                process_recurring_payments.run()

        session.rollback.assert_called_once()


# ---------------------------------------------------------------------------
# generate_daily_report
# ---------------------------------------------------------------------------

class TestGenerateDailyReport:

    def test_returns_triggered_status(self):
        from app.tasks.scheduled_tasks import generate_daily_report
        with patch("app.tasks.analytics_tasks.aggregate_daily_metrics") as mock_task:
            mock_task.delay = Mock()
            result = generate_daily_report.run()

        assert result["status"] == "triggered"
        assert "date" in result

    def test_triggers_aggregate_daily_metrics(self):
        from app.tasks.scheduled_tasks import generate_daily_report
        with patch("app.tasks.analytics_tasks.aggregate_daily_metrics") as mock_task:
            mock_task.delay = Mock()
            generate_daily_report.run()

        mock_task.delay.assert_called_once()


# ---------------------------------------------------------------------------
# generate_weekly_report
# ---------------------------------------------------------------------------

class TestGenerateWeeklyReport:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import generate_weekly_report
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("app.tasks.analytics_tasks.generate_ai_insights") as mock_insights:
            mock_insights.delay = Mock()
            return generate_weekly_report.run()

    def test_returns_weekly_data_keys(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.scalar.return_value = 5

        result = self._run(session, engine)

        for key in ("week_start", "week_end", "new_users", "total_bookings",
                    "total_revenue", "total_deposits"):
            assert key in result

    def test_creates_data_report(self):
        engine, session = make_session()

        self._run(session, engine)

        session.add.assert_called_once()
        session.commit.assert_called_once()

    def test_triggers_ai_insights(self):
        engine, session = make_session()
        from app.tasks.scheduled_tasks import generate_weekly_report

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("app.tasks.analytics_tasks.generate_ai_insights") as mock_insights:
            mock_insights.delay = Mock()
            generate_weekly_report.run()

        mock_insights.delay.assert_called_once_with(days=7)

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("query error")

        from app.tasks.scheduled_tasks import generate_weekly_report
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(generate_weekly_report, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                generate_weekly_report.run()

        session.rollback.assert_called_once()


# ---------------------------------------------------------------------------
# cleanup_expired_data
# ---------------------------------------------------------------------------

class TestCleanupExpiredData:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import cleanup_expired_data
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return cleanup_expired_data.run()

    def test_returns_completed_status(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.delete.return_value = 0
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result["status"] == "completed"
        assert "cleaned" in result

    def test_cleaned_dict_has_expected_keys(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.delete.return_value = 5
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        cleaned = result["cleaned"]
        assert "old_read_notifications" in cleaned
        assert "closed_stale_chats" in cleaned
        assert "deactivated_rewards" in cleaned

    def test_commits_and_closes(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.delete.return_value = 0
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.commit.assert_called_once()
        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_stale_chats_closed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.delete.return_value = 0

        chat = MagicMock()
        chat.status = "active"
        chat.ended_at = None

        # Notifications delete returns 2, chat sessions returns [chat], rewards returns []
        session.query.return_value.filter.return_value.all.side_effect = [[chat], []]

        self._run(session, engine)

        assert chat.status == "closed"
        assert chat.ended_at is not None

    def test_expired_rewards_deactivated(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.delete.return_value = 0

        reward = MagicMock()
        reward.is_active = True

        # First all() call = stale chats (empty), second = expired rewards
        session.query.return_value.filter.return_value.all.side_effect = [[], [reward]]

        self._run(session, engine)

        assert reward.is_active is False

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        from app.tasks.scheduled_tasks import cleanup_expired_data
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(cleanup_expired_data, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                cleanup_expired_data.run()

        session.rollback.assert_called_once()


# ---------------------------------------------------------------------------
# update_exchange_rates
# ---------------------------------------------------------------------------

class TestUpdateExchangeRates:

    def _run(self, session, engine=None, rates=None):
        from app.tasks.scheduled_tasks import update_exchange_rates
        if engine is None:
            engine = MagicMock()
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"rates": rates or {"KES": 130.5, "EUR": 0.92}}

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            return update_exchange_rates.run()

    def test_api_unavailable_returns_skipped(self):
        from app.tasks.scheduled_tasks import update_exchange_rates
        engine, session = make_session()

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_ctx.get.side_effect = RuntimeError("network error")
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            result = update_exchange_rates.run()

        assert result["status"] == "skipped"

    def test_new_rate_created(self):
        engine, session = make_session()
        # No existing rate
        session.query.return_value.filter.return_value.first.return_value = None

        result = self._run(session, engine, rates={"KES": 130.5})

        assert result["status"] == "completed"
        assert result["updated"] >= 1
        session.add.assert_called()

    def test_existing_rate_updated(self):
        engine, session = make_session()
        existing_rate = MagicMock()
        session.query.return_value.filter.return_value.first.return_value = existing_rate

        self._run(session, engine, rates={"KES": 130.5})

        assert existing_rate.rate == 130.5

    def test_commits_and_closes(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.first.return_value = None

        self._run(session, engine)

        session.commit.assert_called()
        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_unknown_currency_skipped(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.first.return_value = None

        # "XYZ" is not in target_currencies list
        result = self._run(session, engine, rates={"XYZ": 999.0})

        assert result["updated"] == 0


# ---------------------------------------------------------------------------
# check_price_alerts
# ---------------------------------------------------------------------------

class TestCheckPriceAlerts:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import check_price_alerts
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return check_price_alerts.run()

    def test_no_alerts_returns_completed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result["status"] == "completed"
        assert result["checked"] == 0
        assert result["triggered"] == 0

    def test_alert_triggered_when_price_below_target(self):
        engine, session = make_session()

        alert = MagicMock()
        alert.destination_id = uuid.uuid4()
        alert.user_id = uuid.uuid4()
        alert.target_price = 10_000.0
        alert.is_triggered = False

        dest = MagicMock()
        dest.name = "Mombasa Beach"
        dest.price_from = 8_000.0  # below target
        dest.currency = "KES"
        dest.slug = "mombasa-beach"

        session.query.return_value.filter.return_value.all.return_value = [alert]
        session.get.return_value = dest

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["triggered"] == 1
        assert alert.is_triggered is True
        mock_notif.delay.assert_called_once()

    def test_alert_not_triggered_when_price_above_target(self):
        engine, session = make_session()

        alert = MagicMock()
        alert.destination_id = uuid.uuid4()
        alert.is_triggered = False
        alert.target_price = 5_000.0

        dest = MagicMock()
        dest.price_from = 15_000.0  # above target

        session.query.return_value.filter.return_value.all.return_value = [alert]
        session.get.return_value = dest

        result = self._run(session, engine)

        assert result["triggered"] == 0
        assert alert.is_triggered is False

    def test_alert_with_missing_destination_skipped(self):
        engine, session = make_session()

        alert = MagicMock()
        alert.destination_id = uuid.uuid4()
        session.query.return_value.filter.return_value.all.return_value = [alert]
        session.get.return_value = None

        result = self._run(session, engine)

        assert result["triggered"] == 0

    def test_commits_and_closes(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.commit.assert_called_once()
        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        from app.tasks.scheduled_tasks import check_price_alerts
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(check_price_alerts, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                check_price_alerts.run()

        session.rollback.assert_called_once()


# ---------------------------------------------------------------------------
# process_auto_save_deposits
# ---------------------------------------------------------------------------

class TestProcessAutoSaveDeposits:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import process_auto_save_deposits
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return process_auto_save_deposits.run()

    def test_no_goals_returns_completed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result["status"] == "completed"

    def test_commits_and_closes(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.commit.assert_called()
        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        from app.tasks.scheduled_tasks import process_auto_save_deposits
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(process_auto_save_deposits, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                process_auto_save_deposits.run()

        session.rollback.assert_called_once()


# ---------------------------------------------------------------------------
# send_savings_goal_reminders
# ---------------------------------------------------------------------------

class TestSendSavingsGoalReminders:

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import send_savings_goal_reminders
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return send_savings_goal_reminders.run()

    def test_no_goals_returns_zero_sent(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        result = self._run(session, engine)

        assert result.get("reminders_sent", 0) == 0

    def test_commits_and_closes(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_exception_triggers_retry(self):
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        from app.tasks.scheduled_tasks import send_savings_goal_reminders
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(send_savings_goal_reminders, "retry",
                          side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                send_savings_goal_reminders.run()


# ---------------------------------------------------------------------------
# update_weather_data
# ---------------------------------------------------------------------------

class TestUpdateWeatherData:

    def _run_no_api_key(self):
        from app.tasks.scheduled_tasks import update_weather_data
        engine, session = make_session()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {}, clear=True):
            return update_weather_data.run(), engine, session

    def test_no_api_key_returns_skipped(self):
        result, _, _ = self._run_no_api_key()
        assert result["status"] == "skipped"

    def test_no_api_key_does_not_call_db(self):
        result, engine, session = self._run_no_api_key()
        session.commit.assert_not_called()

    def test_exception_triggers_retry(self):
        from app.tasks.scheduled_tasks import update_weather_data
        engine, session = make_session()
        session.query.side_effect = RuntimeError("fail")

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {"WEATHER_API_KEY": "fake_key"}), \
             patch("httpx.Client") as mock_client_cls, \
             patch.object(update_weather_data, "retry",
                          side_effect=Exception("retry")):
            mock_ctx = MagicMock()
            mock_ctx.get.side_effect = RuntimeError("api error")
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            with pytest.raises(Exception):
                update_weather_data.run()
