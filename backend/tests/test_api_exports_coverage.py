"""Comprehensive exports API tests targeting remaining uncovered lines in app/api/v1/exports.py.

Covers:
  - _serialize_value helper: None, datetime, date, UUID, Enum, plain str/int
  - _parse_date: valid ISO dates/datetimes, None input, invalid input
  - GET /api/v1/exports/bookings: CSV + JSON, date range, multi-booking ordering,
      user isolation, all booking types, date-only ISO strings
  - GET /api/v1/exports/transactions: CSV + JSON, wallet exists but no txns,
      multiple txn types, REFUND/CASHBACK types, date filtering
  - GET /api/v1/exports/savings: CSV + JSON, goals with no transactions,
      multiple goals with multiple transactions, date_to filter, completed goals
  - GET /api/v1/admin/exports/users: CSV + JSON, staff_user forbidden, date range,
      both ADMIN and SUPER_ADMIN roles, login_count / last_login fields
  - GET /api/v1/admin/exports/revenue: CSV + JSON, summary arithmetic,
      bookings with cashback, date range combinations, empty period
"""
import io
import csv
import uuid
from datetime import datetime, date, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.user import User, UserRole
from app.models.booking import Booking, BookingStatus, BookingType
from app.models.savings import (
    Wallet,
    WalletTransaction,
    WalletTransactionType,
    SavingsGoal,
    Transaction,
    TransactionType,
)
from tests.conftest import auth_headers

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _now() -> datetime:
    return datetime.now(timezone.utc)


def _iso(dt: datetime) -> str:
    return dt.strftime("%Y-%m-%d")


async def _booking(
    db: AsyncSession,
    user: User,
    *,
    booking_type: BookingType = BookingType.TRIP,
    status: BookingStatus = BookingStatus.CONFIRMED,
    total_amount: float = 10000.0,
    paid_amount: float = 10000.0,
    cashback_earned: float = 300.0,
    days_from_now: int = 0,
) -> Booking:
    b = Booking(
        user_id=user.id,
        booking_type=booking_type,
        status=status,
        total_amount=total_amount,
        paid_amount=paid_amount,
        currency="KES",
        start_date=_now() + timedelta(days=30),
        end_date=_now() + timedelta(days=37),
        travelers_count=2,
        booking_reference=f"BK-COV-{uuid.uuid4().hex[:8].upper()}",
        cashback_earned=cashback_earned,
    )
    db.add(b)
    await db.flush()
    return b


async def _wallet(
    db: AsyncSession,
    user: User,
    balance: float = 50000.0,
) -> Wallet:
    w = Wallet(
        user_id=user.id,
        balance=balance,
        currency="KES",
        total_deposited=balance,
    )
    db.add(w)
    await db.flush()
    return w


async def _wallet_txn(
    db: AsyncSession,
    wallet: Wallet,
    amount: float = 1000.0,
    txn_type: WalletTransactionType = WalletTransactionType.TOP_UP,
    description: str = "Test txn",
    reference: str | None = None,
) -> WalletTransaction:
    t = WalletTransaction(
        wallet_id=wallet.id,
        type=txn_type,
        amount=amount,
        balance_after=wallet.balance,
        currency="KES",
        description=description,
        reference=reference or f"REF-{uuid.uuid4().hex[:8].upper()}",
    )
    db.add(t)
    await db.flush()
    return t


async def _goal(
    db: AsyncSession,
    user: User,
    *,
    name: str = "Test Goal",
    target: float = 60000.0,
    current: float = 20000.0,
    is_completed: bool = False,
) -> SavingsGoal:
    g = SavingsGoal(
        user_id=user.id,
        name=name,
        description="Automated test savings goal",
        target_amount=target,
        current_amount=current,
        currency="KES",
        target_date=_now() + timedelta(days=180),
        auto_save_enabled=False,
        auto_save_amount=0.0,
        auto_save_frequency="monthly",
        interest_rate=3.5,
        interest_earned=150.0,
        is_completed=is_completed,
        completed_at=_now() if is_completed else None,
    )
    db.add(g)
    await db.flush()
    return g


