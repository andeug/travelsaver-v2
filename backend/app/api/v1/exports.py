"""Data export endpoints: CSV/JSON exports for bookings, transactions, savings, users, revenue."""
import csv
import io
import uuid as _uuid
from datetime import datetime, date
from typing import Optional, AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse, JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_

from app.core.database import get_db
from app.models.user import User, UserRole
from app.models.booking import Booking
from app.models.savings import (
    Wallet,
    WalletTransaction,
    SavingsGoal,
    Transaction,
)
from app.api.deps import get_current_user, require_role

router = APIRouter(tags=["Exports"])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _serialize_value(val):
    """Convert a single value to a CSV-safe string."""
    if val is None:
        return ""
    if isinstance(val, datetime):
        return val.isoformat()
    if isinstance(val, date):
        return val.isoformat()
    if isinstance(val, _uuid.UUID):
        return str(val)
    if hasattr(val, "value"):  # Enum
        return val.value
    return str(val)


def _rows_to_csv_stream(headers: list[str], rows: list[list]) -> io.StringIO:
    """Write rows into a StringIO buffer as CSV."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow([_serialize_value(v) for v in row])
    buf.seek(0)
    return buf


def _csv_response(buf: io.StringIO, filename: str) -> StreamingResponse:
    """Wrap a StringIO buffer in a StreamingResponse with CSV headers."""

    async def _iterate() -> AsyncGenerator[str, None]:
        while True:
            chunk = buf.read(8192)
            if not chunk:
                break
            yield chunk

    return StreamingResponse(
        _iterate(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _parse_date(value: Optional[str]) -> Optional[datetime]:
    """Parse an ISO date string into a datetime, or return None."""
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid date format: {value}. Use ISO 8601 (YYYY-MM-DD or YYYY-MM-DDTHH:MM:SS).",
        )


# ---------------------------------------------------------------------------
# User endpoints
# ---------------------------------------------------------------------------

@router.get("/exports/bookings")
async def export_bookings(
    date_from: Optional[str] = Query(None, description="Start date (ISO 8601)"),
    date_to: Optional[str] = Query(None, description="End date (ISO 8601)"),
    format: str = Query("csv", regex="^(csv|json)$", description="Export format"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export current user's bookings as CSV or JSON."""
    dt_from = _parse_date(date_from)
    dt_to = _parse_date(date_to)

    stmt = select(Booking).where(Booking.user_id == current_user.id)
    if dt_from:
        stmt = stmt.where(Booking.created_at >= dt_from)
    if dt_to:
        stmt = stmt.where(Booking.created_at <= dt_to)
    stmt = stmt.order_by(Booking.created_at.desc())

    result = await db.execute(stmt)
    bookings = result.scalars().all()

    headers = [
        "id", "booking_type", "status", "total_amount", "paid_amount",
        "currency", "start_date", "end_date", "travelers_count",
        "booking_reference", "cashback_earned", "points_earned", "created_at",
    ]

    rows = [
        [
            b.id, b.booking_type, b.status, b.total_amount, b.paid_amount,
            b.currency, b.start_date, b.end_date, b.travelers_count,
            b.booking_reference, b.cashback_earned, b.points_earned, b.created_at,
        ]
        for b in bookings
    ]

    if format == "json":
        return [
            {h: _serialize_value(v) for h, v in zip(headers, row)}
            for row in rows
        ]

    buf = _rows_to_csv_stream(headers, rows)
    return _csv_response(buf, "bookings_export.csv")


