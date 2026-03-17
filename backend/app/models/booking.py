"""Enterprise booking models: trips, hotels, flights, cars, insurance, group bookings."""
import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Float, Boolean, DateTime, Text, ForeignKey, Integer, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
import enum

from app.core.database import Base


class BookingStatus(str, enum.Enum):
    PENDING = "pending"
    CONFIRMED = "confirmed"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"
    REFUNDED = "refunded"


class BookingType(str, enum.Enum):
    TRIP = "trip"
    HOTEL = "hotel"
    FLIGHT = "flight"
    CAR = "car"
    PACKAGE = "package"
    GUIDE = "guide"


class GroupBookingStatus(str, enum.Enum):
    PENDING = "pending"
    PARTIAL = "partial"
    ALL_CONFIRMED = "all_confirmed"
    CANCELLED = "cancelled"


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    destination_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("destinations.id"))
    booking_type: Mapped[BookingType] = mapped_column(SAEnum(BookingType), default=BookingType.TRIP)
    status: Mapped[BookingStatus] = mapped_column(SAEnum(BookingStatus), default=BookingStatus.PENDING)
    total_amount: Mapped[float] = mapped_column(Float, nullable=False)
    paid_amount: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(10), default="USD")
    start_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    travelers_count: Mapped[int] = mapped_column(Integer, default=1)
    special_requests: Mapped[str | None] = mapped_column(Text)
    booking_reference: Mapped[str | None] = mapped_column(String(50), unique=True)
    payment_method: Mapped[str | None] = mapped_column(String(50))
    payment_reference: Mapped[str | None] = mapped_column(String(200))
    cancellation_reason: Mapped[str | None] = mapped_column(Text)
    cancelled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    cashback_earned: Mapped[float] = mapped_column(Float, default=0.0)
    points_earned: Mapped[int] = mapped_column(Integer, default=0)

    # Group booking fields
    is_group_booking: Mapped[bool] = mapped_column(Boolean, default=False)
    group_status: Mapped[str | None] = mapped_column(String(50))
    parent_booking_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"))
    invite_code: Mapped[str | None] = mapped_column(String(50), unique=True)

    # Refund policy fields
    refund_percentage: Mapped[float | None] = mapped_column(Float)
    refund_amount: Mapped[float | None] = mapped_column(Float)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    user: Mapped["User"] = relationship(back_populates="bookings")
    insurance: Mapped["TravelInsurance | None"] = relationship(back_populates="booking", uselist=False, cascade="all, delete-orphan")
    hotel_booking: Mapped["HotelBooking | None"] = relationship(back_populates="booking", uselist=False, cascade="all, delete-orphan")
    flight_booking: Mapped["FlightBooking | None"] = relationship(back_populates="booking", uselist=False, cascade="all, delete-orphan")
    car_booking: Mapped["CarBooking | None"] = relationship(back_populates="booking", uselist=False, cascade="all, delete-orphan")

    # Group booking relationships
    child_bookings: Mapped[list["Booking"]] = relationship(
        back_populates="parent_booking",
        foreign_keys="[Booking.parent_booking_id]",
    )
    parent_booking: Mapped["Booking | None"] = relationship(
        back_populates="child_bookings",
        remote_side="[Booking.id]",
        foreign_keys="[Booking.parent_booking_id]",
    )
    participants: Mapped[list["GroupBookingParticipant"]] = relationship(
        back_populates="booking", cascade="all, delete-orphan",
        foreign_keys="[GroupBookingParticipant.booking_id]",
    )

    # Timeline relationship
    timeline_entries: Mapped[list["BookingTimeline"]] = relationship(
        back_populates="booking", cascade="all, delete-orphan",
        order_by="BookingTimeline.created_at",
    )