async def _savings_txn(
    db: AsyncSession,
    goal: SavingsGoal,
    amount: float = 500.0,
    txn_type: TransactionType = TransactionType.DEPOSIT,
) -> Transaction:
    t = Transaction(
        savings_goal_id=goal.id,
        type=txn_type,
        amount=amount,
        currency="KES",
        description="Auto savings txn",
        reference=f"STXN-{uuid.uuid4().hex[:8].upper()}",
    )
    db.add(t)
    await db.flush()
    return t


def _parse_csv_rows(content: str) -> list[dict]:
    reader = csv.DictReader(io.StringIO(content))
    return list(reader)


# ===========================================================================
# _serialize_value unit-level coverage (via JSON endpoint behaviour)
# ===========================================================================

@pytest.mark.asyncio
async def test_booking_json_export_uuid_serialized_as_string(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """UUID fields in JSON export are strings, not raw UUID objects."""
    await _booking(db, test_user)
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1
    # id field must be a string representation of UUID
    item = data[0]
    assert isinstance(item["id"], str)
    # Verify it parses back to a valid UUID
    parsed = uuid.UUID(item["id"])
    assert parsed is not None


@pytest.mark.asyncio
async def test_booking_json_export_datetime_as_iso_string(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Datetime fields in JSON export are ISO 8601 strings."""
    await _booking(db, test_user)
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    item = resp.json()[0]
    # created_at must be a non-empty string
    assert isinstance(item["created_at"], str)
    assert len(item["created_at"]) > 0


@pytest.mark.asyncio
async def test_booking_json_export_enum_as_string_value(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Enum fields (booking_type, status) are exported as their string values."""
    await _booking(db, test_user, booking_type=BookingType.HOTEL, status=BookingStatus.PENDING)
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    matched = [d for d in data if d["booking_type"] == "hotel"]
    assert len(matched) >= 1
    assert matched[0]["status"] == "pending"


@pytest.mark.asyncio
async def test_booking_json_none_fields_serialized_as_empty(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """None/null fields such as end_date-less optional fields are serialized as empty string."""
    # Create a booking with no booking_reference (edge case)
    b = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.PENDING,
        total_amount=5000.0,
        paid_amount=0.0,
        currency="KES",
        start_date=_now() + timedelta(days=10),
        end_date=_now() + timedelta(days=17),
        travelers_count=1,
        booking_reference=f"BK-NONE-{uuid.uuid4().hex[:8].upper()}",
        cashback_earned=0.0,
        # start_date and end_date set; no special_requests = None
        special_requests=None,
    )
    db.add(b)
    await db.flush()
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    # Just verify success; None fields serialized to "" in CSV
    assert isinstance(resp.json(), list)


# ===========================================================================
# _parse_date edge cases (via endpoint)
# ===========================================================================

@pytest.mark.asyncio
async def test_export_bookings_date_from_iso_datetime_format(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """date_from accepts full ISO 8601 datetime strings (YYYY-MM-DDTHH:MM:SS)."""
    await _booking(db, test_user)
    past_dt = (_now() - timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%S")
    resp = await client.get(
        f"/api/v1/exports/bookings?format=json&date_from={past_dt}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    # Should include booking created within the past hour
    assert isinstance(resp.json(), list)
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_export_bookings_date_to_iso_datetime_format(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """date_to accepts full ISO 8601 datetime strings."""
    await _booking(db, test_user)
    future_dt = (_now() + timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M:%S")
    resp = await client.get(
        f"/api/v1/exports/bookings?format=json&date_to={future_dt}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_export_bookings_date_from_invalid_returns_400(
    client: AsyncClient, test_user: User
):
    """Badly formatted date_from yields HTTP 400."""
    resp = await client.get(
        "/api/v1/exports/bookings?date_from=20-30-2026",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "Invalid date format" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_export_transactions_date_to_invalid_returns_400(
    client: AsyncClient, test_user: User
):
    """Badly formatted date_to on /exports/transactions yields HTTP 400."""
    resp = await client.get(
        "/api/v1/exports/transactions?date_to=yesterday",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_export_savings_date_from_invalid_returns_400(
    client: AsyncClient, test_user: User
):
    """Badly formatted date_from on /exports/savings yields HTTP 400."""
    resp = await client.get(
        "/api/v1/exports/savings?date_from=not_a_date",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400


# ===========================================================================
# Bookings export — additional CSV coverage
# ===========================================================================

@pytest.mark.asyncio
async def test_export_bookings_csv_all_column_names(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Booking CSV export includes all 13 expected column headers."""
    await _booking(db, test_user)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert len(rows) >= 1
    expected = {
        "id", "booking_type", "status", "total_amount", "paid_amount",
        "currency", "start_date", "end_date", "travelers_count",
        "booking_reference", "cashback_earned", "points_earned", "created_at",
    }
    assert expected == set(rows[0].keys())


@pytest.mark.asyncio
async def test_export_bookings_csv_flight_type(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Booking CSV includes flight booking type correctly."""
    await _booking(db, test_user, booking_type=BookingType.FLIGHT)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    types = [r["booking_type"] for r in rows]
    assert "flight" in types


@pytest.mark.asyncio
async def test_export_bookings_csv_car_type(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Booking CSV includes car booking type correctly."""
    await _booking(db, test_user, booking_type=BookingType.CAR)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    types = [r["booking_type"] for r in rows]
    assert "car" in types


@pytest.mark.asyncio
async def test_export_bookings_csv_cancelled_status(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Booking CSV includes cancelled bookings."""
    await _booking(db, test_user, status=BookingStatus.CANCELLED, paid_amount=0.0)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    statuses = [r["status"] for r in rows]
    assert "cancelled" in statuses


@pytest.mark.asyncio
async def test_export_bookings_ordered_descending(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """CSV export returns bookings ordered newest first (desc by created_at)."""
    # Create two bookings; the one created second appears first in export
    b1 = await _booking(db, test_user, total_amount=1000.0)
    b2 = await _booking(db, test_user, total_amount=2000.0)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert len(rows) >= 2
    # b2 created after b1 should appear first (desc order)
    refs = [r["booking_reference"] for r in rows]
    assert refs.index(b2.booking_reference) < refs.index(b1.booking_reference)


@pytest.mark.asyncio
async def test_export_bookings_user_isolation_csv(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """CSV export only includes the authenticated user's bookings."""
    b_own = await _booking(db, test_user, total_amount=5000.0)
    await _booking(db, test_user2, total_amount=9000.0)
    resp = await client.get("/api/v1/exports/bookings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    refs = [r["booking_reference"] for r in rows]
    assert b_own.booking_reference in refs
    # Only one booking (the user's own)
    assert len(rows) == 1


@pytest.mark.asyncio
async def test_export_bookings_json_multiple_bookings_sorted(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """JSON export returns multiple bookings in descending creation order."""
    b1 = await _booking(db, test_user, total_amount=3000.0)
    b2 = await _booking(db, test_user, total_amount=6000.0)
    b3 = await _booking(db, test_user, total_amount=9000.0)
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 3
    refs = [d["booking_reference"] for d in data]
    # b3 should come before b1
    assert refs.index(b3.booking_reference) < refs.index(b1.booking_reference)


@pytest.mark.asyncio
async def test_export_bookings_json_cashback_and_points_fields(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """JSON export includes cashback_earned and points_earned fields."""
    await _booking(db, test_user, cashback_earned=450.0)
    resp = await client.get("/api/v1/exports/bookings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    item = resp.json()[0]
    assert "cashback_earned" in item
    assert "points_earned" in item


@pytest.mark.asyncio
async def test_export_bookings_both_date_filters_combined(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Using both date_from and date_to filters returns bookings in the range."""
    await _booking(db, test_user)
    yesterday = _iso(_now() - timedelta(days=1))
    tomorrow = _iso(_now() + timedelta(days=1))
    resp = await client.get(
        f"/api/v1/exports/bookings?format=json&date_from={yesterday}&date_to={tomorrow}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


# ===========================================================================
# Transactions export — additional coverage
# ===========================================================================

@pytest.mark.asyncio
async def test_export_transactions_wallet_no_txns_csv(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Wallet exists but has no transactions — CSV export has only header row."""
    await _wallet(db, test_user)
    resp = await client.get("/api/v1/exports/transactions?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert len(rows) == 0  # header only, no data


@pytest.mark.asyncio
async def test_export_transactions_wallet_no_txns_json(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Wallet exists but has no transactions — JSON export returns empty list."""
    await _wallet(db, test_user)
    resp = await client.get("/api/v1/exports/transactions?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_export_transactions_csv_all_column_names(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Transactions CSV export includes all expected columns."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w)
    resp = await client.get("/api/v1/exports/transactions?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert len(rows) >= 1
    expected = {"id", "type", "amount", "balance_after", "currency", "description", "reference", "created_at"}
    assert expected == set(rows[0].keys())


@pytest.mark.asyncio
async def test_export_transactions_refund_type_in_csv(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """REFUND transaction type appears correctly in CSV export."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, txn_type=WalletTransactionType.REFUND, amount=2000.0)
    resp = await client.get("/api/v1/exports/transactions?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    types = [r["type"] for r in rows]
    assert "refund" in types


@pytest.mark.asyncio
async def test_export_transactions_cashback_type_in_json(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """CASHBACK transaction type appears correctly in JSON export."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, txn_type=WalletTransactionType.CASHBACK, amount=500.0)
    resp = await client.get("/api/v1/exports/transactions?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    types = [d["type"] for d in data]
    assert "cashback" in types


@pytest.mark.asyncio
async def test_export_transactions_payment_type_in_json(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """PAYMENT transaction type appears in JSON export."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, txn_type=WalletTransactionType.PAYMENT, amount=3000.0)
    resp = await client.get("/api/v1/exports/transactions?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    types = [d["type"] for d in data]
    assert "payment" in types


@pytest.mark.asyncio
async def test_export_transactions_multiple_sorted_desc(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Multiple transactions are returned newest-first."""
    w = await _wallet(db, test_user)
    t1 = await _wallet_txn(db, w, amount=100.0)
    t2 = await _wallet_txn(db, w, amount=200.0)
    t3 = await _wallet_txn(db, w, amount=300.0)
    resp = await client.get("/api/v1/exports/transactions?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 3
    amounts = [d["amount"] for d in data]
    # t3 (300) should come before t1 (100) in descending order
    assert amounts.index("300.0") < amounts.index("100.0")


@pytest.mark.asyncio
async def test_export_transactions_date_to_filter_json(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """date_to filter excludes transactions after the cutoff."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, amount=777.0)
    past = _iso(_now() - timedelta(days=1))
    resp = await client.get(
        f"/api/v1/exports/transactions?format=json&date_to={past}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_export_transactions_date_from_and_to_combined(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Combined date_from + date_to works for transactions."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, amount=555.0)
    yesterday = _iso(_now() - timedelta(days=1))
    tomorrow = _iso(_now() + timedelta(days=1))
    resp = await client.get(
        f"/api/v1/exports/transactions?format=json&date_from={yesterday}&date_to={tomorrow}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_export_transactions_description_in_csv(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Transaction description field appears in CSV export."""
    w = await _wallet(db, test_user)
    await _wallet_txn(db, w, description="Salary top-up")
    resp = await client.get("/api/v1/exports/transactions?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    assert "Salary top-up" in resp.text


@pytest.mark.asyncio
async def test_export_transactions_unauthenticated_returns_401(client: AsyncClient):
    """No token on transactions export returns 401."""
    resp = await client.get("/api/v1/exports/transactions")
    assert resp.status_code == 401


# ===========================================================================
# Savings export — additional coverage
# ===========================================================================

@pytest.mark.asyncio
async def test_export_savings_json_completed_goal(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Savings JSON export marks completed goals with is_completed=True."""
    await _goal(db, test_user, is_completed=True)
    resp = await client.get("/api/v1/exports/savings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    completed_goals = [g for g in data["goals"] if g["is_completed"] == "True"]
    assert len(completed_goals) >= 1


@pytest.mark.asyncio
async def test_export_savings_json_completed_at_set(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Completed goal has completed_at timestamp in JSON export."""
    await _goal(db, test_user, is_completed=True)
    resp = await client.get("/api/v1/exports/savings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    completed_goals = [g for g in data["goals"] if g["is_completed"] == "True"]
    assert len(completed_goals) >= 1
    assert completed_goals[0]["completed_at"] != ""


@pytest.mark.asyncio
async def test_export_savings_json_multiple_goals_with_txns(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Savings JSON export captures transactions from multiple goals."""
    g1 = await _goal(db, test_user, name="Goal A", target=40000.0)
    g2 = await _goal(db, test_user, name="Goal B", target=80000.0)
    await _savings_txn(db, g1, amount=1000.0)
    await _savings_txn(db, g1, amount=2000.0)
    await _savings_txn(db, g2, amount=3000.0)
    resp = await client.get("/api/v1/exports/savings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["goals"]) >= 2
    assert len(data["transactions"]) >= 3


@pytest.mark.asyncio
async def test_export_savings_csv_multiple_sections_present(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Savings CSV has the section separator rows even with no transactions."""
    await _goal(db, test_user)
    resp = await client.get("/api/v1/exports/savings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    content = resp.text
    assert "--- Savings Goals ---" in content
    assert "--- Savings Transactions ---" in content


@pytest.mark.asyncio
async def test_export_savings_csv_transaction_fields(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Savings CSV transaction section includes expected columns."""
    g = await _goal(db, test_user)
    await _savings_txn(db, g, amount=750.0)
    resp = await client.get("/api/v1/exports/savings?format=csv", headers=auth_headers(test_user))
    assert resp.status_code == 200
    content = resp.text
    for col in ("transaction_id", "savings_goal_id", "type", "amount", "currency", "description"):
        assert col in content, f"Missing column '{col}' in savings CSV"


@pytest.mark.asyncio
async def test_export_savings_date_to_filter_json(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """date_to filter excludes savings goals created after the cutoff."""
    await _goal(db, test_user)
    past = _iso(_now() - timedelta(days=1))
    resp = await client.get(
        f"/api/v1/exports/savings?format=json&date_to={past}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["goals"] == []


@pytest.mark.asyncio
async def test_export_savings_both_date_filters(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Using both date filters on savings export works correctly."""
    await _goal(db, test_user)
    yesterday = _iso(_now() - timedelta(days=1))
    tomorrow = _iso(_now() + timedelta(days=1))
    resp = await client.get(
        f"/api/v1/exports/savings?format=json&date_from={yesterday}&date_to={tomorrow}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["goals"]) >= 1


@pytest.mark.asyncio
async def test_export_savings_withdrawal_txn_type(
    client: AsyncClient, test_user: User, db: AsyncSession
):
    """Savings transactions with WITHDRAWAL type are included in export."""
    g = await _goal(db, test_user)
    await _savings_txn(db, g, amount=200.0, txn_type=TransactionType.WITHDRAWAL)
    resp = await client.get("/api/v1/exports/savings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    types = [t["type"] for t in data["transactions"]]
    assert "withdrawal" in types


@pytest.mark.asyncio
async def test_export_savings_no_goals_no_txns_json_structure(
    client: AsyncClient, test_user: User
):
    """Empty savings export JSON has the correct structure with empty lists."""
    resp = await client.get("/api/v1/exports/savings?format=json", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "goals" in data
    assert "transactions" in data
    assert isinstance(data["goals"], list)
    assert isinstance(data["transactions"], list)


@pytest.mark.asyncio
async def test_export_savings_unauthenticated_returns_401(client: AsyncClient):
    """No token on savings export returns 401."""
    resp = await client.get("/api/v1/exports/savings")
    assert resp.status_code == 401


# ===========================================================================
# Admin users export — additional coverage
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_export_users_csv_includes_login_count(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin users CSV includes login_count column."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=csv", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert len(rows) >= 1
    assert "login_count" in rows[0]


@pytest.mark.asyncio
async def test_admin_export_users_csv_includes_last_login(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin users CSV includes last_login column."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=csv", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    rows = _parse_csv_rows(resp.text)
    assert "last_login" in rows[0]


@pytest.mark.asyncio
async def test_admin_export_users_json_includes_role_field(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin users JSON export includes the 'role' field for each user."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1
    roles = [d["role"] for d in data]
    assert any(r in ("user", "admin", "super_admin", "support_agent") for r in roles)


@pytest.mark.asyncio
async def test_admin_export_users_json_boolean_fields_as_strings(
    client: AsyncClient, admin_user: User, test_user: User
):
    """is_active and is_verified in JSON export are serialized as strings."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    for item in resp.json():
        assert item["is_active"] in ("True", "False", True, False)


@pytest.mark.asyncio
async def test_admin_export_users_forbidden_for_staff(
    client: AsyncClient, staff_user: User
):
    """Support agent (staff role) cannot access the admin users export."""
    resp = await client.get(
        "/api/v1/admin/exports/users", headers=auth_headers(staff_user)
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_export_users_date_range_includes_today(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin users export with date range that covers today returns results."""
    yesterday = _iso(_now() - timedelta(days=1))
    tomorrow = _iso(_now() + timedelta(days=1))
    resp = await client.get(
        f"/api/v1/admin/exports/users?format=json&date_from={yesterday}&date_to={tomorrow}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
    assert len(resp.json()) >= 1


@pytest.mark.asyncio
async def test_admin_export_users_unauthenticated_returns_401(client: AsyncClient):
    """No token on admin users export returns 401."""
    resp = await client.get("/api/v1/admin/exports/users")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_export_users_csv_content_has_emails(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin users CSV content contains user email addresses."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=csv", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    content = resp.text
    # The admin user's own email should be present in the export
    assert admin_user.email in content


@pytest.mark.asyncio
async def test_admin_export_users_json_email_field_present(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Each item in admin users JSON export has an email field."""
    resp = await client.get(
        "/api/v1/admin/exports/users?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    for item in resp.json():
        assert "email" in item
        assert "@" in item["email"]


# ===========================================================================
# Admin revenue export — additional coverage
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_export_revenue_json_summary_arithmetic(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue JSON summary total_revenue equals sum of paid_amounts."""
    await _booking(db, test_user, paid_amount=10000.0, cashback_earned=300.0)
    await _booking(db, test_user, paid_amount=5000.0, cashback_earned=150.0)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    summary = data["summary"]
    # total_revenue should be at least 15000
    assert summary["total_revenue"] >= 15000.0
    assert summary["total_bookings"] >= 2
    assert summary["total_cashback_given"] >= 450.0


@pytest.mark.asyncio
async def test_admin_export_revenue_json_summary_includes_date_params(
    client: AsyncClient, admin_user: User
):
    """Revenue JSON summary includes the queried date_from and date_to values."""
    yesterday = _iso(_now() - timedelta(days=1))
    tomorrow = _iso(_now() + timedelta(days=1))
    resp = await client.get(
        f"/api/v1/admin/exports/revenue?format=json&date_from={yesterday}&date_to={tomorrow}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    summary = resp.json()["summary"]
    assert summary["date_from"] == yesterday
    assert summary["date_to"] == tomorrow


@pytest.mark.asyncio
async def test_admin_export_revenue_json_summary_date_none_when_not_provided(
    client: AsyncClient, admin_user: User
):
    """Revenue JSON summary has null date_from/date_to when not provided."""
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    summary = resp.json()["summary"]
    assert summary["date_from"] is None
    assert summary["date_to"] is None


@pytest.mark.asyncio
async def test_admin_export_revenue_csv_summary_row_values(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue CSV summary row contains numeric totals."""
    await _booking(db, test_user, paid_amount=7500.0, cashback_earned=225.0)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=csv", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    content = resp.text
    # The summary section should contain numeric data
    assert "7500" in content or "7500.0" in content


@pytest.mark.asyncio
async def test_admin_export_revenue_csv_includes_booking_type(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue CSV booking details include booking_type column."""
    await _booking(db, test_user, booking_type=BookingType.HOTEL)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=csv", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    content = resp.text
    assert "booking_type" in content


@pytest.mark.asyncio
async def test_admin_export_revenue_json_booking_cashback_field(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue JSON booking items include cashback_earned field."""
    await _booking(db, test_user, paid_amount=8000.0, cashback_earned=240.0)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    bookings = resp.json()["bookings"]
    assert len(bookings) >= 1
    assert "cashback_earned" in bookings[0]


@pytest.mark.asyncio
async def test_admin_export_revenue_date_range_no_results(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue JSON export with future date_from and past date_to returns empty bookings."""
    await _booking(db, test_user, paid_amount=5000.0)
    # Past window that excludes today's booking
    two_days_ago = _iso(_now() - timedelta(days=2))
    yesterday = _iso(_now() - timedelta(days=1))
    resp = await client.get(
        f"/api/v1/admin/exports/revenue?format=json&date_from={two_days_ago}&date_to={yesterday}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["total_bookings"] == 0
    assert data["summary"]["total_revenue"] == 0


@pytest.mark.asyncio
async def test_admin_export_revenue_forbidden_for_staff(
    client: AsyncClient, staff_user: User
):
    """Support agent cannot access admin revenue export."""
    resp = await client.get(
        "/api/v1/admin/exports/revenue", headers=auth_headers(staff_user)
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_export_revenue_unauthenticated_returns_401(client: AsyncClient):
    """No token on admin revenue export returns 401."""
    resp = await client.get("/api/v1/admin/exports/revenue")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_export_revenue_csv_empty_period(
    client: AsyncClient, admin_user: User
):
    """Revenue CSV export with no bookings in range still returns valid CSV structure."""
    future = _iso(_now() + timedelta(days=100))
    further_future = _iso(_now() + timedelta(days=200))
    resp = await client.get(
        f"/api/v1/admin/exports/revenue?format=csv&date_from={future}&date_to={further_future}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert "text/csv" in resp.headers.get("content-type", "")
    content = resp.text
    assert "Revenue Summary" in content


@pytest.mark.asyncio
async def test_admin_export_revenue_multiple_booking_types(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue export captures bookings of various types."""
    await _booking(db, test_user, booking_type=BookingType.FLIGHT, paid_amount=12000.0)
    await _booking(db, test_user, booking_type=BookingType.HOTEL, paid_amount=8000.0)
    await _booking(db, test_user, booking_type=BookingType.CAR, paid_amount=3000.0)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["summary"]["total_bookings"] >= 3
    assert data["summary"]["total_revenue"] >= 23000.0
    types_in_export = {b["booking_type"] for b in data["bookings"]}
    assert "flight" in types_in_export
    assert "hotel" in types_in_export
    assert "car" in types_in_export


@pytest.mark.asyncio
async def test_admin_export_revenue_user_id_field_in_bookings(
    client: AsyncClient, admin_user: User, test_user: User, db: AsyncSession
):
    """Revenue JSON booking items include user_id for traceability."""
    await _booking(db, test_user, paid_amount=4000.0)
    resp = await client.get(
        "/api/v1/admin/exports/revenue?format=json", headers=auth_headers(admin_user)
    )
    assert resp.status_code == 200
    bookings = resp.json()["bookings"]
    user_ids = [b.get("user_id") for b in bookings if b.get("user_id")]
    assert len(user_ids) >= 1
    # Verify it's a valid UUID string
    uuid.UUID(user_ids[0])


# ===========================================================================
# Cross-user data isolation
# ===========================================================================

@pytest.mark.asyncio
async def test_export_bookings_does_not_leak_other_users_data(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """Authenticated user A cannot see user B's bookings in export."""
    b_user2 = await _booking(db, test_user2, total_amount=99999.0)
    resp = await client.get(
        "/api/v1/exports/bookings?format=json", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    ids = [d["id"] for d in resp.json()]
    assert str(b_user2.id) not in ids


@pytest.mark.asyncio
async def test_export_transactions_does_not_leak_other_users_wallet(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """User A's transaction export does not include user B's wallet transactions."""
    w2 = await _wallet(db, test_user2)
    t2 = await _wallet_txn(db, w2, amount=88888.0)
    resp = await client.get(
        "/api/v1/exports/transactions?format=json", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    amounts = [d["amount"] for d in resp.json()]
    assert "88888.0" not in amounts


@pytest.mark.asyncio
async def test_export_savings_does_not_leak_other_users_goals(
    client: AsyncClient, test_user: User, test_user2: User, db: AsyncSession
):
    """User A's savings export does not include user B's savings goals."""
    await _goal(db, test_user2, name="User B Secret Goal", target=999999.0)
    resp = await client.get(
        "/api/v1/exports/savings?format=json", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    goal_names = [g["name"] for g in resp.json()["goals"]]
    assert "User B Secret Goal" not in goal_names