@router.get("/exports/transactions")
async def export_transactions(
    date_from: Optional[str] = Query(None, description="Start date (ISO 8601)"),
    date_to: Optional[str] = Query(None, description="End date (ISO 8601)"),
    format: str = Query("csv", regex="^(csv|json)$", description="Export format"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export current user's wallet transactions as CSV or JSON."""
    dt_from = _parse_date(date_from)
    dt_to = _parse_date(date_to)

    # Find user's wallet
    wallet_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    wallet_result = await db.execute(wallet_stmt)
    wallet = wallet_result.scalars().first()

    if not wallet:
        if format == "json":
            return []
        buf = _rows_to_csv_stream(
            ["id", "type", "amount", "balance_after", "currency", "description", "reference", "created_at"],
            [],
        )
        return _csv_response(buf, "transactions_export.csv")

    stmt = select(WalletTransaction).where(WalletTransaction.wallet_id == wallet.id)
    if dt_from:
        stmt = stmt.where(WalletTransaction.created_at >= dt_from)
    if dt_to:
        stmt = stmt.where(WalletTransaction.created_at <= dt_to)
    stmt = stmt.order_by(WalletTransaction.created_at.desc())

    result = await db.execute(stmt)
    transactions = result.scalars().all()

    headers = [
        "id", "type", "amount", "balance_after", "currency",
        "description", "reference", "created_at",
    ]

    rows = [
        [
            t.id, t.type, t.amount, t.balance_after, t.currency,
            t.description, t.reference, t.created_at,
        ]
        for t in transactions
    ]

    if format == "json":
        return [
            {h: _serialize_value(v) for h, v in zip(headers, row)}
            for row in rows
        ]

    buf = _rows_to_csv_stream(headers, rows)
    return _csv_response(buf, "transactions_export.csv")


@router.get("/exports/savings")
async def export_savings(
    date_from: Optional[str] = Query(None, description="Start date (ISO 8601)"),
    date_to: Optional[str] = Query(None, description="End date (ISO 8601)"),
    format: str = Query("csv", regex="^(csv|json)$", description="Export format"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Export current user's savings goals and transaction history as CSV or JSON."""
    dt_from = _parse_date(date_from)
    dt_to = _parse_date(date_to)

    # Savings goals
    goals_stmt = select(SavingsGoal).where(SavingsGoal.user_id == current_user.id)
    if dt_from:
        goals_stmt = goals_stmt.where(SavingsGoal.created_at >= dt_from)
    if dt_to:
        goals_stmt = goals_stmt.where(SavingsGoal.created_at <= dt_to)
    goals_stmt = goals_stmt.order_by(SavingsGoal.created_at.desc())

    goals_result = await db.execute(goals_stmt)
    goals = goals_result.scalars().all()

    goal_headers = [
        "id", "name", "description", "target_amount", "current_amount",
        "currency", "target_date", "auto_save_enabled", "auto_save_amount",
        "auto_save_frequency", "interest_rate", "interest_earned",
        "is_completed", "completed_at", "created_at",
    ]

    goal_rows = [
        [
            g.id, g.name, g.description, g.target_amount, g.current_amount,
            g.currency, g.target_date, g.auto_save_enabled, g.auto_save_amount,
            g.auto_save_frequency, g.interest_rate, g.interest_earned,
            g.is_completed, g.completed_at, g.created_at,
        ]
        for g in goals
    ]

    # Savings transactions (linked to user's goals)
    goal_ids = [g.id for g in goals]
    txn_rows = []
    txn_headers = [
        "transaction_id", "savings_goal_id", "type", "amount", "currency",
        "description", "reference", "created_at",
    ]

    if goal_ids:
        txn_stmt = select(Transaction).where(Transaction.savings_goal_id.in_(goal_ids))
        if dt_from:
            txn_stmt = txn_stmt.where(Transaction.created_at >= dt_from)
        if dt_to:
            txn_stmt = txn_stmt.where(Transaction.created_at <= dt_to)
        txn_stmt = txn_stmt.order_by(Transaction.created_at.desc())

        txn_result = await db.execute(txn_stmt)
        transactions = txn_result.scalars().all()

        txn_rows = [
            [
                t.id, t.savings_goal_id, t.type, t.amount, t.currency,
                t.description, t.reference, t.created_at,
            ]
            for t in transactions
        ]

    if format == "json":
        return {
            "goals": [
                {h: _serialize_value(v) for h, v in zip(goal_headers, row)}
                for row in goal_rows
            ],
            "transactions": [
                {h: _serialize_value(v) for h, v in zip(txn_headers, row)}
                for row in txn_rows
            ],
        }

    # Combine goals and transactions into a single CSV with a section separator
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["--- Savings Goals ---"])
    writer.writerow(goal_headers)
    for row in goal_rows:
        writer.writerow([_serialize_value(v) for v in row])
    writer.writerow([])
    writer.writerow(["--- Savings Transactions ---"])
    writer.writerow(txn_headers)
    for row in txn_rows:
        writer.writerow([_serialize_value(v) for v in row])
    buf.seek(0)

    return _csv_response(buf, "savings_export.csv")


# ---------------------------------------------------------------------------
# Admin endpoints
# ---------------------------------------------------------------------------

@router.get("/admin/exports/users")
async def admin_export_users(
    date_from: Optional[str] = Query(None, description="Start date (ISO 8601)"),
    date_to: Optional[str] = Query(None, description="End date (ISO 8601)"),
    format: str = Query("csv", regex="^(csv|json)$", description="Export format"),
    _admin: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    """Admin: export all users as CSV or JSON."""
    dt_from = _parse_date(date_from)
    dt_to = _parse_date(date_to)

    stmt = select(User)
    if dt_from:
        stmt = stmt.where(User.created_at >= dt_from)
    if dt_to:
        stmt = stmt.where(User.created_at <= dt_to)
    stmt = stmt.order_by(User.created_at.desc())

    result = await db.execute(stmt)
    users = result.scalars().all()

    headers = [
        "id", "email", "first_name", "last_name", "role",
        "is_active", "is_verified", "login_count", "last_login", "created_at",
    ]

    rows = [
        [
            u.id, u.email, u.first_name, u.last_name, u.role,
            u.is_active, u.is_verified, u.login_count, u.last_login, u.created_at,
        ]
        for u in users
    ]

    if format == "json":
        return [
            {h: _serialize_value(v) for h, v in zip(headers, row)}
            for row in rows
        ]

    buf = _rows_to_csv_stream(headers, rows)
    return _csv_response(buf, "users_export.csv")


@router.get("/admin/exports/revenue")
async def admin_export_revenue(
    date_from: Optional[str] = Query(None, description="Start date (ISO 8601)"),
    date_to: Optional[str] = Query(None, description="End date (ISO 8601)"),
    format: str = Query("csv", regex="^(csv|json)$", description="Export format"),
    _admin: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
    db: AsyncSession = Depends(get_db),
):
    """Admin: export revenue report as CSV or JSON.

    Combines booking revenue and wallet top-up data for a comprehensive view.
    """
    dt_from = _parse_date(date_from)
    dt_to = _parse_date(date_to)

    # --- Booking revenue ---
    booking_stmt = select(Booking)
    if dt_from:
        booking_stmt = booking_stmt.where(Booking.created_at >= dt_from)
    if dt_to:
        booking_stmt = booking_stmt.where(Booking.created_at <= dt_to)
    booking_stmt = booking_stmt.order_by(Booking.created_at.desc())

    booking_result = await db.execute(booking_stmt)
    bookings = booking_result.scalars().all()

    booking_headers = [
        "booking_id", "user_id", "booking_type", "status", "total_amount",
        "paid_amount", "currency", "cashback_earned", "created_at",
    ]

    booking_rows = [
        [
            b.id, b.user_id, b.booking_type, b.status, b.total_amount,
            b.paid_amount, b.currency, b.cashback_earned, b.created_at,
        ]
        for b in bookings
    ]

    # --- Summary stats ---
    total_revenue = sum(b.paid_amount or 0 for b in bookings)
    total_bookings = len(bookings)
    total_cashback = sum(b.cashback_earned or 0 for b in bookings)

    if format == "json":
        return {
            "summary": {
                "total_revenue": total_revenue,
                "total_bookings": total_bookings,
                "total_cashback_given": total_cashback,
                "date_from": date_from,
                "date_to": date_to,
            },
            "bookings": [
                {h: _serialize_value(v) for h, v in zip(booking_headers, row)}
                for row in booking_rows
            ],
        }

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["--- Revenue Summary ---"])
    writer.writerow(["total_revenue", "total_bookings", "total_cashback_given", "date_from", "date_to"])
    writer.writerow([total_revenue, total_bookings, total_cashback, date_from or "", date_to or ""])
    writer.writerow([])
    writer.writerow(["--- Booking Details ---"])
    writer.writerow(booking_headers)
    for row in booking_rows:
        writer.writerow([_serialize_value(v) for v in row])
    buf.seek(0)

    return _csv_response(buf, "revenue_export.csv")
