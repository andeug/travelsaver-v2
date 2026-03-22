"""Booking orchestration service.

Manages the full booking lifecycle: creation, payment processing,
notification dispatch, wallet/cashback updates, cancellation flows,
group bookings, and timeline tracking.
"""

import secrets
import uuid
import json
import logging
from datetime import datetime, timezone, timedelta
from typing import Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_
from sqlalchemy.orm import selectinload

from app.models.booking import (
    Booking,
    BookingStatus,
    BookingType,
    HotelBooking,
    FlightBooking,
    CarBooking,
    TravelInsurance,
    GroupBookingStatus,
    GroupBookingParticipant,
)
from app.models.booking_timeline import BookingTimeline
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


class ParticipantData(BaseModel):
    email: str
    share_amount: Optional[float] = None


class CreateGroupBookingRequest(BaseModel):
    """Payload for creating a group booking."""
    destination_id: Optional[UUID] = None
    booking_type: BookingType = BookingType.TRIP
    total_amount: float
    currency: str = "USD"
    start_date: datetime
    end_date: datetime
    travelers_count: int = 1
    special_requests: Optional[str] = None
    payment_method: Optional[str] = None
    participants: list[ParticipantData]
    split_evenly: bool = True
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


class GroupBookingResult(BaseModel):
    """Returned after group booking creation."""
    booking_id: UUID
    booking_reference: str
    invite_code: str
    status: str
    group_status: str
    total_amount: float
    organizer_share: float
    participants: list[dict]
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
    # Timeline helper
    # ------------------------------------------------------------------

    async def _record_timeline(
        self,
        booking_id: UUID,
        status: str,
        note: Optional[str] = None,
        created_by: Optional[UUID] = None,
    ) -> None:
        """Create a timeline entry for a booking event."""
        entry = BookingTimeline(
            booking_id=booking_id,
            status=status,
            note=note,
            created_by=created_by,
        )
        self.db.add(entry)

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
        # Validate dates
        if request.start_date and request.end_date and request.end_date <= request.start_date:
            raise ValueError("End date must be after start date")
        if request.total_amount is not None and request.total_amount <= 0:
            raise ValueError("Total amount must be greater than zero")
        if request.travelers_count is not None and request.travelers_count < 1:
            raise ValueError("At least one traveler is required")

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

        # Timeline: booking created
        await self._record_timeline(
            booking.id, "created",
            note=f"Booking {booking_ref} created for {request.currency} {request.total_amount:,.2f}",
            created_by=user.id,
        )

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

        # Timeline: payment received
        if fully_paid:
            await self._record_timeline(
                booking.id, "payment_full",
                note=f"Full payment received: {booking.currency} {amount:,.2f} via {payment_method}. Booking confirmed.",
                created_by=user.id,
            )
            await self._record_timeline(
                booking.id, "confirmed",
                note="Booking confirmed after full payment.",
                created_by=user.id,
            )
        else:
            await self._record_timeline(
                booking.id, "payment_partial",
                note=f"Partial payment received: {booking.currency} {amount:,.2f} via {payment_method}. Remaining: {booking.currency} {booking.total_amount - booking.paid_amount:,.2f}",
                created_by=user.id,
            )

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

        # Timeline: confirmed
        await self._record_timeline(
            booking.id, "confirmed",
            note="Booking manually confirmed.",
            created_by=user.id,
        )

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
        """Cancel a booking with refund based on cancellation policy.

        Refund policy:
        - Within 24 hours of creation: 100% refund
        - 7+ days before trip start: 90% refund
        - 3-7 days before trip start: 50% refund
        - Less than 3 days before trip start: 0% refund

        Completed and already-cancelled bookings cannot be cancelled.
        """
        booking = await self._get_user_booking(booking_id, user.id)

        if booking.status in (BookingStatus.CANCELLED, BookingStatus.COMPLETED):
            raise ValueError("Cannot cancel completed or already-cancelled bookings")

        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = datetime.now(timezone.utc)
        booking.cancellation_reason = reason

        # Calculate refund based on policy
        refund_pct = self._calculate_refund_percentage(booking)
        refund_amount = round(booking.paid_amount * refund_pct / 100.0, 2)

        booking.refund_percentage = refund_pct
        booking.refund_amount = refund_amount

        if refund_amount > 0:
            await self._refund_to_wallet(user.id, refund_amount, booking)

        await self.db.flush()

        # Timeline: cancelled
        await self._record_timeline(
            booking.id, "cancelled",
            note=(
                f"Booking cancelled. Reason: {reason or 'N/A'}. "
                f"Refund: {refund_pct}% = {booking.currency} {refund_amount:,.2f}"
            ),
            created_by=user.id,
        )

        if refund_amount > 0:
            await self._record_timeline(
                booking.id, "refund_processed",
                note=f"Refund of {booking.currency} {refund_amount:,.2f} ({refund_pct}%) processed to wallet.",
                created_by=user.id,
            )

        refund_detail = ""
        if refund_pct == 100:
            refund_detail = f" Full refund: {booking.currency} {refund_amount:,.2f}"
        elif refund_pct > 0:
            refund_detail = f" Partial refund ({refund_pct}%): {booking.currency} {refund_amount:,.2f}"
        else:
            refund_detail = " No refund eligible per cancellation policy."

        await self._send_booking_notification(
            user_id=user.id,
            title="Booking Cancelled",
            message=(
                f"Booking {booking.booking_reference} cancelled.{refund_detail}"
            ),
            notification_type="booking_cancelled",
            action_url=f"/bookings/{booking.id}",
        )

        await self._log_activity(
            user_id=user.id,
            action="cancel_booking",
            resource_type="booking",
            resource_id=str(booking.id),
            details=json.dumps({
                "reason": reason,
                "refund_percentage": refund_pct,
                "refund_amount": refund_amount,
            }),
        )

        logger.info(
            "Booking cancelled: %s refund=%s%% amount=%s",
            booking_id, refund_pct, refund_amount,
        )

        return self._to_result(booking, "Booking cancelled successfully")

    async def complete_booking(self, user: User, booking_id: UUID) -> BookingResult:
        """Mark an in-progress booking as completed."""
        booking = await self._get_user_booking(booking_id, user.id)

        if booking.status not in (BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS):
            raise ValueError("Only confirmed or in-progress bookings can be completed")

        booking.status = BookingStatus.COMPLETED
        booking.completed_at = datetime.now(timezone.utc)
        await self.db.flush()

        # Timeline: completed
        await self._record_timeline(
            booking.id, "completed",
            note="Booking marked as completed.",
            created_by=user.id,
        )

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
    # Group booking methods
    # ------------------------------------------------------------------

    async def create_group_booking(
        self,
        organizer: User,
        request: CreateGroupBookingRequest,
    ) -> GroupBookingResult:
        """Create a group booking with a parent booking for the organizer and
        linked participant records.

        Payment is split evenly (default) or by custom share amounts.
        Invitation notifications are sent to each participant.
        """
        if not request.participants:
            raise ValueError("At least one participant is required for a group booking")

        participant_count = len(request.participants) + 1  # +1 for organizer
        booking_ref = self._generate_reference(organizer.id)
        invite_code = self._generate_invite_code()

        # Calculate shares
        if request.split_evenly:
            per_person = round(request.total_amount / participant_count, 2)
            organizer_share = request.total_amount - (per_person * len(request.participants))
            shares = [per_person] * len(request.participants)
        else:
            # Custom amounts from participants; organizer gets the remainder
            shares = []
            total_participant_share = 0.0
            for p in request.participants:
                if p.share_amount is None:
                    raise ValueError(
                        f"share_amount required for participant {p.email} when split_evenly=false"
                    )
                shares.append(p.share_amount)
                total_participant_share += p.share_amount
            if total_participant_share > request.total_amount:
                raise ValueError("Participant shares exceed total booking amount")
            organizer_share = round(request.total_amount - total_participant_share, 2)

        # Create parent booking for organizer
        parent = Booking(
            user_id=organizer.id,
            destination_id=request.destination_id,
            booking_type=request.booking_type,
            total_amount=organizer_share,
            start_date=request.start_date,
            end_date=request.end_date,
            travelers_count=participant_count,
            special_requests=request.special_requests,
            payment_method=request.payment_method,
            booking_reference=booking_ref,
            currency=request.currency,
            is_group_booking=True,
            group_status=GroupBookingStatus.PENDING.value,
            invite_code=invite_code,
        )
        self.db.add(parent)
        await self.db.flush()

        # Attach sub-bookings to parent
        if request.hotel_booking:
            self.db.add(HotelBooking(
                booking_id=parent.id, **request.hotel_booking.model_dump(),
            ))
        if request.flight_booking:
            self.db.add(FlightBooking(
                booking_id=parent.id, **request.flight_booking.model_dump(),
            ))
        if request.car_booking:
            self.db.add(CarBooking(
                booking_id=parent.id, **request.car_booking.model_dump(),
            ))
        if request.insurance:
            self.db.add(TravelInsurance(
                booking_id=parent.id, **request.insurance.model_dump(),
            ))

        # Create participant records and send invitations
        participant_results = []
        for p_data, share in zip(request.participants, shares):
            # Check if participant already has an account
            stmt = select(User).where(User.email == p_data.email)
            existing_user = (await self.db.execute(stmt)).scalars().first()

            participant = GroupBookingParticipant(
                booking_id=parent.id,
                user_id=existing_user.id if existing_user else None,
                email=p_data.email,
                status="invited",
                share_amount=share,
            )
            self.db.add(participant)

            participant_results.append({
                "email": p_data.email,
                "share_amount": share,
                "status": "invited",
                "has_account": existing_user is not None,
            })

            # Send invitation notification to existing users
            if existing_user:
                await self._send_booking_notification(
                    user_id=existing_user.id,
                    title="Group Booking Invitation",
                    message=(
                        f"{organizer.first_name} {organizer.last_name} invited you to a group booking "
                        f"({booking_ref}). Your share: {request.currency} {share:,.2f}. "
                        f"Use invite code: {invite_code}"
                    ),
                    notification_type="group_booking_invite",
                    action_url=f"/bookings/group/{parent.id}/join",
                )

        await self.db.flush()

        # Timeline: group booking created
        await self._record_timeline(
            parent.id, "created",
            note=(
                f"Group booking {booking_ref} created by {organizer.email} "
                f"with {len(request.participants)} participants. "
                f"Total: {request.currency} {request.total_amount:,.2f}"
            ),
            created_by=organizer.id,
        )

        # Activity log
        await self._log_activity(
            user_id=organizer.id,
            action="create_group_booking",
            resource_type="booking",
            resource_id=str(parent.id),
            details=json.dumps({
                "booking_ref": booking_ref,
                "invite_code": invite_code,
                "participant_count": len(request.participants),
                "total_amount": request.total_amount,
            }),
        )

        # Notification for organizer
        await self._send_booking_notification(
            user_id=organizer.id,
            title="Group Booking Created",
            message=(
                f"Your group booking ({booking_ref}) has been created. "
                f"Invite code: {invite_code}. Your share: {request.currency} {organizer_share:,.2f}"
            ),
            notification_type="group_booking_created",
            action_url=f"/bookings/group/{parent.id}",
        )

        logger.info(
            "Group booking created: ref=%s organizer=%s participants=%d",
            booking_ref, organizer.id, len(request.participants),
        )

        return GroupBookingResult(
            booking_id=parent.id,
            booking_reference=booking_ref,
            invite_code=invite_code,
            status=parent.status.value,
            group_status=parent.group_status,
            total_amount=request.total_amount,
            organizer_share=organizer_share,
            participants=participant_results,
            message="Group booking created successfully",
        )

    async def get_group_booking(self, booking_id: UUID) -> dict:
        """Return parent booking with all child bookings and participants."""
        stmt = (
            select(Booking)
            .where(and_(Booking.id == booking_id, Booking.is_group_booking == True))
            .options(
                selectinload(Booking.participants),
                selectinload(Booking.child_bookings),
                selectinload(Booking.timeline_entries),
            )
        )
        result = await self.db.execute(stmt)
        parent = result.scalars().first()
        if not parent:
            raise ValueError("Group booking not found")

        participants_data = []
        for p in parent.participants:
            participants_data.append({
                "id": str(p.id),
                "email": p.email,
                "user_id": str(p.user_id) if p.user_id else None,
                "status": p.status,
                "share_amount": p.share_amount,
                "child_booking_id": str(p.child_booking_id) if p.child_booking_id else None,
                "invited_at": p.invited_at.isoformat() if p.invited_at else None,
                "joined_at": p.joined_at.isoformat() if p.joined_at else None,
            })

        child_bookings_data = []
        for cb in parent.child_bookings:
            child_bookings_data.append({
                "id": str(cb.id),
                "user_id": str(cb.user_id),
                "status": cb.status.value,
                "total_amount": cb.total_amount,
                "paid_amount": cb.paid_amount,
                "booking_reference": cb.booking_reference,
            })

        return {
            "id": str(parent.id),
            "booking_reference": parent.booking_reference,
            "organizer_id": str(parent.user_id),
            "status": parent.status.value,
            "group_status": parent.group_status,
            "total_amount": parent.total_amount,
            "invite_code": parent.invite_code,
            "start_date": parent.start_date.isoformat(),
            "end_date": parent.end_date.isoformat(),
            "travelers_count": parent.travelers_count,
            "participants": participants_data,
            "child_bookings": child_bookings_data,
        }

    async def join_group_booking(
        self,
        user: User,
        invite_code: str,
    ) -> BookingResult:
        """Participant joins a group booking via invite code, creating their child booking."""
        # Find the parent booking by invite code
        stmt = select(Booking).where(
            and_(
                Booking.invite_code == invite_code,
                Booking.is_group_booking == True,
            )
        ).options(selectinload(Booking.participants))
        result = await self.db.execute(stmt)
        parent = result.scalars().first()
        if not parent:
            raise ValueError("Invalid invite code")

        if parent.group_status == GroupBookingStatus.CANCELLED.value:
            raise ValueError("This group booking has been cancelled")

        # Find participant record
        participant = None
        for p in parent.participants:
            if p.email == user.email:
                participant = p
                break

        if not participant:
            raise ValueError("You are not invited to this group booking")

        if participant.status == "joined":
            raise ValueError("You have already joined this group booking")

        # Create a child booking for this participant
        child_ref = self._generate_reference(user.id)
        child = Booking(
            user_id=user.id,
            destination_id=parent.destination_id,
            booking_type=parent.booking_type,
            total_amount=participant.share_amount,
            start_date=parent.start_date,
            end_date=parent.end_date,
            travelers_count=1,
            booking_reference=child_ref,
            currency=parent.currency,
            is_group_booking=False,
            parent_booking_id=parent.id,
        )
        self.db.add(child)
        await self.db.flush()

        # Update participant record
        participant.status = "joined"
        participant.user_id = user.id
        participant.child_booking_id = child.id
        participant.joined_at = datetime.now(timezone.utc)

        # Update group status
        await self._update_group_status(parent)

        await self.db.flush()

        # Timeline: participant joined
        await self._record_timeline(
            parent.id, "participant_joined",
            note=f"{user.email} joined the group booking. Child booking: {child_ref}",
            created_by=user.id,
        )
        await self._record_timeline(
            child.id, "created",
            note=f"Child booking created for group booking {parent.booking_reference}.",
            created_by=user.id,
        )

        # Notify organizer
        await self._send_booking_notification(
            user_id=parent.user_id,
            title="Participant Joined",
            message=f"{user.first_name} {user.last_name} joined your group booking ({parent.booking_reference}).",
            notification_type="group_participant_joined",
            action_url=f"/bookings/group/{parent.id}",
        )

        # Notify participant
        await self._send_booking_notification(
            user_id=user.id,
            title="Joined Group Booking",
            message=(
                f"You've joined the group booking ({parent.booking_reference}). "
                f"Your share: {parent.currency} {participant.share_amount:,.2f}"
            ),
            notification_type="group_booking_joined",
            action_url=f"/bookings/{child.id}",
        )

        logger.info(
            "User %s joined group booking %s (child=%s)",
            user.id, parent.id, child.id,
        )

        return BookingResult(
            booking_id=child.id,
            booking_reference=child_ref,
            status=child.status.value,
            total_amount=child.total_amount,
            paid_amount=child.paid_amount,
            cashback_earned=child.cashback_earned,
            points_earned=child.points_earned,
            message="Successfully joined group booking",
        )

    async def get_group_participants(self, booking_id: UUID) -> list[dict]:
        """List all participants for a group booking."""
        stmt = select(GroupBookingParticipant).where(
            GroupBookingParticipant.booking_id == booking_id,
        )
        result = await self.db.execute(stmt)
        participants = result.scalars().all()

        return [
            {
                "id": str(p.id),
                "email": p.email,
                "user_id": str(p.user_id) if p.user_id else None,
                "status": p.status,
                "share_amount": p.share_amount,
                "child_booking_id": str(p.child_booking_id) if p.child_booking_id else None,
                "invited_at": p.invited_at.isoformat() if p.invited_at else None,
                "joined_at": p.joined_at.isoformat() if p.joined_at else None,
            }
            for p in participants
        ]

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    def _calculate_refund_percentage(self, booking: Booking) -> float:
        """Determine refund percentage based on cancellation policy.

        - Within 24 hours of creation: 100% refund
        - 7+ days before trip start: 90% refund
        - 3-7 days before trip start: 50% refund
        - Less than 3 days before trip start: 0% refund
        """
        now = datetime.now(timezone.utc)

        # Check if within 24 hours of creation
        created = booking.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        if (now - created) <= timedelta(hours=24):
            return 100.0

        # Check days until trip start
        trip_start = booking.start_date
        if trip_start.tzinfo is None:
            trip_start = trip_start.replace(tzinfo=timezone.utc)
        days_until_trip = (trip_start - now).days

        if days_until_trip >= 7:
            return 90.0
        elif days_until_trip >= 3:
            return 50.0
        else:
            return 0.0

    async def _update_group_status(self, parent: Booking) -> None:
        """Recalculate and update the group_status field on the parent booking."""
        stmt = select(GroupBookingParticipant).where(
            GroupBookingParticipant.booking_id == parent.id,
        )
        result = await self.db.execute(stmt)
        participants = result.scalars().all()

        if not participants:
            return

        joined_count = sum(1 for p in participants if p.status == "joined")
        total_count = len(participants)

        if joined_count == 0:
            parent.group_status = GroupBookingStatus.PENDING.value
        elif joined_count == total_count:
            parent.group_status = GroupBookingStatus.ALL_CONFIRMED.value
        else:
            parent.group_status = GroupBookingStatus.PARTIAL.value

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
        ts = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S%f")[:18]  # include microseconds
        short_uid = user_id.hex[:8].upper()
        rand = secrets.token_hex(2).upper()
        return f"BK{ts}{short_uid}{rand}"

    @staticmethod
    def _generate_invite_code() -> str:
        """Generate a short, human-friendly invite code."""
        return f"GRP-{secrets.token_urlsafe(8).upper()}"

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
