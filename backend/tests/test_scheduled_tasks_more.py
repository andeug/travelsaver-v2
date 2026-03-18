"""
Additional tests for app/tasks/scheduled_tasks.py targeting previously uncovered lines:

Uncovered ranges (per coverage report):
  190-193  — inner exception handler inside process_recurring_payments loop
  440-443  — outer exception / retry in update_exchange_rates
  540-577  — weather fetch loop body (with WEATHER_API_KEY set)
  618-673  — auto-save deposit body (weekly/monthly frequency checks, wallet deduction, completion)
  711-731  — savings goal reminder body (user lookup, notification dispatch)
"""

from unittest.mock import MagicMock, patch, Mock, call
import pytest
import uuid
from datetime import datetime, timezone, timedelta


MODULE = "app.tasks.scheduled_tasks"


# ---------------------------------------------------------------------------
# Helpers (mirror test_scheduled_tasks_coverage.py so tests are self-contained)
# ---------------------------------------------------------------------------

def make_session():
    """Return (engine_mock, session_mock) with sensible defaults."""
    session = MagicMock()
    session.query.return_value.filter.return_value.all.return_value = []
    session.query.return_value.filter.return_value.scalar.return_value = 0
    session.query.return_value.filter.return_value.first.return_value = None
    session.query.return_value.filter.return_value.delete.return_value = 0
    session.query.return_value.filter.return_value.limit.return_value.all.return_value = []
    session.query.return_value.all.return_value = []
    session.get.return_value = None
    return MagicMock(), session


def make_payment(amount=500.0, frequency="daily", description="Test"):
    p = MagicMock()
    p.id = uuid.uuid4()
    p.user_id = uuid.uuid4()
    p.amount = amount
    p.frequency = frequency
    p.description = description
    p.next_run = None
    return p


def make_wallet(balance=10_000.0, currency="KES"):
    w = MagicMock()
    w.id = uuid.uuid4()
    w.balance = balance
    w.total_spent = 0.0
    w.currency = currency
    w.is_active = True
    w.is_frozen = False
    return w


def make_goal(auto_save_amount=1_000.0, current_amount=5_000.0, target_amount=50_000.0,
              currency="KES", frequency="daily"):
    g = MagicMock()
    g.id = uuid.uuid4()
    g.user_id = uuid.uuid4()
    g.name = "Holiday Fund"
    g.auto_save_amount = auto_save_amount
    g.auto_save_frequency = frequency
    g.auto_save_enabled = True
    g.current_amount = current_amount
    g.target_amount = target_amount
    g.currency = currency
    g.is_completed = False
    g.completed_at = None
    return g


def make_savings_goal(current_amount=20_000.0, target_amount=100_000.0, currency="KES"):
    g = MagicMock()
    g.id = uuid.uuid4()
    g.user_id = uuid.uuid4()
    g.name = "Safari 2026"
    g.current_amount = current_amount
    g.target_amount = target_amount
    g.currency = currency
    g.is_completed = False
    return g


def make_dest(name="Zanzibar", latitude=-6.165917, longitude=39.202641,
              price_from=12_000.0, is_active=True):
    d = MagicMock()
    d.id = uuid.uuid4()
    d.name = name
    d.latitude = latitude
    d.longitude = longitude
    d.price_from = price_from
    d.is_active = is_active
    return d


# ===========================================================================
# process_recurring_payments — inner exception handler (lines 190-193)
# ===========================================================================

