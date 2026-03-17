"""Tests for BookingService — direct service-layer tests."""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.booking import Booking, BookingStatus, BookingType, HotelBooking, FlightBooking
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.notification import Notification
from app.models.user import User
from app.models.destination import Destination
from app.services.booking_service import (
    BookingService,
    CreateBookingRequest,
    HotelBookingData,
    FlightBookingData,
    CASHBACK_RATE,
    POINTS_PER_DOLLAR,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _start():
    return datetime.now(timezone.utc) + timedelta(days=30)


def _end():
    return datetime.now(timezone.utc) + timedelta(days=37)


def _base_request(**overrides) -> CreateBookingRequest:
    defaults = dict(
        booking_type=BookingType.TRIP,
        total_amount=25000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
    )
    defaults.update(overrides)
    return CreateBookingRequest(**defaults)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_booking_success(
    db: AsyncSession, test_user: User, test_destination: Destination,
):
    """BookingService.create_booking returns a result with correct fields."""
    svc = BookingService(db)
    request = _base_request(destination_id=test_destination.id)
    result = await svc.create_booking(test_user, request)

    assert result.status == "pending"
    assert result.total_amount == 25000.0
    assert result.paid_amount == 0.0
    assert result.booking_reference.startswith("BK")

    # Verify the booking row exists in DB
    booking = (await db.execute(
        select(Booking).where(Booking.id == result.booking_id)
    )).scalars().first()
    assert booking is not None
    assert booking.user_id == test_user.id
    assert booking.destination_id == test_destination.id


@pytest.mark.asyncio
async def test_create_booking_with_hotel(
    db: AsyncSession, test_user: User,
):
    """Booking with hotel sub-booking creates HotelBooking row."""
    svc = BookingService(db)
    hotel = HotelBookingData(
        hotel_name="Safari Lodge",
        hotel_star_rating=4,
        room_type="Deluxe",
        room_count=1,
        check_in_date=_start(),
        check_out_date=_end(),
        nights=7,
        price_per_night=3500.0,
        includes_breakfast=True,
    )
    request = _base_request(hotel_booking=hotel)
    result = await svc.create_booking(test_user, request)

    # Verify hotel sub-booking
    hb = (await db.execute(
        select(HotelBooking).where(HotelBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert hb is not None
    assert hb.hotel_name == "Safari Lodge"
    assert hb.includes_breakfast is True


@pytest.mark.asyncio
async def test_create_booking_with_flight(
    db: AsyncSession, test_user: User,
):
    """Booking with flight sub-booking creates FlightBooking row."""
    svc = BookingService(db)
    flight = FlightBookingData(
        airline="Kenya Airways",
        flight_number="KQ100",
        departure_airport="NBO",
        arrival_airport="MBA",
        departure_time=_start(),
        arrival_time=_start() + timedelta(hours=1),
        cabin_class="economy",
        price=8500.0,
    )
    request = _base_request(flight_booking=flight, booking_type=BookingType.FLIGHT)
    result = await svc.create_booking(test_user, request)

    fb = (await db.execute(
        select(FlightBooking).where(FlightBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert fb is not None
    assert fb.airline == "Kenya Airways"
    assert fb.flight_number == "KQ100"


@pytest.mark.asyncio
async def test_booking_payment_auto_confirms(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """Full payment triggers CONFIRMED status and awards cashback."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)

    result = await svc.process_payment(
        test_user, created.booking_id, amount=10000.0, payment_method="card",
    )

    assert result.status == "confirmed"
    assert result.paid_amount == 10000.0
    expected_cashback = round(10000.0 * CASHBACK_RATE, 2)
    assert result.cashback_earned == expected_cashback
    assert result.points_earned == int(10000.0 * POINTS_PER_DOLLAR)

    # Verify wallet received cashback
    txn = (await db.execute(
        select(WalletTransaction).where(
            WalletTransaction.wallet_id == test_wallet.id,
            WalletTransaction.type == WalletTransactionType.CASHBACK,
        )
    )).scalars().first()
    assert txn is not None
    assert txn.amount == expected_cashback


@pytest.mark.asyncio
async def test_cancel_booking_refunds_wallet(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """Cancelling a paid booking refunds the wallet."""
    svc = BookingService(db)
    initial_balance = test_wallet.balance

    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=5000.0)

    # Cancel and check refund
    cancel_result = await svc.cancel_booking(test_user, created.booking_id, reason="changed plans")
    assert cancel_result.status == "cancelled"

    await db.refresh(test_wallet)
    # Balance should be initial + cashback + refund
    cashback = round(5000.0 * CASHBACK_RATE, 2)
    expected = initial_balance + cashback + 5000.0
    assert abs(test_wallet.balance - expected) < 0.01

    # Refund transaction recorded
    refund_txn = (await db.execute(
        select(WalletTransaction).where(
            WalletTransaction.wallet_id == test_wallet.id,
            WalletTransaction.type == WalletTransactionType.REFUND,
        )
    )).scalars().first()
    assert refund_txn is not None
    assert refund_txn.amount == 5000.0


@pytest.mark.asyncio
async def test_get_booking_by_reference(
    db: AsyncSession, test_user: User,
):
    """get_booking returns the correct booking by ID."""
    svc = BookingService(db)
    request = _base_request(total_amount=12000.0)
    created = await svc.create_booking(test_user, request)

    booking = await svc.get_booking(test_user.id, created.booking_id)
    assert booking.id == created.booking_id
    assert booking.booking_reference == created.booking_reference
    assert booking.total_amount == 12000.0


@pytest.mark.asyncio
async def test_list_user_bookings_with_filters(
    db: AsyncSession, test_user: User, test_user2: User,
):
    """list_bookings respects user scoping and status filter."""
    svc = BookingService(db)

    # Create bookings for test_user
    await svc.create_booking(test_user, _base_request(total_amount=1000.0))
    r2 = await svc.create_booking(test_user, _base_request(total_amount=2000.0))
    await svc.confirm_booking(test_user, r2.booking_id)

    # Create booking for test_user2
    svc2 = BookingService(db)
    await svc2.create_booking(test_user2, _base_request(total_amount=3000.0))

    # All bookings for test_user
    bookings, total = await svc.list_bookings(test_user.id)
    assert total == 2
    assert len(bookings) == 2

    # Filter by pending status
    pending, pending_total = await svc.list_bookings(test_user.id, status="pending")
    assert pending_total == 1

    # Filter by confirmed status
    confirmed, confirmed_total = await svc.list_bookings(test_user.id, status="confirmed")
    assert confirmed_total == 1


@pytest.mark.asyncio
async def test_booking_stats(
    db: AsyncSession, test_user: User, test_wallet: Wallet,
):
    """get_booking_stats returns correct aggregate values."""
    svc = BookingService(db)

    r1 = await svc.create_booking(test_user, _base_request(total_amount=10000.0))
    await svc.process_payment(test_user, r1.booking_id, amount=10000.0)

    r2 = await svc.create_booking(test_user, _base_request(total_amount=5000.0))
    await svc.process_payment(test_user, r2.booking_id, amount=5000.0)

    stats = await svc.get_booking_stats(test_user.id)
    assert stats["total_bookings"] == 2
    assert stats["total_spent"] == 15000.0
    expected_cashback = round(10000.0 * CASHBACK_RATE, 2) + round(5000.0 * CASHBACK_RATE, 2)
    assert abs(stats["total_cashback"] - expected_cashback) < 0.01
