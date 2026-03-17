"""Booking orchestration service.

Manages the full booking lifecycle: creation, payment processing,
notification dispatch, wallet/cashback updates, and cancellation flows.
"""

import uuid
import json
import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.models.booking import (
    Booking,
    BookingStatus,
    BookingType,
    HotelBooking,
    FlightBooking,
    CarBooking,
    TravelInsurance,
)
from app.models.destination import Destination
from app.models.user import User, ActivityLog
from app.models.notification import Notification
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Request / response DTOs
# ---------------------------------------------------------------------------

class HotelBookingData(BaseModel):
    hotel_name: str
    hotel_address: Optional[str] = None
    hotel_star_rating: int = 3
    room_type: str = "Standard"
    room_count: int = 1
    check_in_date: datetime
    check_out_date: datetime
    nights: int
    price_per_night: float
    includes_breakfast: bool = False
    includes_airport_transfer: bool = False
    amenities: Optional[str] = None


class FlightBookingData(BaseModel):
    airline: str
    flight_number: str
    departure_airport: str
    arrival_airport: str
    departure_time: datetime
    arrival_time: datetime
    cabin_class: str = "economy"
    seat_number: Optional[str] = None
    baggage_allowance: Optional[str] = None
    is_round_trip: bool = False
    return_flight_number: Optional[str] = None
    return_departure_time: Optional[datetime] = None
    return_arrival_time: Optional[datetime] = None
    price: float


class CarBookingData(BaseModel):
    provider: str
    vehicle_type: str
    vehicle_model: Optional[str] = None
    pickup_location: str
    dropoff_location: str
    pickup_time: datetime
    dropoff_time: datetime
    daily_rate: float
    total_days: int
    includes_insurance: bool = False
    includes_gps: bool = False
    fuel_policy: str = "full-to-full"
    driver_age_min: int = 21


class InsuranceData(BaseModel):
    plan_name: str
    coverage_type: str
    premium_amount: float
    coverage_amount: float
    includes_medical: bool = True
    includes_cancellation: bool = True
    includes_baggage: bool = False
    includes_flight_delay: bool = False


class CreateBookingRequest(BaseModel):
    """Full booking creation payload."""
    destination_id: Optional[UUID] = None
    booking_type: BookingType = BookingType.TRIP
    total_amount: float
    currency: str = "USD"
    start_date: datetime
    end_date: datetime
    travelers_count: int = 1
    special_requests: Optional[str] = None
    payment_method: Optional[str] = None
    hotel_booking: Optional[HotelBookingData] = None
    flight_booking: Optional[FlightBookingData] = None
    car_booking: Optional[CarBookingData] = None
    insurance: Optional[InsuranceData] = None


class BookingResult(BaseModel):
    """Returned after booking creation / mutation."""
    booking_id: UUID
    booking_reference: str
    status: str
    total_amount: float
    paid_amount: float
    cashback_earned: float
    points_earned: int
    message: str


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

