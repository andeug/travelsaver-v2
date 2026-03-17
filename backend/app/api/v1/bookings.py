"""Enterprise booking management endpoints: trips, hotels, flights, cars."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_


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

from app.core.database import get_db
from app.models.booking import (
    Booking,
    BookingStatus,
    BookingType,
    HotelBooking,
    FlightBooking,
    CarBooking,
    TravelInsurance,
)
from app.models.user import User
from app.api.deps import get_current_user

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


# Endpoints
@router.post("", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
async def create_booking(
    booking_data: BookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create new booking."""
    # Create booking reference
    booking_ref = f"BK{datetime.now().strftime('%Y%m%d%H%M%S')}{current_user.id.hex[:8].upper()}"

    booking = Booking(
        user_id=current_user.id,
        destination_id=booking_data.destination_id,
        booking_type=booking_data.booking_type,
        total_amount=booking_data.total_amount,
        start_date=booking_data.start_date,
        end_date=booking_data.end_date,
        travelers_count=booking_data.travelers_count,
        special_requests=booking_data.special_requests,
        payment_method=booking_data.payment_method,
        booking_reference=booking_ref,
        currency="USD",
    )
    db.add(booking)
    await db.flush()

    # Add hotel booking if provided
    if booking_data.hotel_booking:
        hotel = HotelBooking(
            booking_id=booking.id,
            **booking_data.hotel_booking.model_dump(),
        )
        db.add(hotel)

    # Add flight booking if provided
    if booking_data.flight_booking:
        flight = FlightBooking(
            booking_id=booking.id,
            **booking_data.flight_booking.model_dump(),
        )
        db.add(flight)

    # Add car booking if provided
    if booking_data.car_booking:
        car = CarBooking(
            booking_id=booking.id,
            **booking_data.car_booking.model_dump(),
        )
        db.add(car)

    # Add insurance if provided
    if booking_data.insurance:
        insurance = TravelInsurance(
            booking_id=booking.id,
            **booking_data.insurance.model_dump(),
        )
        db.add(insurance)

    await db.commit()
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
    """List user's bookings."""
    stmt = select(Booking).where(Booking.user_id == current_user.id)

    if status:
        stmt = stmt.where(Booking.status == status)

    if booking_type:
        stmt = stmt.where(Booking.booking_type == booking_type)

    # Count total
    count_result = await db.execute(
        select(func.count(Booking.id)).where(Booking.user_id == current_user.id)
    )
    total = count_result.scalar()

    stmt = stmt.order_by(desc(Booking.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    bookings = result.scalars().all()

    return {"total": total, "skip": skip, "limit": limit, "items": [to_dict(b) for b in bookings]}


@router.get("/{booking_id}", response_model=BookingResponse)
async def get_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get booking details."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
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
    """Confirm a booking."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.status != BookingStatus.PENDING:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only pending bookings can be confirmed",
        )

    booking.status = BookingStatus.CONFIRMED
    booking.confirmed_at = datetime.now()
    await db.commit()

    return {"message": "Booking confirmed successfully"}


@router.put("/{booking_id}/cancel", status_code=status.HTTP_200_OK)
async def cancel_booking(
    booking_id: UUID,
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Cancel a booking."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.status in (BookingStatus.CANCELLED, BookingStatus.COMPLETED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot cancel completed or already cancelled bookings",
        )

    booking.status = BookingStatus.CANCELLED
    booking.cancelled_at = datetime.now()
    booking.cancellation_reason = reason

    await db.commit()

    return {"message": "Booking cancelled successfully"}


@router.put("/{booking_id}/payment", status_code=status.HTTP_200_OK)
async def process_payment(
    booking_id: UUID,
    amount: float = Query(..., gt=0),
    payment_method: str = "card",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Process payment for booking."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    if booking.paid_amount + amount > booking.total_amount:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Payment amount exceeds booking total",
        )

    booking.paid_amount += amount
    booking.payment_method = payment_method

    if booking.paid_amount >= booking.total_amount:
        booking.status = BookingStatus.CONFIRMED
        booking.confirmed_at = datetime.now()

    await db.commit()

    return {"message": "Payment processed successfully", "paid_amount": booking.paid_amount}


@router.get("/{booking_id}/hotel", response_model=dict)
async def get_hotel_booking(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get hotel booking details."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking or not booking.hotel_booking:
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
    """Get flight booking details."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking or not booking.flight_booking:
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
    """Get car booking details."""
    stmt = select(Booking).where(
        and_(
            Booking.id == booking_id,
            Booking.user_id == current_user.id,
        )
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking or not booking.car_booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Car booking not found",
        )

    return booking.car_booking
