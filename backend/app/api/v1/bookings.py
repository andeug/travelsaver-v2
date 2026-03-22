"""Enterprise booking management endpoints: trips, hotels, flights, cars, group bookings."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_

from app.core.database import get_db
from app.models.booking import (
    Booking,
    BookingType,
)
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.services.booking_service import (
    BookingService,
    CreateBookingRequest,
    CreateGroupBookingRequest,
    ParticipantData,
    HotelBookingData,
    FlightBookingData,
    CarBookingData,
    InsuranceData,
)

import logging as _logging
_logger = _logging.getLogger(__name__)


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        elif isinstance(val, _uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d

router = APIRouter(prefix="/bookings", tags=["bookings"])


# Request/Response Schemas
class HotelBookingCreate(BaseModel):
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


class FlightBookingCreate(BaseModel):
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


class CarBookingCreate(BaseModel):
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


class TravelInsuranceCreate(BaseModel):
    plan_name: str
    coverage_type: str
    premium_amount: float
    coverage_amount: float
    includes_medical: bool = True
    includes_cancellation: bool = True
    includes_baggage: bool = False
    includes_flight_delay: bool = False


class BookingCreate(BaseModel):
    destination_id: Optional[UUID] = None
    booking_type: BookingType = BookingType.TRIP
    total_amount: float
    start_date: datetime
    end_date: datetime
    travelers_count: int = 1
    special_requests: Optional[str] = None
    payment_method: Optional[str] = None
    hotel_booking: Optional[HotelBookingCreate] = None
    flight_booking: Optional[FlightBookingCreate] = None
    car_booking: Optional[CarBookingCreate] = None
    insurance: Optional[TravelInsuranceCreate] = None


class ParticipantCreate(BaseModel):
    email: str
    share_amount: Optional[float] = None


class GroupBookingCreate(BaseModel):
    destination_id: Optional[UUID] = None
    booking_type: BookingType = BookingType.TRIP
    total_amount: float
    start_date: datetime
    end_date: datetime
    travelers_count: int = 1
    special_requests: Optional[str] = None
    payment_method: Optional[str] = None
    participants: list[ParticipantCreate]
    split_evenly: bool = True
    hotel_booking: Optional[HotelBookingCreate] = None
    flight_booking: Optional[FlightBookingCreate] = None
    car_booking: Optional[CarBookingCreate] = None
    insurance: Optional[TravelInsuranceCreate] = None


class JoinGroupBookingRequest(BaseModel):
    invite_code: str


class BookingResponse(BaseModel):
    id: UUID
    user_id: UUID
    destination_id: Optional[UUID]
    booking_type: str
    status: str
    total_amount: float
    paid_amount: float
    currency: str
    start_date: datetime
    end_date: datetime
    travelers_count: int
    booking_reference: Optional[str]
    cashback_earned: float
    points_earned: int
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# -------------------------------------------------------------------------
# Standard booking endpoints
# -------------------------------------------------------------------------

@router.post("", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
async def create_booking(
    booking_data: BookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new booking.

    Create a trip, hotel, flight, or car rental booking for the authenticated user.
    Optionally attach hotel, flight, car, and insurance sub-bookings in a single
    request. The booking starts in 'pending' status. Cashback and loyalty points are
    calculated automatically based on the user's tier. Requires authentication.
    """
    service = BookingService(db)

    # Map route-level schemas to service-level DTOs
    request = CreateBookingRequest(
        destination_id=booking_data.destination_id,
        booking_type=booking_data.booking_type,
        total_amount=booking_data.total_amount,
        currency="USD",
        start_date=booking_data.start_date,
        end_date=booking_data.end_date,
        travelers_count=booking_data.travelers_count,
        special_requests=booking_data.special_requests,
        payment_method=booking_data.payment_method,
        hotel_booking=HotelBookingData(**booking_data.hotel_booking.model_dump()) if booking_data.hotel_booking else None,
        flight_booking=FlightBookingData(**booking_data.flight_booking.model_dump()) if booking_data.flight_booking else None,
        car_booking=CarBookingData(**booking_data.car_booking.model_dump()) if booking_data.car_booking else None,
        insurance=InsuranceData(**booking_data.insurance.model_dump()) if booking_data.insurance else None,
    )

    try:
        result = await service.create_booking(current_user, request)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    await db.commit()

    # Publish event for WebSocket real-time updates (non-blocking, best-effort)
    try:
        from app.events.event_bus import event_bus, EventType
        await event_bus.publish(EventType.BOOKING_CREATED, {
            "booking_id": str(result.booking_id),
            "user_id": str(current_user.id),
            "destination_id": str(booking_data.destination_id) if booking_data.destination_id else None,
            "booking_reference": result.booking_reference,
            "amount": result.total_amount,
        })
    except Exception:
        _logger.debug("Failed to publish BOOKING_CREATED event (non-fatal)")

    # Fetch and return the full booking object for response model compatibility
    booking = await service.get_booking(current_user.id, result.booking_id)
    await db.refresh(booking)
    return booking