CASHBACK_RATE = 0.03  # 3 % cashback on bookings
POINTS_PER_DOLLAR = 10  # 10 points per USD spent


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class BookingService:
    """Orchestrates the complete booking lifecycle.

    Typical flow:
        1. create_booking  -> Booking row + sub-bookings
        2. process_payment -> update paid_amount, confirm if fully paid
        3. _award_cashback -> credit wallet + record wallet txn
        4. _send_booking_notification -> create in-app notification
        5. _log_activity   -> create activity log entry
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def create_booking(
        self,
        user: User,
        request: CreateBookingRequest,
    ) -> BookingResult:
        """Create a new booking with optional sub-bookings (hotel, flight, car, insurance).

        Does *not* auto-commit -- caller is expected to commit (or the
        FastAPI ``get_db`` dependency does it on success).
        """
        booking_ref = self._generate_reference(user.id)

        booking = Booking(
            user_id=user.id,
            destination_id=request.destination_id,
            booking_type=request.booking_type,
            total_amount=request.total_amount,
            start_date=request.start_date,
            end_date=request.end_date,
            travelers_count=request.travelers_count,
            special_requests=request.special_requests,
            payment_method=request.payment_method,
            booking_reference=booking_ref,
            currency=request.currency,
        )
        self.db.add(booking)
        await self.db.flush()

        # Attach sub-bookings -----------------------------------------------
        if request.hotel_booking:
            self.db.add(HotelBooking(
                booking_id=booking.id,
                **request.hotel_booking.model_dump(),
            ))

        if request.flight_booking:
            self.db.add(FlightBooking(
                booking_id=booking.id,
                **request.flight_booking.model_dump(),
            ))

        if request.car_booking:
            self.db.add(CarBooking(
                booking_id=booking.id,
                **request.car_booking.model_dump(),
            ))

        if request.insurance:
            self.db.add(TravelInsurance(
                booking_id=booking.id,
                **request.insurance.model_dump(),
            ))

        await self.db.flush()

        # Activity log
        await self._log_activity(
            user_id=user.id,
            action="create_booking",
            resource_type="booking",
            resource_id=str(booking.id),
            details=json.dumps({
                "booking_ref": booking_ref,
                "type": request.booking_type.value,
                "amount": request.total_amount,
            }),
        )

        # In-app notification
        await self._send_booking_notification(
            user_id=user.id,
            title="Booking Created",
            message=(
                f"Your {request.booking_type.value} booking ({booking_ref}) "
                f"for {request.currency} {request.total_amount:,.2f} has been created."
            ),
            notification_type="booking_created",
            action_url=f"/bookings/{booking.id}",
        )

        logger.info(
            "Booking created: ref=%s user=%s amount=%s",
            booking_ref, user.id, request.total_amount,
        )

        return BookingResult(
            booking_id=booking.id,
            booking_reference=booking_ref,
            status=booking.status.value,
            total_amount=booking.total_amount,
            paid_amount=booking.paid_amount,
            cashback_earned=booking.cashback_earned,
            points_earned=booking.points_earned,
            message="Booking created successfully",
        )

    async def process_payment(
        self,
        user: User,
        booking_id: UUID,
        amount: float,
        payment_method: str = "card",
        payment_reference: Optional[str] = None,
    ) -> BookingResult:
        """Record a payment against a booking.

        When the booking is fully paid the status moves to CONFIRMED,
        cashback is awarded, and a notification is dispatched.
        """
        booking = await self._get_user_booking(booking_id, user.id)

        remaining = booking.total_amount - booking.paid_amount
        if amount > remaining + 0.01:  # small tolerance for float rounding
            raise ValueError(
                f"Payment amount ({amount}) exceeds remaining balance ({remaining})"
            )

        booking.paid_amount += amount
        booking.payment_method = payment_method
        if payment_reference:
            booking.payment_reference = payment_reference

        fully_paid = booking.paid_amount >= booking.total_amount
        if fully_paid:
            booking.status = BookingStatus.CONFIRMED
            booking.confirmed_at = datetime.now(timezone.utc)

            # Award cashback and points
            cashback = await self._award_cashback(user.id, booking)
            booking.cashback_earned = cashback
            booking.points_earned = int(booking.total_amount * POINTS_PER_DOLLAR)

        await self.db.flush()

        # Notification
        if fully_paid:
            await self._send_booking_notification(
                user_id=user.id,
                title="Booking Confirmed",
                message=(
                    f"Your booking {booking.booking_reference} is confirmed! "
                    f"Cashback: {booking.currency} {booking.cashback_earned:,.2f}"
                ),
                notification_type="booking_confirmed",
                action_url=f"/bookings/{booking.id}",
            )

        await self._log_activity(
            user_id=user.id,
            action="process_payment",
            resource_type="booking",
            resource_id=str(booking.id),
            details=json.dumps({"amount": amount, "method": payment_method}),
        )

        logger.info(
            "Payment processed: booking=%s amount=%s fully_paid=%s",
            booking_id, amount, fully_paid,
        )

        return BookingResult(
            booking_id=booking.id,
            booking_reference=booking.booking_reference or "",
            status=booking.status.value,
            total_amount=booking.total_amount,
            paid_amount=booking.paid_amount,
            cashback_earned=booking.cashback_earned,
            points_earned=booking.points_earned,
            message="Payment processed" + (" and booking confirmed" if fully_paid else ""),
        )

    async def confirm_booking(self, user: User, booking_id: UUID) -> BookingResult:
        """Manually confirm a pending booking (e.g. admin override)."""
        booking = await self._get_user_booking(booking_id, user.id)

        if booking.status != BookingStatus.PENDING:
            raise ValueError("Only pending bookings can be confirmed")

        booking.status = BookingStatus.CONFIRMED
        booking.confirmed_at = datetime.now(timezone.utc)
        await self.db.flush()

        await self._send_booking_notification(
            user_id=user.id,
            title="Booking Confirmed",
            message=f"Your booking {booking.booking_reference} has been confirmed.",
            notification_type="booking_confirmed",
            action_url=f"/bookings/{booking.id}",
        )

        return self._to_result(booking, "Booking confirmed successfully")

    async def cancel_booking(
        self,
        user: User,
        booking_id: UUID,
        reason: Optional[str] = None,
    ) -> BookingResult:
        """Cancel a booking and optionally refund to wallet.

        Completed and already-cancelled bookings cannot be cancelled.
        If the booking was paid, the paid amount is refunded to the user's wallet.
        """
        booking = await self._get_user_booking(booking_id, user.id)

        if booking.status in (BookingStatus.CANCELLED, BookingStatus.COMPLETED):
            raise ValueError("Cannot cancel completed or already-cancelled bookings")

        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = datetime.now(timezone.utc)
        booking.cancellation_reason = reason

        refund_amount = booking.paid_amount
        if refund_amount > 0:
            await self._refund_to_wallet(user.id, refund_amount, booking)

        await self.db.flush()

        await self._send_booking_notification(
            user_id=user.id,
            title="Booking Cancelled",
            message=(
                f"Booking {booking.booking_reference} cancelled."
                + (f" Refund: {booking.currency} {refund_amount:,.2f}" if refund_amount else "")
            ),
            notification_type="booking_cancelled",
            action_url=f"/bookings/{booking.id}",
        )

        await self._log_activity(
            user_id=user.id,
            action="cancel_booking",
            resource_type="booking",
            resource_id=str(booking.id),
            details=json.dumps({"reason": reason, "refund": refund_amount}),
        )

        logger.info("Booking cancelled: %s refund=%s", booking_id, refund_amount)

        return self._to_result(booking, "Booking cancelled successfully")

    async def complete_booking(self, user: User, booking_id: UUID) -> BookingResult:
        """Mark an in-progress booking as completed."""
        booking = await self._get_user_booking(booking_id, user.id)

        if booking.status not in (BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS):
            raise ValueError("Only confirmed or in-progress bookings can be completed")

        booking.status = BookingStatus.COMPLETED
        booking.completed_at = datetime.now(timezone.utc)
        await self.db.flush()

        await self._send_booking_notification(
            user_id=user.id,
            title="Trip Completed",
            message=f"Your trip ({booking.booking_reference}) is marked as completed. We hope you enjoyed it!",
            notification_type="booking_completed",
            action_url=f"/bookings/{booking.id}",
        )

        return self._to_result(booking, "Booking completed")

    async def get_booking(self, user_id: UUID, booking_id: UUID) -> Booking:
        """Fetch a single booking owned by *user_id*."""
        return await self._get_user_booking(booking_id, user_id)

    async def list_bookings(
        self,
        user_id: UUID,
        *,
        status: Optional[str] = None,
        booking_type: Optional[str] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list[Booking], int]:
        """Return paginated bookings and total count for a user."""
        base = select(Booking).where(Booking.user_id == user_id)

        if status:
            base = base.where(Booking.status == status)
        if booking_type:
            base = base.where(Booking.booking_type == booking_type)

        count_stmt = select(func.count()).select_from(base.subquery())
        total = (await self.db.execute(count_stmt)).scalar() or 0

        rows_stmt = base.order_by(desc(Booking.created_at)).offset(skip).limit(limit)
        rows = (await self.db.execute(rows_stmt)).scalars().all()

        return list(rows), total

    async def get_booking_stats(self, user_id: UUID) -> dict:
        """Summary statistics for a user's bookings."""
        base = select(Booking).where(Booking.user_id == user_id)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        total_spent = (await self.db.execute(
            select(func.coalesce(func.sum(Booking.paid_amount), 0.0))
            .where(Booking.user_id == user_id)
        )).scalar() or 0.0

        total_cashback = (await self.db.execute(
            select(func.coalesce(func.sum(Booking.cashback_earned), 0.0))
            .where(Booking.user_id == user_id)
        )).scalar() or 0.0

        return {
            "total_bookings": total,
            "total_spent": float(total_spent),
            "total_cashback": float(total_cashback),
        }

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    async def _get_user_booking(self, booking_id: UUID, user_id: UUID) -> Booking:
        stmt = select(Booking).where(
            and_(Booking.id == booking_id, Booking.user_id == user_id)
        )
        result = await self.db.execute(stmt)
        booking = result.scalars().first()
        if not booking:
            raise ValueError("Booking not found")
        return booking

    async def _award_cashback(self, user_id: UUID, booking: Booking) -> float:
        """Credit cashback to the user's wallet (creates wallet if needed)."""
        cashback = round(booking.total_amount * CASHBACK_RATE, 2)
        if cashback <= 0:
            return 0.0

        wallet = await self._get_or_create_wallet(user_id)
        wallet.balance += cashback
        wallet.total_deposited += cashback

        self.db.add(WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.CASHBACK,
            amount=cashback,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=f"Cashback for booking {booking.booking_reference}",
            reference=f"CB-{booking.booking_reference}",
        ))

        return cashback

    async def _refund_to_wallet(
        self, user_id: UUID, amount: float, booking: Booking,
    ) -> None:
        """Refund *amount* into the user's wallet."""
        wallet = await self._get_or_create_wallet(user_id)
        wallet.balance += amount
        wallet.total_withdrawn += amount  # mirrors payment_service convention

        self.db.add(WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.REFUND,
            amount=amount,
            balance_after=wallet.balance,
            currency=wallet.currency,
            description=f"Refund for cancelled booking {booking.booking_reference}",
            reference=f"REF-{booking.booking_reference}",
        ))

    async def _get_or_create_wallet(self, user_id: UUID) -> Wallet:
        stmt = select(Wallet).where(Wallet.user_id == user_id)
        wallet = (await self.db.execute(stmt)).scalars().first()
        if not wallet:
            wallet = Wallet(user_id=user_id)
            self.db.add(wallet)
            await self.db.flush()
        return wallet

    async def _send_booking_notification(
        self,
        user_id: UUID,
        title: str,
        message: str,
        notification_type: str,
        action_url: Optional[str] = None,
    ) -> None:
        self.db.add(Notification(
            user_id=user_id,
            title=title,
            message=message,
            notification_type=notification_type,
            action_url=action_url,
        ))

    async def _log_activity(
        self,
        user_id: UUID,
        action: str,
        resource_type: str,
        resource_id: str,
        details: Optional[str] = None,
    ) -> None:
        self.db.add(ActivityLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            details=details,
        ))

    @staticmethod
    def _generate_reference(user_id: UUID) -> str:
        ts = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
        short_uid = user_id.hex[:8].upper()
        return f"BK{ts}{short_uid}"

    def _to_result(self, booking: Booking, message: str) -> BookingResult:
        return BookingResult(
            booking_id=booking.id,
            booking_reference=booking.booking_reference or "",
            status=booking.status.value,
            total_amount=booking.total_amount,
            paid_amount=booking.paid_amount,
            cashback_earned=booking.cashback_earned,
            points_earned=booking.points_earned,
            message=message,
        )