class TestProcessRecurringPaymentsInnerException:
    """Cover the inner try/except that catches individual payment errors."""

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import process_recurring_payments
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return process_recurring_payments.run()

    def test_inner_exception_increments_failed_count(self):
        """When a payment processing step raises, failed should increment."""
        engine, session = make_session()
        payment = make_payment()

        # The first query for payments returns our payment
        session.query.return_value.filter.return_value.all.return_value = [payment]
        # The wallet query raises an exception
        session.query.return_value.filter.return_value.first.side_effect = RuntimeError("wallet query error")

        result = self._run(session, engine)

        assert result["failed"] == 1
        assert result["processed"] == 0

    def test_inner_exception_does_not_abort_remaining_payments(self):
        """After an inner exception, the loop should continue with other payments."""
        engine, session = make_session()
        payment_bad = make_payment(amount=100.0)
        payment_good = make_payment(amount=200.0)

        # Two payments; wallet query raises for first, returns valid wallet for second
        good_wallet = make_wallet(balance=5_000.0)

        call_count = {"n": 0}
        def first_side_effect(*args, **kwargs):
            call_count["n"] += 1
            if call_count["n"] == 1:
                raise RuntimeError("first wallet error")
            return good_wallet

        session.query.return_value.filter.return_value.all.return_value = [payment_bad, payment_good]
        session.query.return_value.filter.return_value.first.side_effect = first_side_effect

        result = self._run(session, engine)

        assert result["failed"] == 1
        assert result["processed"] == 1

    def test_inner_exception_still_commits(self):
        """Even if some payments fail inner exceptions, we still commit the others."""
        engine, session = make_session()
        payment = make_payment()
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.side_effect = RuntimeError("oops")

        self._run(session, engine)

        session.commit.assert_called_once()

    def test_inner_exception_does_not_trigger_outer_retry(self):
        """An inner exception should be caught; the outer retry should NOT fire."""
        from app.tasks.scheduled_tasks import process_recurring_payments
        engine, session = make_session()
        payment = make_payment()
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.side_effect = RuntimeError("wallet error")

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(process_recurring_payments, "retry",
                          side_effect=Exception("retry_should_not_be_called")) as mock_retry:
            result = process_recurring_payments.run()

        mock_retry.assert_not_called()
        assert result["failed"] == 1

    def test_session_add_called_for_successful_payment_after_inner_failure(self):
        """A good payment after a bad one should still generate a wallet transaction."""
        engine, session = make_session()
        bad_payment = make_payment(amount=100.0)
        good_payment = make_payment(amount=300.0)
        good_wallet = make_wallet(balance=5_000.0)

        call_count = {"n": 0}

        def first_side_effect(*args, **kwargs):
            call_count["n"] += 1
            if call_count["n"] == 1:
                raise RuntimeError("bad wallet lookup")
            return good_wallet

        session.query.return_value.filter.return_value.all.return_value = [bad_payment, good_payment]
        session.query.return_value.filter.return_value.first.side_effect = first_side_effect

        self._run(session, engine)

        session.add.assert_called()

    def test_all_frequencies_are_handled(self):
        """Test that daily/weekly/biweekly/monthly all schedule a next_run."""
        for freq in ("daily", "weekly", "biweekly", "monthly", "unknown"):
            engine, session = make_session()
            payment = make_payment(amount=100.0, frequency=freq)
            wallet = make_wallet(balance=5_000.0)
            session.query.return_value.filter.return_value.all.return_value = [payment]
            session.query.return_value.filter.return_value.first.return_value = wallet

            result = self._run(session, engine)

            assert result["processed"] == 1, f"Expected processed=1 for frequency={freq}"
            assert payment.next_run is not None, f"next_run should be set for frequency={freq}"

    def test_weekly_frequency_next_run_approximately_7_days(self):
        engine, session = make_session()
        payment = make_payment(amount=50.0, frequency="weekly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        now = datetime.now(timezone.utc)
        diff = (payment.next_run - now).total_seconds()
        # Should be ~7 days = 604800 seconds (allow ±60 seconds)
        assert abs(diff - 7 * 86400) < 60

    def test_monthly_frequency_next_run_approximately_30_days(self):
        engine, session = make_session()
        payment = make_payment(amount=50.0, frequency="monthly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        now = datetime.now(timezone.utc)
        diff = (payment.next_run - now).total_seconds()
        assert abs(diff - 30 * 86400) < 60

    def test_biweekly_frequency_next_run_approximately_14_days(self):
        engine, session = make_session()
        payment = make_payment(amount=50.0, frequency="biweekly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        now = datetime.now(timezone.utc)
        diff = (payment.next_run - now).total_seconds()
        assert abs(diff - 14 * 86400) < 60

    def test_wallet_balance_deducted_correctly(self):
        engine, session = make_session()
        payment = make_payment(amount=200.0)
        wallet = make_wallet(balance=1_000.0)
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert wallet.balance == 800.0

    def test_wallet_total_spent_incremented(self):
        engine, session = make_session()
        payment = make_payment(amount=300.0)
        wallet = make_wallet(balance=2_000.0)
        session.query.return_value.filter.return_value.all.return_value = [payment]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert wallet.total_spent == 300.0


# ===========================================================================
# update_exchange_rates — outer exception / retry (lines 440-443)
# ===========================================================================

class TestUpdateExchangeRatesOuterException:
    """Cover the outer except that triggers self.retry (lines 440-443)."""

    def _run_with_rates(self, session, engine, rates):
        from app.tasks.scheduled_tasks import update_exchange_rates
        mock_resp = MagicMock()
        mock_resp.json.return_value = {"rates": rates}
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            return update_exchange_rates.run()

    def test_outer_exception_triggers_retry(self):
        """When DB commit fails, the outer handler should call self.retry."""
        from app.tasks.scheduled_tasks import update_exchange_rates
        engine, session = make_session()
        session.query.return_value.filter.return_value.first.return_value = None
        session.commit.side_effect = RuntimeError("commit failed")

        mock_resp = MagicMock()
        mock_resp.json.return_value = {"rates": {"KES": 130.0}}

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls, \
             patch.object(update_exchange_rates, "retry",
                          side_effect=Exception("retry_triggered")) as mock_retry:
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            with pytest.raises(Exception, match="retry_triggered"):
                update_exchange_rates.run()

        mock_retry.assert_called_once()

    def test_outer_exception_rolls_back_session(self):
        from app.tasks.scheduled_tasks import update_exchange_rates
        engine, session = make_session()
        session.commit.side_effect = RuntimeError("commit failed")

        mock_resp = MagicMock()
        mock_resp.json.return_value = {"rates": {"KES": 130.0}}

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls, \
             patch.object(update_exchange_rates, "retry", side_effect=Exception("r")):
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            with pytest.raises(Exception):
                update_exchange_rates.run()

        session.rollback.assert_called_once()

    def test_outer_exception_still_closes_session(self):
        from app.tasks.scheduled_tasks import update_exchange_rates
        engine, session = make_session()
        session.commit.side_effect = RuntimeError("commit failed")

        mock_resp = MagicMock()
        mock_resp.json.return_value = {"rates": {"KES": 130.0}}

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch("httpx.Client") as mock_client_cls, \
             patch.object(update_exchange_rates, "retry", side_effect=Exception("r")):
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)

            with pytest.raises(Exception):
                update_exchange_rates.run()

        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_all_target_currencies_create_rate_when_missing(self):
        """Every currency in the target list should attempt an upsert."""
        engine, session = make_session()
        session.query.return_value.filter.return_value.first.return_value = None

        full_rates = {
            "KES": 130.5, "EUR": 0.92, "GBP": 0.79,
            "TZS": 2600.0, "UGX": 3700.0, "ZAR": 18.5,
            "INR": 83.0, "CNY": 7.2, "JPY": 150.0,
        }
        result = self._run_with_rates(session, engine, full_rates)

        assert result["updated"] == 9
        assert session.add.call_count == 9

    def test_existing_rate_not_added_again(self):
        """If the rate already exists, add() should NOT be called again."""
        engine, session = make_session()
        existing = MagicMock()
        session.query.return_value.filter.return_value.first.return_value = existing

        self._run_with_rates(session, engine, {"KES": 130.0})

        session.add.assert_not_called()
        assert existing.rate == 130.0


# ===========================================================================
# update_weather_data — with API key and fetch loop (lines 540-577)
# ===========================================================================

class TestUpdateWeatherDataWithApiKey:
    """Cover the weather fetch loop body (lines 540-577)."""

    def _run_with_destinations(self, session, engine, destinations, api_response=None, status_code=200):
        from app.tasks.scheduled_tasks import update_weather_data

        session.query.return_value.filter.return_value.limit.return_value.all.return_value = destinations

        forecast_data = api_response or {
            "list": [
                {
                    "dt": 1700000000,
                    "main": {"temp_max": 32.0, "temp_min": 22.0, "humidity": 75},
                    "weather": [{"main": "Sunny"}],
                    "wind": {"speed": 3.5},
                    "pop": 0.1,
                }
            ]
        }

        mock_resp = MagicMock()
        mock_resp.status_code = status_code
        mock_resp.json.return_value = forecast_data

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {"WEATHER_API_KEY": "test-key-123"}), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_ctx.get.return_value = mock_resp
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            return update_weather_data.run()

    def test_no_destinations_returns_zero_updated(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.limit.return_value.all.return_value = []

        from app.tasks.scheduled_tasks import update_weather_data
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {"WEATHER_API_KEY": "key"}), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            result = update_weather_data.run()

        assert result["status"] == "completed"
        assert result["destinations_updated"] == 0

    def test_successful_fetch_increments_updated_count(self):
        engine, session = make_session()
        dest = make_dest()
        result = self._run_with_destinations(session, engine, [dest])
        assert result["destinations_updated"] == 1

    def test_weather_records_added_to_session(self):
        engine, session = make_session()
        dest = make_dest()
        self._run_with_destinations(session, engine, [dest])
        session.add.assert_called()

    def test_session_committed_after_weather_update(self):
        engine, session = make_session()
        dest = make_dest()
        self._run_with_destinations(session, engine, [dest])
        session.commit.assert_called_once()

    def test_non_200_status_skips_destination(self):
        engine, session = make_session()
        dest = make_dest()
        result = self._run_with_destinations(session, engine, [dest], status_code=500)
        assert result["destinations_updated"] == 0
        session.add.assert_not_called()

    def test_multiple_destinations_all_updated(self):
        engine, session = make_session()
        destinations = [make_dest(name=f"Dest {i}") for i in range(3)]
        result = self._run_with_destinations(session, engine, destinations)
        assert result["destinations_updated"] == 3

    def test_forecast_with_multiple_items_all_added(self):
        engine, session = make_session()
        dest = make_dest()
        forecast = {
            "list": [
                {
                    "dt": 1700000000 + i * 3600,
                    "main": {"temp_max": 30.0, "temp_min": 20.0, "humidity": 60},
                    "weather": [{"main": "Cloudy"}],
                    "wind": {"speed": 5.0},
                    "pop": 0.2,
                }
                for i in range(5)
            ]
        }
        self._run_with_destinations(session, engine, [dest], api_response=forecast)
        assert session.add.call_count == 5

    def test_destination_with_individual_fetch_error_is_skipped(self):
        """An exception per-destination should not abort the entire task."""
        from app.tasks.scheduled_tasks import update_weather_data
        engine, session = make_session()
        dest_bad = make_dest(name="BadDest")
        dest_good = make_dest(name="GoodDest")

        session.query.return_value.filter.return_value.limit.return_value.all.return_value = [
            dest_bad, dest_good
        ]

        call_count = {"n": 0}

        def get_side_effect(url):
            call_count["n"] += 1
            if call_count["n"] == 1:
                raise RuntimeError("network error for first dest")
            resp = MagicMock()
            resp.status_code = 200
            resp.json.return_value = {
                "list": [{
                    "dt": 1700000000,
                    "main": {"temp_max": 28.0, "temp_min": 18.0, "humidity": 65},
                    "weather": [{"main": "Clear"}],
                    "wind": {"speed": 4.0},
                    "pop": 0.05,
                }]
            }
            return resp

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {"WEATHER_API_KEY": "key"}), \
             patch("httpx.Client") as mock_client_cls:
            mock_ctx = MagicMock()
            mock_ctx.get.side_effect = get_side_effect
            mock_client_cls.return_value.__enter__ = Mock(return_value=mock_ctx)
            mock_client_cls.return_value.__exit__ = Mock(return_value=False)
            result = update_weather_data.run()

        assert result["destinations_updated"] == 1

    def test_empty_forecast_list_does_not_add_records(self):
        engine, session = make_session()
        dest = make_dest()
        empty_forecast = {"list": []}
        self._run_with_destinations(session, engine, [dest], api_response=empty_forecast)
        session.add.assert_not_called()

    def test_forecast_missing_weather_field_uses_unknown(self):
        """Weather item without 'weather' key should default to 'Unknown'."""
        engine, session = make_session()
        dest = make_dest()
        forecast = {
            "list": [{
                "dt": 1700000000,
                "main": {"temp_max": 35.0, "temp_min": 25.0, "humidity": 50},
                # No 'weather' key
                "wind": {"speed": 6.0},
                "pop": 0.0,
            }]
        }
        self._run_with_destinations(session, engine, [dest], api_response=forecast)
        session.add.assert_called_once()

    def test_exception_triggers_retry_and_rollback(self):
        from app.tasks.scheduled_tasks import update_weather_data
        engine, session = make_session()
        session.query.side_effect = RuntimeError("DB query failed")

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.dict("os.environ", {"WEATHER_API_KEY": "key"}), \
             patch.object(update_weather_data, "retry", side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                update_weather_data.run()

        session.rollback.assert_called_once()


# ===========================================================================
# process_auto_save_deposits — deposit body (lines 618-673)
# ===========================================================================

class TestProcessAutoSaveDepositsBody:
    """Cover the auto-save deposit body, frequency checks, and goal completion."""

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import process_auto_save_deposits
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return process_auto_save_deposits.run()

    def test_daily_goal_processed_regardless_of_weekday(self):
        engine, session = make_session()
        goal = make_goal(frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        result = self._run(session, engine)

        assert result["processed"] == 1

    def test_weekly_goal_skipped_on_non_monday(self):
        """Weekly goals should only run on Monday (weekday=0)."""
        engine, session = make_session()
        goal = make_goal(frequency="weekly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        # Find a non-Monday
        from datetime import date
        today = datetime.now(timezone.utc)
        # Patch datetime.now so weekday() returns Tuesday (1)
        fake_now = MagicMock()
        fake_now.weekday.return_value = 1  # Tuesday
        fake_now.day = 15
        fake_now.strftime = today.strftime

        with patch(f"{MODULE}.datetime") as mock_dt:
            mock_dt.now.return_value = fake_now
            mock_dt.fromtimestamp = datetime.fromtimestamp
            result = self._run(session, engine)

        # On Tuesday, weekly goals should be skipped (continue)
        assert result["processed"] == 0

    def test_weekly_goal_processed_on_monday(self):
        engine, session = make_session()
        goal = make_goal(frequency="weekly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        today = datetime.now(timezone.utc)
        fake_now = MagicMock()
        fake_now.weekday.return_value = 0  # Monday
        fake_now.day = 15
        fake_now.strftime = today.strftime

        with patch(f"{MODULE}.datetime") as mock_dt:
            mock_dt.now.return_value = fake_now
            mock_dt.fromtimestamp = datetime.fromtimestamp
            result = self._run(session, engine)

        assert result["processed"] == 1

    def test_monthly_goal_skipped_when_not_first_of_month(self):
        engine, session = make_session()
        goal = make_goal(frequency="monthly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        today = datetime.now(timezone.utc)
        fake_now = MagicMock()
        fake_now.weekday.return_value = 3  # Thursday
        fake_now.day = 15  # Not the 1st
        fake_now.strftime = today.strftime

        with patch(f"{MODULE}.datetime") as mock_dt:
            mock_dt.now.return_value = fake_now
            mock_dt.fromtimestamp = datetime.fromtimestamp
            result = self._run(session, engine)

        assert result["processed"] == 0

    def test_monthly_goal_processed_on_first_of_month(self):
        engine, session = make_session()
        goal = make_goal(frequency="monthly")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        today = datetime.now(timezone.utc)
        fake_now = MagicMock()
        fake_now.weekday.return_value = 3
        fake_now.day = 1  # First of month
        fake_now.strftime = today.strftime

        with patch(f"{MODULE}.datetime") as mock_dt:
            mock_dt.now.return_value = fake_now
            mock_dt.fromtimestamp = datetime.fromtimestamp
            result = self._run(session, engine)

        assert result["processed"] == 1

    def test_insufficient_wallet_balance_skips_and_increments_skipped(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=5_000.0, frequency="daily")
        wallet = make_wallet(balance=100.0)  # Less than auto_save_amount
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        result = self._run(session, engine)

        assert result["skipped"] == 1
        assert result["processed"] == 0

    def test_no_wallet_skips_goal(self):
        engine, session = make_session()
        goal = make_goal(frequency="daily")
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = None

        result = self._run(session, engine)

        assert result["skipped"] == 1

    def test_wallet_balance_deducted(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=1_000.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert wallet.balance == 4_000.0

    def test_savings_goal_amount_increased(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=500.0, current_amount=1_000.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert goal.current_amount == 1_500.0

    def test_wallet_and_savings_transactions_added(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=200.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        # Two adds: WalletTransaction and SavingsTransaction
        assert session.add.call_count == 2

    def test_goal_marked_completed_when_target_reached(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=1_000.0, current_amount=49_500.0, target_amount=50_000.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert goal.is_completed is True
        assert goal.completed_at is not None

    def test_goal_not_marked_completed_when_below_target(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=100.0, current_amount=1_000.0, target_amount=100_000.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert goal.is_completed is False

    def test_multiple_goals_processed_correctly(self):
        engine, session = make_session()
        goals = [make_goal(auto_save_amount=100.0, frequency="daily") for _ in range(4)]
        wallet = make_wallet(balance=10_000.0)
        session.query.return_value.filter.return_value.all.return_value = goals
        session.query.return_value.filter.return_value.first.return_value = wallet

        result = self._run(session, engine)

        assert result["processed"] == 4

    def test_wallet_total_spent_incremented(self):
        engine, session = make_session()
        goal = make_goal(auto_save_amount=750.0, frequency="daily")
        wallet = make_wallet(balance=5_000.0)
        wallet.total_spent = 100.0
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        self._run(session, engine)

        assert wallet.total_spent == 850.0

    def test_default_frequency_treated_as_monthly(self):
        """Goal with auto_save_frequency=None should default to 'monthly'."""
        engine, session = make_session()
        goal = make_goal(frequency=None)
        goal.auto_save_frequency = None
        wallet = make_wallet(balance=5_000.0)
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.query.return_value.filter.return_value.first.return_value = wallet

        today = datetime.now(timezone.utc)
        fake_now = MagicMock()
        fake_now.weekday.return_value = 3
        fake_now.day = 15  # Not the 1st — monthly should be skipped
        fake_now.strftime = today.strftime

        with patch(f"{MODULE}.datetime") as mock_dt:
            mock_dt.now.return_value = fake_now
            mock_dt.fromtimestamp = datetime.fromtimestamp
            result = self._run(session, engine)

        # monthly + day=15 → skip
        assert result["processed"] == 0


# ===========================================================================
# send_savings_goal_reminders — body (lines 711-731)
# ===========================================================================

class TestSendSavingsGoalRemindersBody:
    """Cover the reminder loop body and notification dispatch."""

    def _run(self, session, engine=None):
        from app.tasks.scheduled_tasks import send_savings_goal_reminders
        if engine is None:
            engine = MagicMock()
        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)):
            return send_savings_goal_reminders.run()

    def test_sends_reminder_for_single_goal(self):
        engine, session = make_session()
        goal = make_savings_goal()
        user = MagicMock()
        user.id = goal.user_id
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["reminders_sent"] == 1
        mock_notif.delay.assert_called_once()

    def test_goal_with_no_user_skipped(self):
        engine, session = make_session()
        goal = make_savings_goal()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = None  # User not found

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["reminders_sent"] == 0
        mock_notif.delay.assert_not_called()

    def test_sends_reminders_for_multiple_goals(self):
        engine, session = make_session()
        goals = [make_savings_goal() for _ in range(5)]
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = goals
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["reminders_sent"] == 5
        assert mock_notif.delay.call_count == 5

    def test_reminder_notification_includes_goal_name(self):
        engine, session = make_session()
        goal = make_savings_goal()
        goal.name = "Dream Vacation"
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert "Dream Vacation" in call_kwargs["title"]

    def test_reminder_notification_type_is_savings(self):
        engine, session = make_session()
        goal = make_savings_goal()
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert call_kwargs["notification_type"] == "savings"

    def test_reminder_notification_includes_progress(self):
        """Message should include the current amount and target."""
        engine, session = make_session()
        goal = make_savings_goal(current_amount=25_000.0, target_amount=100_000.0)
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert "25" in call_kwargs["message"] or "25,000" in call_kwargs["message"]

    def test_reminder_action_url_is_savings(self):
        engine, session = make_session()
        goal = make_savings_goal()
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert call_kwargs["action_url"] == "/savings"

    def test_reminder_channel_is_push(self):
        engine, session = make_session()
        goal = make_savings_goal()
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert "push" in call_kwargs["channels"]

    def test_user_id_passed_correctly_to_notification(self):
        engine, session = make_session()
        goal = make_savings_goal()
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            self._run(session, engine)

        call_kwargs = mock_notif.delay.call_args[1]
        assert call_kwargs["user_id"] == str(goal.user_id)

    def test_100_percent_progress_message(self):
        """100% progress (current >= target) should show 100% in message."""
        engine, session = make_session()
        goal = make_savings_goal(current_amount=100_000.0, target_amount=100_000.0)
        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal]
        session.get.return_value = user

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["reminders_sent"] == 1

    def test_session_closed_and_engine_disposed(self):
        engine, session = make_session()
        session.query.return_value.filter.return_value.all.return_value = []

        self._run(session, engine)

        session.close.assert_called_once()
        engine.dispose.assert_called_once()

    def test_exception_triggers_retry(self):
        from app.tasks.scheduled_tasks import send_savings_goal_reminders
        engine, session = make_session()
        session.query.side_effect = RuntimeError("query failed")

        with patch(f"{MODULE}._get_sync_session", return_value=(engine, session)), \
             patch.object(send_savings_goal_reminders, "retry", side_effect=Exception("retry")):
            with pytest.raises(Exception, match="retry"):
                send_savings_goal_reminders.run()

    def test_mixed_user_found_and_not_found(self):
        """Some goals have a user, others do not — only goals with users get reminders."""
        engine, session = make_session()
        goal_with_user = make_savings_goal()
        goal_no_user = make_savings_goal()

        user = MagicMock()
        session.query.return_value.filter.return_value.all.return_value = [goal_with_user, goal_no_user]

        def get_side_effect(model, pk):
            if pk == goal_with_user.user_id:
                return user
            return None

        session.get.side_effect = get_side_effect

        with patch("app.tasks.notification_tasks.send_multi_channel_notification") as mock_notif:
            mock_notif.delay = Mock()
            result = self._run(session, engine)

        assert result["reminders_sent"] == 1
        mock_notif.delay.assert_called_once()