@router.get("", response_model=PaginatedResponse)
async def list_bookings(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    booking_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List the authenticated user's bookings.

    Returns a paginated list of bookings owned by the current user. Supports optional
    filtering by booking status (pending, confirmed, cancelled, completed) and booking
    type (trip, hotel, flight, car). Results are ordered by creation date descending.
    Requires authentication.
    """
    service = BookingService(db)
    bookings, total = await service.list_bookings(
        current_user.id,
        status=status,
        booking_type=booking_type,
        skip=skip,
        limit=limit,
    )

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(b) for b in bookings]}


@router.get("/{booking_id}", response_model=BookingResponse)
async def get_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get detailed information for a specific booking.

    Returns the full booking record including amounts, dates, status, and earned
    rewards. Returns 404 if the booking does not exist or does not belong to the
    authenticated user. Requires authentication.
    """
    service = BookingService(db)
    try:
        booking = await service.get_booking(current_user.id, booking_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    return booking


@router.put("/{booking_id}/confirm", status_code=status.HTTP_200_OK)
async def confirm_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Confirm a pending booking.

    Transitions the booking from 'pending' to 'confirmed' status. Returns 400 if
    the booking is not in a confirmable state, or 404 if not found.
    Requires authentication.
    """
    service = BookingService(db)
    try:
        result = await service.confirm_booking(current_user, booking_id)
    except ValueError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()

    # Publish event for WebSocket real-time updates
    try:
        from app.events.event_bus import event_bus, EventType
        await event_bus.publish(EventType.BOOKING_CONFIRMED, {
            "booking_id": str(booking_id),
            "user_id": str(current_user.id),
        })
    except Exception:
        _logger.debug("Failed to publish BOOKING_CONFIRMED event (non-fatal)")

    return {"message": "Booking confirmed successfully"}


@router.put("/{booking_id}/cancel", status_code=status.HTTP_200_OK)
async def cancel_booking(
    booking_id: UUID,
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cancel an existing booking.

    Transitions the booking to 'cancelled' status. An optional reason can be
    provided for audit purposes. Refund eligibility depends on the cancellation
    policy:
    - Within 24 hours of creation: 100% refund
    - 7+ days before trip: 90% refund
    - 3-7 days before trip: 50% refund
    - Less than 3 days before trip: no refund

    Returns 400 if the booking cannot be cancelled, or 404 if not found.
    Requires authentication.
    """
    service = BookingService(db)
    try:
        result = await service.cancel_booking(current_user, booking_id, reason=reason)
    except ValueError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()

    # Publish event for WebSocket real-time updates
    try:
        from app.events.event_bus import event_bus, EventType
        await event_bus.publish(EventType.BOOKING_CANCELLED, {
            "booking_id": str(booking_id),
            "user_id": str(current_user.id),
        })
    except Exception:
        _logger.debug("Failed to publish BOOKING_CANCELLED event (non-fatal)")

    return {
        "message": "Booking cancelled successfully",
        "refund_percentage": result.refund_percentage,
        "refund_amount": result.refund_amount,
    }


@router.put("/{booking_id}/payment", status_code=status.HTTP_200_OK)
async def process_payment(
    booking_id: UUID,
    amount: float = Query(..., gt=0),
    payment_method: str = "card",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Process a payment toward a booking.

    Apply a payment of the specified amount to the booking. Supports partial
    payments -- the paid_amount is incremented until it reaches the total. The
    payment_method parameter indicates the funding source (card, wallet, etc.).
    Returns 400 if the amount exceeds the remaining balance, or 404 if not found.
    Requires authentication.
    """
    service = BookingService(db)
    try:
        result = await service.process_payment(
            current_user, booking_id, amount, payment_method=payment_method,
        )
    except ValueError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()

    # Publish event for WebSocket real-time updates
    try:
        from app.events.event_bus import event_bus, EventType
        if result.status == "confirmed":
            await event_bus.publish(EventType.BOOKING_CONFIRMED, {
                "booking_id": str(booking_id),
                "user_id": str(current_user.id),
                "booking_reference": result.booking_reference,
            })
        await event_bus.publish(EventType.PAYMENT_COMPLETED, {
            "booking_id": str(booking_id),
            "user_id": str(current_user.id),
            "amount": amount,
            "currency": "USD",
        })
    except Exception:
        _logger.debug("Failed to publish payment event (non-fatal)")

    return {"message": "Payment processed successfully", "paid_amount": result.paid_amount}


@router.get("/{booking_id}/hotel", response_model=dict)
async def get_hotel_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get hotel sub-booking details for a booking.

    Returns the hotel-specific data (hotel name, room type, check-in/out dates, etc.)
    attached to the parent booking. Returns 404 if the booking or its hotel component
    is not found. Requires authentication.
    """
    service = BookingService(db)
    try:
        booking = await service.get_booking(current_user.id, booking_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hotel booking not found",
        )

    if not booking.hotel_booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hotel booking not found",
        )

    return booking.hotel_booking


@router.get("/{booking_id}/flight", response_model=dict)
async def get_flight_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get flight sub-booking details for a booking.

    Returns the flight-specific data (airline, flight number, departure/arrival, etc.)
    attached to the parent booking. Returns 404 if the booking or its flight component
    is not found. Requires authentication.
    """
    service = BookingService(db)
    try:
        booking = await service.get_booking(current_user.id, booking_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Flight booking not found",
        )

    if not booking.flight_booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Flight booking not found",
        )

    return booking.flight_booking


@router.get("/{booking_id}/car", response_model=dict)
async def get_car_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get car rental sub-booking details for a booking.

    Returns the car-rental-specific data (provider, vehicle type, pickup/dropoff, etc.)
    attached to the parent booking. Returns 404 if the booking or its car component
    is not found. Requires authentication.
    """
    service = BookingService(db)
    try:
        booking = await service.get_booking(current_user.id, booking_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Car booking not found",
        )

    if not booking.car_booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Car booking not found",
        )

    return booking.car_booking


# -------------------------------------------------------------------------
# Group booking endpoints
# -------------------------------------------------------------------------

@router.post("/group", status_code=status.HTTP_201_CREATED)
async def create_group_booking(
    data: GroupBookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a group booking.

    Creates a parent booking for the organizer and linked participant records.
    Payment is split evenly by default, or by custom share amounts when
    split_evenly is false. Each participant receives an invitation notification
    if they have an account. Returns the booking details, invite code, and
    participant list. Requires authentication.
    """
    service = BookingService(db)

    request = CreateGroupBookingRequest(
        destination_id=data.destination_id,
        booking_type=data.booking_type,
        total_amount=data.total_amount,
        currency="USD",
        start_date=data.start_date,
        end_date=data.end_date,
        travelers_count=data.travelers_count,
        special_requests=data.special_requests,
        payment_method=data.payment_method,
        participants=[ParticipantData(email=p.email, share_amount=p.share_amount) for p in data.participants],
        split_evenly=data.split_evenly,
        hotel_booking=HotelBookingData(**data.hotel_booking.model_dump()) if data.hotel_booking else None,
        flight_booking=FlightBookingData(**data.flight_booking.model_dump()) if data.flight_booking else None,
        car_booking=CarBookingData(**data.car_booking.model_dump()) if data.car_booking else None,
        insurance=InsuranceData(**data.insurance.model_dump()) if data.insurance else None,
    )

    try:
        result = await service.create_group_booking(current_user, request)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    await db.commit()

    return {
        "booking_id": str(result.booking_id),
        "booking_reference": result.booking_reference,
        "invite_code": result.invite_code,
        "status": result.status,
        "group_status": result.group_status,
        "total_amount": result.total_amount,
        "organizer_share": result.organizer_share,
        "participants": result.participants,
        "message": result.message,
    }


@router.get("/group/{booking_id}")
async def get_group_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get group booking details.

    Returns the parent booking along with all child bookings and participant
    information. Includes group status (pending, partial, all_confirmed).
    Requires authentication.
    """
    service = BookingService(db)
    try:
        result = await service.get_group_booking(booking_id)
    except ValueError as e:
        detail = str(e)
        if "not found" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    return result


@router.post("/group/{booking_id}/join")
async def join_group_booking(
    booking_id: UUID,
    data: JoinGroupBookingRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Join a group booking with an invite code.

    The authenticated user joins the group booking by providing the invite code.
    A child booking is created for the participant with their share amount.
    The user must have been invited (their email must match a participant record).
    Requires authentication.
    """
    service = BookingService(db)
    try:
        result = await service.join_group_booking(current_user, data.invite_code)
    except ValueError as e:
        detail = str(e)
        if "not found" in detail.lower() or "invalid" in detail.lower():
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=detail)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)

    await db.commit()

    return {
        "booking_id": str(result.booking_id),
        "booking_reference": result.booking_reference,
        "status": result.status,
        "total_amount": result.total_amount,
        "message": result.message,
    }


@router.get("/group/{booking_id}/participants")
async def list_group_participants(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List participants for a group booking.

    Returns all participants with their status (invited, joined, declined),
    share amounts, and linked child booking IDs if they have joined.
    Requires authentication.
    """
    service = BookingService(db)
    try:
        participants = await service.get_group_participants(booking_id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    return {"participants": participants}


# ── Admin booking endpoints ────────────────────────────────────────────────

@router.get("/admin/users/{user_id}")
async def admin_list_user_bookings(
    user_id: UUID,
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Admin: list bookings for a specific user."""
    service = BookingService(db)
    bookings, total = await service.list_bookings(
        user_id,
        status=status,
        skip=skip,
        limit=limit,
    )
    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(b) for b in bookings]}