class HotelBooking(Base):
    __tablename__ = "hotel_bookings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"), unique=True)
    hotel_name: Mapped[str] = mapped_column(String(300), nullable=False)
    hotel_address: Mapped[str | None] = mapped_column(Text)
    hotel_star_rating: Mapped[int] = mapped_column(Integer, default=3)
    room_type: Mapped[str] = mapped_column(String(100), default="Standard")
    room_count: Mapped[int] = mapped_column(Integer, default=1)
    check_in_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    check_out_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    nights: Mapped[int] = mapped_column(Integer, nullable=False)
    price_per_night: Mapped[float] = mapped_column(Float, nullable=False)
    includes_breakfast: Mapped[bool] = mapped_column(Boolean, default=False)
    includes_airport_transfer: Mapped[bool] = mapped_column(Boolean, default=False)
    amenities: Mapped[str | None] = mapped_column(Text)
    confirmation_number: Mapped[str | None] = mapped_column(String(100))
    hotel_phone: Mapped[str | None] = mapped_column(String(20))
    hotel_email: Mapped[str | None] = mapped_column(String(200))
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)

    booking: Mapped["Booking"] = relationship(back_populates="hotel_booking")


class FlightBooking(Base):
    __tablename__ = "flight_bookings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"), unique=True)
    airline: Mapped[str] = mapped_column(String(200), nullable=False)
    flight_number: Mapped[str] = mapped_column(String(20), nullable=False)
    departure_airport: Mapped[str] = mapped_column(String(10), nullable=False)
    arrival_airport: Mapped[str] = mapped_column(String(10), nullable=False)
    departure_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    arrival_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    cabin_class: Mapped[str] = mapped_column(String(20), default="economy")
    seat_number: Mapped[str | None] = mapped_column(String(10))
    baggage_allowance: Mapped[str | None] = mapped_column(String(50))
    is_round_trip: Mapped[bool] = mapped_column(Boolean, default=False)
    return_flight_number: Mapped[str | None] = mapped_column(String(20))
    return_departure_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    return_arrival_time: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    pnr_code: Mapped[str | None] = mapped_column(String(20))
    e_ticket_number: Mapped[str | None] = mapped_column(String(50))
    price: Mapped[float] = mapped_column(Float, nullable=False)

    booking: Mapped["Booking"] = relationship(back_populates="flight_booking")


class CarBooking(Base):
    __tablename__ = "car_bookings"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"), unique=True)
    provider: Mapped[str] = mapped_column(String(200), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(100), nullable=False)
    vehicle_model: Mapped[str | None] = mapped_column(String(200))
    pickup_location: Mapped[str] = mapped_column(String(300), nullable=False)
    dropoff_location: Mapped[str] = mapped_column(String(300), nullable=False)
    pickup_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    dropoff_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    daily_rate: Mapped[float] = mapped_column(Float, nullable=False)
    total_days: Mapped[int] = mapped_column(Integer, nullable=False)
    includes_insurance: Mapped[bool] = mapped_column(Boolean, default=False)
    includes_gps: Mapped[bool] = mapped_column(Boolean, default=False)
    fuel_policy: Mapped[str] = mapped_column(String(50), default="full-to-full")
    driver_age_min: Mapped[int] = mapped_column(Integer, default=21)
    confirmation_number: Mapped[str | None] = mapped_column(String(100))

    booking: Mapped["Booking"] = relationship(back_populates="car_booking")


class TravelInsurance(Base):
    __tablename__ = "travel_insurance"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"), unique=True)
    plan_name: Mapped[str] = mapped_column(String(100), nullable=False)
    coverage_type: Mapped[str] = mapped_column(String(50), nullable=False)
    premium_amount: Mapped[float] = mapped_column(Float, nullable=False)
    coverage_amount: Mapped[float] = mapped_column(Float, nullable=False)
    includes_medical: Mapped[bool] = mapped_column(Boolean, default=True)
    includes_cancellation: Mapped[bool] = mapped_column(Boolean, default=True)
    includes_baggage: Mapped[bool] = mapped_column(Boolean, default=False)
    includes_flight_delay: Mapped[bool] = mapped_column(Boolean, default=False)
    policy_number: Mapped[str | None] = mapped_column(String(50))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    booking: Mapped["Booking"] = relationship(back_populates="insurance")


class GroupBookingParticipant(Base):
    """Tracks participants invited to a group booking."""

    __tablename__ = "group_booking_participants"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    booking_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"), index=True)
    user_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="invited")  # invited, joined, declined
    share_amount: Mapped[float] = mapped_column(Float, nullable=False)
    child_booking_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("bookings.id"))
    invited_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    joined_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    booking: Mapped["Booking"] = relationship(back_populates="participants", foreign_keys=[booking_id])
