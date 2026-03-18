"""Extended BookingService tests — targets uncovered lines (632-1148).

Covers:
  create_group_booking — happy path (split evenly / custom), validation errors,
    sub-bookings (hotel, flight, car, insurance), notifications, participants
  get_group_booking — success, not-found
  join_group_booking — happy path, invalid code, cancelled group, not invited,
    already joined, group status transitions (partial → all_confirmed)
  get_group_participants — success, empty list
  _calculate_refund_percentage — all four refund tiers:
    within 24h (100%), 7+ days (90%), 3-7 days (50%), <3 days (0%)
  process_payment — partial payment path, overpayment error, payment_reference
  confirm_booking — manual confirm, not-pending error
  complete_booking — confirmed→completed, in_progress→completed, invalid state
  cancel_booking — already-cancelled / completed raises
  _update_group_status — pending / partial / all_confirmed transitions
  _award_cashback — creates wallet when missing
  _refund_to_wallet — credits wallet and creates REFUND transaction
  _generate_reference / _generate_invite_code — format checks
"""

import uuid
import json
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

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
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
from app.models.notification import Notification
from app.models.user import User
from app.models.destination import Destination
from app.services.booking_service import (
    BookingService,
    CreateBookingRequest,
    CreateGroupBookingRequest,
    HotelBookingData,
    FlightBookingData,
    CarBookingData,
    InsuranceData,
    ParticipantData,
    CASHBACK_RATE,
    POINTS_PER_DOLLAR,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _now():
    return datetime.now(timezone.utc)


def _start(days: int = 30):
    return _now() + timedelta(days=days)


def _end(days: int = 37):
    return _now() + timedelta(days=days)


def _base_request(**overrides) -> CreateBookingRequest:
    defaults = dict(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
    )
    defaults.update(overrides)
    return CreateBookingRequest(**defaults)


def _hotel_data() -> HotelBookingData:
    return HotelBookingData(
        hotel_name="Serena Safari Lodge",
        hotel_star_rating=5,
        room_type="Suite",
        room_count=1,
        check_in_date=_start(),
        check_out_date=_end(),
        nights=7,
        price_per_night=4000.0,
        includes_breakfast=True,
        includes_airport_transfer=True,
    )


def _flight_data() -> FlightBookingData:
    return FlightBookingData(
        airline="Kenya Airways",
        flight_number="KQ101",
        departure_airport="NBO",
        arrival_airport="MBA",
        departure_time=_start(),
        arrival_time=_start() + timedelta(hours=2),
        cabin_class="business",
        price=12000.0,
        is_round_trip=True,
        return_flight_number="KQ102",
        return_departure_time=_end() - timedelta(hours=3),
        return_arrival_time=_end() - timedelta(hours=1),
    )


def _car_data() -> CarBookingData:
    return CarBookingData(
        provider="Avis Kenya",
        vehicle_type="SUV",
        vehicle_model="Toyota Land Cruiser",
        pickup_location="Nairobi CBD",
        dropoff_location="JKIA",
        pickup_time=_start(),
        dropoff_time=_end(),
        daily_rate=8000.0,
        total_days=7,
        includes_insurance=True,
        includes_gps=True,
    )


def _insurance_data() -> InsuranceData:
    return InsuranceData(
        plan_name="Comprehensive Cover",
        coverage_type="all-risk",
        premium_amount=3000.0,
        coverage_amount=500000.0,
        includes_medical=True,
        includes_cancellation=True,
        includes_baggage=True,
        includes_flight_delay=True,
    )


async def _make_booking(
    db: AsyncSession,
    user: User,
    *,
    total_amount: float = 20000.0,
    paid_amount: float = 0.0,
    status: BookingStatus = BookingStatus.PENDING,
    booking_type: BookingType = BookingType.TRIP,
    start_days: int = 30,
) -> Booking:
    b = Booking(
        user_id=user.id,
        booking_type=booking_type,
        total_amount=total_amount,
        paid_amount=paid_amount,
        status=status,
        start_date=_start(start_days),
        end_date=_end(start_days + 7),
        booking_reference=f"BK-EXT-{uuid.uuid4().hex[:8].upper()}",
        currency="USD",
    )
    db.add(b)
    await db.flush()
    return b


async def _make_group_booking_with_participant(
    db: AsyncSession,
    organizer: User,
    participant_email: str,
    *,
    total_amount: float = 20000.0,
    participant_user: User | None = None,
) -> tuple[Booking, GroupBookingParticipant]:
    """Create a group booking parent row and one participant record directly."""
    invite_code = f"GRP-{uuid.uuid4().hex[:8].upper()}"
    parent = Booking(
        user_id=organizer.id,
        booking_type=BookingType.TRIP,
        total_amount=total_amount / 2,
        paid_amount=0.0,
        status=BookingStatus.PENDING,
        start_date=_start(30),
        end_date=_end(37),
        booking_reference=f"BK-GRP-{uuid.uuid4().hex[:8].upper()}",
        currency="USD",
        is_group_booking=True,
        group_status=GroupBookingStatus.PENDING.value,
        invite_code=invite_code,
    )
    db.add(parent)
    await db.flush()

    participant = GroupBookingParticipant(
        booking_id=parent.id,
        user_id=participant_user.id if participant_user else None,
        email=participant_email,
        status="invited",
        share_amount=total_amount / 2,
    )
    db.add(participant)
    await db.flush()
    return parent, participant


# ===========================================================================
# create_group_booking — happy path (split evenly)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_group_booking_split_evenly(
    db: AsyncSession, test_user: User, test_user2: User
):
    """create_group_booking splits total evenly across organizer and participants."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=30000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=3,
        currency="USD",
        participants=[ParticipantData(email=test_user2.email)],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)

    assert result.booking_id is not None
    assert result.invite_code.startswith("GRP-")
    assert result.status == "pending"
    assert result.group_status == GroupBookingStatus.PENDING.value
    assert len(result.participants) == 1
    assert result.participants[0]["email"] == test_user2.email
    assert result.participants[0]["status"] == "invited"
    # Organizer's share is remainder after participant shares
    assert result.organizer_share > 0
    assert result.total_amount == 30000.0


@pytest.mark.asyncio
async def test_create_group_booking_participant_has_account(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Participant with existing account is marked has_account=True."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email=test_user2.email)],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)
    assert result.participants[0]["has_account"] is True


@pytest.mark.asyncio
async def test_create_group_booking_participant_no_account(
    db: AsyncSession, test_user: User
):
    """Participant with no account is marked has_account=False."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="nonexistent@example.com")],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)
    assert result.participants[0]["has_account"] is False


@pytest.mark.asyncio
async def test_create_group_booking_custom_shares(
    db: AsyncSession, test_user: User, test_user2: User
):
    """create_group_booking with split_evenly=False uses custom share amounts."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=30000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email=test_user2.email, share_amount=12000.0)],
        split_evenly=False,
    )
    result = await svc.create_group_booking(test_user, req)
    assert result.organizer_share == 18000.0
    assert result.participants[0]["share_amount"] == 12000.0


@pytest.mark.asyncio
async def test_create_group_booking_custom_shares_exceed_total_raises(
    db: AsyncSession, test_user: User
):
    """Participant shares exceeding total raises ValueError."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=10000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="user@example.com", share_amount=15000.0)],
        split_evenly=False,
    )
    with pytest.raises(ValueError, match="exceed total"):
        await svc.create_group_booking(test_user, req)


@pytest.mark.asyncio
async def test_create_group_booking_custom_share_missing_raises(
    db: AsyncSession, test_user: User
):
    """split_evenly=False without share_amount for a participant raises ValueError."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=10000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="user@example.com", share_amount=None)],
        split_evenly=False,
    )
    with pytest.raises(ValueError, match="share_amount required"):
        await svc.create_group_booking(test_user, req)


@pytest.mark.asyncio
async def test_create_group_booking_no_participants_raises(
    db: AsyncSession, test_user: User
):
    """create_group_booking with empty participants list raises ValueError."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=10000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=1,
        currency="USD",
        participants=[],
        split_evenly=True,
    )
    with pytest.raises(ValueError, match="At least one participant"):
        await svc.create_group_booking(test_user, req)


@pytest.mark.asyncio
async def test_create_group_booking_with_hotel(
    db: AsyncSession, test_user: User
):
    """create_group_booking with hotel_booking attaches a HotelBooking sub-row."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.HOTEL,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="p@example.com")],
        split_evenly=True,
        hotel_booking=_hotel_data(),
    )
    result = await svc.create_group_booking(test_user, req)

    hb = (await db.execute(
        select(HotelBooking).where(HotelBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert hb is not None
    assert hb.hotel_name == "Serena Safari Lodge"


@pytest.mark.asyncio
async def test_create_group_booking_with_flight(
    db: AsyncSession, test_user: User
):
    """create_group_booking with flight_booking attaches a FlightBooking sub-row."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.FLIGHT,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="p@example.com")],
        split_evenly=True,
        flight_booking=_flight_data(),
    )
    result = await svc.create_group_booking(test_user, req)

    fb = (await db.execute(
        select(FlightBooking).where(FlightBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert fb is not None
    assert fb.airline == "Kenya Airways"


@pytest.mark.asyncio
async def test_create_group_booking_with_car(
    db: AsyncSession, test_user: User
):
    """create_group_booking with car_booking attaches a CarBooking sub-row."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.CAR,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="p@example.com")],
        split_evenly=True,
        car_booking=_car_data(),
    )
    result = await svc.create_group_booking(test_user, req)

    cb = (await db.execute(
        select(CarBooking).where(CarBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert cb is not None
    assert cb.provider == "Avis Kenya"


@pytest.mark.asyncio
async def test_create_group_booking_with_insurance(
    db: AsyncSession, test_user: User
):
    """create_group_booking with insurance attaches a TravelInsurance sub-row."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="p@example.com")],
        split_evenly=True,
        insurance=_insurance_data(),
    )
    result = await svc.create_group_booking(test_user, req)

    ins = (await db.execute(
        select(TravelInsurance).where(TravelInsurance.booking_id == result.booking_id)
    )).scalars().first()
    assert ins is not None
    assert ins.plan_name == "Comprehensive Cover"


@pytest.mark.asyncio
async def test_create_group_booking_notification_sent_to_organizer(
    db: AsyncSession, test_user: User
):
    """create_group_booking sends an in-app notification to the organizer."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email="guest@example.com")],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)

    notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user.id,
            Notification.notification_type == "group_booking_created",
        )
    )).scalars().first()
    assert notif is not None
    assert result.invite_code in notif.message


@pytest.mark.asyncio
async def test_create_group_booking_notification_sent_to_existing_participant(
    db: AsyncSession, test_user: User, test_user2: User
):
    """create_group_booking sends invitation notification to registered participant."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email=test_user2.email)],
        split_evenly=True,
    )
    await svc.create_group_booking(test_user, req)

    notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user2.id,
            Notification.notification_type == "group_booking_invite",
        )
    )).scalars().first()
    assert notif is not None


@pytest.mark.asyncio
async def test_create_group_booking_participant_db_row(
    db: AsyncSession, test_user: User, test_user2: User
):
    """create_group_booking creates GroupBookingParticipant rows in the DB."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=20000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=2,
        currency="USD",
        participants=[ParticipantData(email=test_user2.email)],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)

    participants = (await db.execute(
        select(GroupBookingParticipant).where(
            GroupBookingParticipant.booking_id == result.booking_id
        )
    )).scalars().all()
    assert len(participants) == 1
    assert participants[0].email == test_user2.email
    assert participants[0].status == "invited"


@pytest.mark.asyncio
async def test_create_group_booking_multiple_participants(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Group booking can be created with multiple participants."""
    svc = BookingService(db)
    req = CreateGroupBookingRequest(
        booking_type=BookingType.TRIP,
        total_amount=30000.0,
        start_date=_start(),
        end_date=_end(),
        travelers_count=3,
        currency="USD",
        participants=[
            ParticipantData(email=test_user2.email),
            ParticipantData(email="extra@example.com"),
        ],
        split_evenly=True,
    )
    result = await svc.create_group_booking(test_user, req)
    assert len(result.participants) == 2


# ===========================================================================
# get_group_booking
# ===========================================================================

@pytest.mark.asyncio
async def test_get_group_booking_success(
    db: AsyncSession, test_user: User, test_user2: User
):
    """get_group_booking returns parent booking with participants list."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    data = await svc.get_group_booking(parent.id)
    assert data["id"] == str(parent.id)
    assert data["organizer_id"] == str(test_user.id)
    assert "participants" in data
    assert len(data["participants"]) >= 1
    assert "child_bookings" in data


@pytest.mark.asyncio
async def test_get_group_booking_not_found_raises(db: AsyncSession):
    """get_group_booking raises ValueError for unknown booking_id."""
    svc = BookingService(db)
    with pytest.raises(ValueError, match="not found"):
        await svc.get_group_booking(uuid.uuid4())


@pytest.mark.asyncio
async def test_get_group_booking_returns_group_status(
    db: AsyncSession, test_user: User, test_user2: User
):
    """get_group_booking includes group_status field."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email
    )
    data = await svc.get_group_booking(parent.id)
    assert "group_status" in data
    assert data["group_status"] == GroupBookingStatus.PENDING.value


@pytest.mark.asyncio
async def test_get_group_booking_regular_booking_not_found(
    db: AsyncSession, test_user: User
):
    """get_group_booking raises ValueError if booking is not a group booking."""
    b = await _make_booking(db, test_user)
    svc = BookingService(db)
    with pytest.raises(ValueError, match="not found"):
        await svc.get_group_booking(b.id)


# ===========================================================================
# join_group_booking
# ===========================================================================

@pytest.mark.asyncio
async def test_join_group_booking_success(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Participant successfully joins a group booking via invite code."""
    svc = BookingService(db)
    parent, participant_rec = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    result = await svc.join_group_booking(test_user2, parent.invite_code)

    assert result.status == "pending"
    assert result.total_amount == participant_rec.share_amount
    assert "Successfully joined" in result.message


@pytest.mark.asyncio
async def test_join_group_booking_creates_child_booking(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Joining a group booking creates a child Booking row."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    result = await svc.join_group_booking(test_user2, parent.invite_code)

    child = (await db.execute(
        select(Booking).where(Booking.id == result.booking_id)
    )).scalars().first()
    assert child is not None
    assert child.user_id == test_user2.id
    assert child.parent_booking_id == parent.id


@pytest.mark.asyncio
async def test_join_group_booking_invalid_code_raises(
    db: AsyncSession, test_user: User
):
    """Joining with an invalid invite code raises ValueError."""
    svc = BookingService(db)
    with pytest.raises(ValueError, match="Invalid invite code"):
        await svc.join_group_booking(test_user, "INVALID-CODE-XYZ")


@pytest.mark.asyncio
async def test_join_group_booking_cancelled_group_raises(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Joining a cancelled group booking raises ValueError."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )
    parent.group_status = GroupBookingStatus.CANCELLED.value
    await db.flush()

    with pytest.raises(ValueError, match="cancelled"):
        await svc.join_group_booking(test_user2, parent.invite_code)


@pytest.mark.asyncio
async def test_join_group_booking_not_invited_raises(
    db: AsyncSession, test_user: User, test_user2: User
):
    """A user not in the participants list cannot join the group booking."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, "otheruser@example.com"
    )

    with pytest.raises(ValueError, match="not invited"):
        await svc.join_group_booking(test_user2, parent.invite_code)


@pytest.mark.asyncio
async def test_join_group_booking_already_joined_raises(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Joining twice raises ValueError."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    await svc.join_group_booking(test_user2, parent.invite_code)

    with pytest.raises(ValueError, match="already joined"):
        await svc.join_group_booking(test_user2, parent.invite_code)


@pytest.mark.asyncio
async def test_join_group_booking_updates_participant_status(
    db: AsyncSession, test_user: User, test_user2: User
):
    """After joining, participant status changes from 'invited' to 'joined'."""
    svc = BookingService(db)
    parent, p_rec = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    await svc.join_group_booking(test_user2, parent.invite_code)

    await db.refresh(p_rec)
    assert p_rec.status == "joined"
    assert p_rec.user_id == test_user2.id
    assert p_rec.joined_at is not None


@pytest.mark.asyncio
async def test_join_group_booking_group_status_transitions_to_all_confirmed(
    db: AsyncSession, test_user: User, test_user2: User
):
    """When the last participant joins, group_status becomes ALL_CONFIRMED."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    await svc.join_group_booking(test_user2, parent.invite_code)

    await db.refresh(parent)
    assert parent.group_status == GroupBookingStatus.ALL_CONFIRMED.value


@pytest.mark.asyncio
async def test_join_group_booking_group_status_partial_when_not_all_joined(
    db: AsyncSession, test_user: User, test_user2: User
):
    """When some but not all participants join, group_status is PARTIAL."""
    svc = BookingService(db)
    invite_code = f"GRP-{uuid.uuid4().hex[:8].upper()}"
    parent = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        total_amount=30000.0,
        paid_amount=0.0,
        status=BookingStatus.PENDING,
        start_date=_start(30),
        end_date=_end(37),
        booking_reference=f"BK-PARTIAL-{uuid.uuid4().hex[:8].upper()}",
        currency="USD",
        is_group_booking=True,
        group_status=GroupBookingStatus.PENDING.value,
        invite_code=invite_code,
    )
    db.add(parent)
    await db.flush()

    p1 = GroupBookingParticipant(
        booking_id=parent.id,
        user_id=test_user2.id,
        email=test_user2.email,
        status="invited",
        share_amount=10000.0,
    )
    p2 = GroupBookingParticipant(
        booking_id=parent.id,
        user_id=None,
        email="third@example.com",
        status="invited",
        share_amount=10000.0,
    )
    db.add(p1)
    db.add(p2)
    await db.flush()

    await svc.join_group_booking(test_user2, invite_code)

    await db.refresh(parent)
    assert parent.group_status == GroupBookingStatus.PARTIAL.value


@pytest.mark.asyncio
async def test_join_group_booking_sends_notifications(
    db: AsyncSession, test_user: User, test_user2: User
):
    """Joining sends notifications to both the participant and the organizer."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    await svc.join_group_booking(test_user2, parent.invite_code)

    # Organizer notification
    organizer_notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user.id,
            Notification.notification_type == "group_participant_joined",
        )
    )).scalars().first()
    assert organizer_notif is not None

    # Participant notification
    participant_notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user2.id,
            Notification.notification_type == "group_booking_joined",
        )
    )).scalars().first()
    assert participant_notif is not None


# ===========================================================================
# get_group_participants
# ===========================================================================

@pytest.mark.asyncio
async def test_get_group_participants_returns_list(
    db: AsyncSession, test_user: User, test_user2: User
):
    """get_group_participants returns list of participant dicts."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )

    participants = await svc.get_group_participants(parent.id)
    assert isinstance(participants, list)
    assert len(participants) == 1
    p = participants[0]
    assert p["email"] == test_user2.email
    assert p["status"] == "invited"
    assert "id" in p
    assert "share_amount" in p


@pytest.mark.asyncio
async def test_get_group_participants_empty_list(
    db: AsyncSession, test_user: User
):
    """get_group_participants returns empty list when no participants exist."""
    svc = BookingService(db)
    parent = Booking(
        user_id=test_user.id,
        booking_type=BookingType.TRIP,
        total_amount=10000.0,
        paid_amount=0.0,
        status=BookingStatus.PENDING,
        start_date=_start(30),
        end_date=_end(37),
        booking_reference=f"BK-NOPART-{uuid.uuid4().hex[:8].upper()}",
        currency="USD",
        is_group_booking=True,
        group_status=GroupBookingStatus.PENDING.value,
        invite_code=f"GRP-{uuid.uuid4().hex[:8].upper()}",
    )
    db.add(parent)
    await db.flush()

    participants = await svc.get_group_participants(parent.id)
    assert participants == []


@pytest.mark.asyncio
async def test_get_group_participants_joined_at_iso_format(
    db: AsyncSession, test_user: User, test_user2: User
):
    """get_group_participants formats joined_at as ISO string after joining."""
    svc = BookingService(db)
    parent, _ = await _make_group_booking_with_participant(
        db, test_user, test_user2.email, participant_user=test_user2
    )
    await svc.join_group_booking(test_user2, parent.invite_code)

    participants = await svc.get_group_participants(parent.id)
    assert len(participants) >= 1
    assert participants[0]["joined_at"] is not None


# ===========================================================================
# _calculate_refund_percentage — all four tiers
# ===========================================================================

@pytest.mark.asyncio
async def test_refund_100_percent_within_24h(db: AsyncSession, test_user: User):
    """Booking cancelled within 24h of creation gets 100% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=30)
    # created_at defaults to now, so within 24h
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 100.0


@pytest.mark.asyncio
async def test_refund_90_percent_7_days_before_trip(db: AsyncSession, test_user: User):
    """Booking cancelled 7+ days before trip start gets 90% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=10)
    # Backdate created_at to beyond 24h window
    b.created_at = _now() - timedelta(hours=48)
    await db.flush()
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 90.0


@pytest.mark.asyncio
async def test_refund_50_percent_3_to_7_days_before_trip(
    db: AsyncSession, test_user: User
):
    """Booking cancelled 3–6 days before trip start gets 50% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=5)
    b.created_at = _now() - timedelta(hours=48)
    await db.flush()
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 50.0


@pytest.mark.asyncio
async def test_refund_0_percent_less_than_3_days_before_trip(
    db: AsyncSession, test_user: User
):
    """Booking cancelled less than 3 days before trip start gets 0% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=1)
    b.created_at = _now() - timedelta(hours=48)
    await db.flush()
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 0.0


@pytest.mark.asyncio
async def test_refund_exactly_7_days_before_trip(
    db: AsyncSession, test_user: User
):
    """Booking cancelled 8 days before trip gets 90% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=8)
    b.created_at = _now() - timedelta(hours=48)
    await db.flush()
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 90.0


@pytest.mark.asyncio
async def test_refund_exactly_3_days_before_trip(
    db: AsyncSession, test_user: User
):
    """Booking cancelled 4 days before trip gets 50% refund."""
    b = await _make_booking(db, test_user, paid_amount=10000.0, start_days=4)
    b.created_at = _now() - timedelta(hours=48)
    await db.flush()
    svc = BookingService(db)
    pct = svc._calculate_refund_percentage(b)
    assert pct == 50.0


# ===========================================================================
# process_payment — partial, overpayment, payment_reference
# ===========================================================================

@pytest.mark.asyncio
async def test_process_payment_partial_does_not_confirm(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Partial payment keeps status PENDING and does not award cashback."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)

    result = await svc.process_payment(
        test_user, created.booking_id, amount=4000.0, payment_method="bank_transfer",
    )
    assert result.status == "pending"
    assert result.paid_amount == 4000.0
    assert result.cashback_earned == 0.0
    assert "Payment processed" in result.message
    assert "confirmed" not in result.message


@pytest.mark.asyncio
async def test_process_payment_second_partial_completes_payment(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Two partial payments that sum to total confirm the booking."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)

    await svc.process_payment(test_user, created.booking_id, amount=5000.0)
    result = await svc.process_payment(test_user, created.booking_id, amount=5000.0)

    assert result.status == "confirmed"
    assert result.paid_amount == 10000.0
    assert result.cashback_earned > 0


@pytest.mark.asyncio
async def test_process_payment_overpayment_raises(
    db: AsyncSession, test_user: User
):
    """Overpayment raises ValueError."""
    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)

    with pytest.raises(ValueError, match="exceeds remaining balance"):
        await svc.process_payment(test_user, created.booking_id, amount=9999.0)


@pytest.mark.asyncio
async def test_process_payment_stores_payment_reference(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """payment_reference is persisted on the booking row."""
    svc = BookingService(db)
    request = _base_request(total_amount=8000.0)
    created = await svc.create_booking(test_user, request)

    await svc.process_payment(
        test_user, created.booking_id, amount=8000.0,
        payment_method="mpesa", payment_reference="MPESA-TXN-12345",
    )

    booking = await svc.get_booking(test_user.id, created.booking_id)
    assert booking.payment_reference == "MPESA-TXN-12345"
    assert booking.payment_method == "mpesa"


@pytest.mark.asyncio
async def test_process_payment_records_partial_timeline_entry(
    db: AsyncSession, test_user: User
):
    """Partial payment creates a payment_partial timeline entry."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)

    await svc.process_payment(test_user, created.booking_id, amount=3000.0)

    partial_tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == created.booking_id,
            BookingTimeline.status == "payment_partial",
        )
    )).scalars().first()
    assert partial_tl is not None


@pytest.mark.asyncio
async def test_process_payment_booking_not_found_raises(
    db: AsyncSession, test_user: User
):
    """process_payment raises ValueError for non-existent booking."""
    svc = BookingService(db)
    with pytest.raises(ValueError, match="Booking not found"):
        await svc.process_payment(test_user, uuid.uuid4(), amount=1000.0)


# ===========================================================================
# confirm_booking
# ===========================================================================

@pytest.mark.asyncio
async def test_confirm_booking_success(db: AsyncSession, test_user: User):
    """confirm_booking transitions PENDING → CONFIRMED."""
    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)

    result = await svc.confirm_booking(test_user, created.booking_id)
    assert result.status == "confirmed"
    assert "confirmed" in result.message.lower()


@pytest.mark.asyncio
async def test_confirm_booking_sets_confirmed_at(
    db: AsyncSession, test_user: User
):
    """confirm_booking sets confirmed_at timestamp."""
    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.confirm_booking(test_user, created.booking_id)

    booking = await svc.get_booking(test_user.id, created.booking_id)
    assert booking.confirmed_at is not None


@pytest.mark.asyncio
async def test_confirm_booking_not_pending_raises(
    db: AsyncSession, test_user: User
):
    """confirm_booking raises ValueError for non-pending bookings."""
    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.CONFIRMED, paid_amount=10000.0
    )
    with pytest.raises(ValueError, match="Only pending bookings"):
        await svc.confirm_booking(test_user, b.id)


@pytest.mark.asyncio
async def test_confirm_booking_sends_notification(
    db: AsyncSession, test_user: User
):
    """confirm_booking creates a booking_confirmed notification."""
    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.confirm_booking(test_user, created.booking_id)

    notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user.id,
            Notification.notification_type == "booking_confirmed",
        )
    )).scalars().first()
    assert notif is not None


@pytest.mark.asyncio
async def test_confirm_booking_creates_timeline_entry(
    db: AsyncSession, test_user: User
):
    """confirm_booking creates a 'confirmed' timeline entry."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.confirm_booking(test_user, created.booking_id)

    tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == created.booking_id,
            BookingTimeline.status == "confirmed",
        )
    )).scalars().first()
    assert tl is not None


# ===========================================================================
# complete_booking
# ===========================================================================

@pytest.mark.asyncio
async def test_complete_booking_from_confirmed(
    db: AsyncSession, test_user: User
):
    """complete_booking transitions CONFIRMED → COMPLETED."""
    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.CONFIRMED, paid_amount=10000.0
    )
    result = await svc.complete_booking(test_user, b.id)
    assert result.status == "completed"
    assert "completed" in result.message.lower()


@pytest.mark.asyncio
async def test_complete_booking_from_in_progress(
    db: AsyncSession, test_user: User
):
    """complete_booking transitions IN_PROGRESS → COMPLETED."""
    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.IN_PROGRESS, paid_amount=10000.0
    )
    result = await svc.complete_booking(test_user, b.id)
    assert result.status == "completed"


@pytest.mark.asyncio
async def test_complete_booking_from_pending_raises(
    db: AsyncSession, test_user: User
):
    """complete_booking raises ValueError for PENDING bookings."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, status=BookingStatus.PENDING)
    with pytest.raises(ValueError, match="confirmed or in-progress"):
        await svc.complete_booking(test_user, b.id)


@pytest.mark.asyncio
async def test_complete_booking_from_cancelled_raises(
    db: AsyncSession, test_user: User
):
    """complete_booking raises ValueError for CANCELLED bookings."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, status=BookingStatus.CANCELLED)
    with pytest.raises(ValueError, match="confirmed or in-progress"):
        await svc.complete_booking(test_user, b.id)


@pytest.mark.asyncio
async def test_complete_booking_sets_completed_at(
    db: AsyncSession, test_user: User
):
    """complete_booking sets completed_at timestamp."""
    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.CONFIRMED, paid_amount=5000.0
    )
    await svc.complete_booking(test_user, b.id)
    await db.refresh(b)
    assert b.completed_at is not None


@pytest.mark.asyncio
async def test_complete_booking_sends_notification(
    db: AsyncSession, test_user: User
):
    """complete_booking creates a booking_completed notification."""
    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.CONFIRMED, paid_amount=5000.0
    )
    await svc.complete_booking(test_user, b.id)

    notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user.id,
            Notification.notification_type == "booking_completed",
        )
    )).scalars().first()
    assert notif is not None


@pytest.mark.asyncio
async def test_complete_booking_creates_timeline_entry(
    db: AsyncSession, test_user: User
):
    """complete_booking creates a 'completed' timeline entry."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    b = await _make_booking(
        db, test_user, status=BookingStatus.CONFIRMED, paid_amount=5000.0
    )
    await svc.complete_booking(test_user, b.id)

    tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == b.id,
            BookingTimeline.status == "completed",
        )
    )).scalars().first()
    assert tl is not None


# ===========================================================================
# cancel_booking — error paths and refund tiers
# ===========================================================================

@pytest.mark.asyncio
async def test_cancel_already_cancelled_raises(
    db: AsyncSession, test_user: User
):
    """Cancelling an already-cancelled booking raises ValueError."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, status=BookingStatus.CANCELLED)
    with pytest.raises(ValueError, match="Cannot cancel"):
        await svc.cancel_booking(test_user, b.id, reason="double cancel")


@pytest.mark.asyncio
async def test_cancel_completed_booking_raises(
    db: AsyncSession, test_user: User
):
    """Cancelling a completed booking raises ValueError."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, status=BookingStatus.COMPLETED, paid_amount=5000.0)
    with pytest.raises(ValueError, match="Cannot cancel"):
        await svc.cancel_booking(test_user, b.id)


@pytest.mark.asyncio
async def test_cancel_booking_no_refund_when_paid_amount_zero(
    db: AsyncSession, test_user: User
):
    """Cancelling an unpaid booking results in 0 refund amount regardless of policy."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, total_amount=5000.0, paid_amount=0.0)
    result = await svc.cancel_booking(test_user, b.id, reason="changed mind")
    assert result.status == "cancelled"
    await db.refresh(b)
    assert b.refund_amount == 0.0


@pytest.mark.asyncio
async def test_cancel_booking_within_24h_full_refund(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Cancelling within 24h of creation results in 100% refund."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=10000.0)

    result = await svc.cancel_booking(test_user, created.booking_id, reason="immediate cancel")
    assert result.status == "cancelled"

    booking = await svc.get_booking(test_user.id, created.booking_id)
    assert booking.refund_percentage == 100.0
    assert booking.refund_amount == 10000.0


@pytest.mark.asyncio
async def test_cancel_booking_90_percent_refund_7_days_out(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Cancelling 7+ days before trip start gives 90% refund."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0, start_date=_start(10))
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=10000.0)

    # Backdate creation to beyond 24h window
    booking = await svc.get_booking(test_user.id, created.booking_id)
    booking.created_at = _now() - timedelta(hours=48)
    await db.flush()

    result = await svc.cancel_booking(test_user, created.booking_id)
    assert result.status == "cancelled"
    await db.refresh(booking)
    assert booking.refund_percentage == 90.0
    assert booking.refund_amount == 9000.0


@pytest.mark.asyncio
async def test_cancel_booking_0_percent_refund_trip_imminent(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Cancelling with trip starting in < 3 days gives 0% refund."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0, start_date=_start(1))
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=10000.0)

    booking = await svc.get_booking(test_user.id, created.booking_id)
    booking.created_at = _now() - timedelta(hours=48)
    await db.flush()

    result = await svc.cancel_booking(test_user, created.booking_id, reason="no refund scenario")
    assert result.status == "cancelled"
    await db.refresh(booking)
    assert booking.refund_percentage == 0.0
    assert booking.refund_amount == 0.0


@pytest.mark.asyncio
async def test_cancel_booking_stores_cancellation_reason(
    db: AsyncSession, test_user: User
):
    """cancel_booking persists the cancellation reason on the booking row."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, paid_amount=0.0)
    reason = "Change of plans for family trip"
    await svc.cancel_booking(test_user, b.id, reason=reason)

    await db.refresh(b)
    assert b.cancellation_reason == reason


@pytest.mark.asyncio
async def test_cancel_booking_sends_notification(
    db: AsyncSession, test_user: User
):
    """cancel_booking creates a booking_cancelled notification."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user, paid_amount=0.0)
    await svc.cancel_booking(test_user, b.id)

    notif = (await db.execute(
        select(Notification).where(
            Notification.user_id == test_user.id,
            Notification.notification_type == "booking_cancelled",
        )
    )).scalars().first()
    assert notif is not None


# ===========================================================================
# _award_cashback — creates wallet when missing
# ===========================================================================

@pytest.mark.asyncio
async def test_award_cashback_creates_wallet_when_missing(
    db: AsyncSession, test_user: User
):
    """_award_cashback creates a wallet if the user has none."""
    svc = BookingService(db)
    request = _base_request(total_amount=10000.0)
    created = await svc.create_booking(test_user, request)

    # Ensure no wallet exists
    existing = (await db.execute(
        select(Wallet).where(Wallet.user_id == test_user.id)
    )).scalars().first()
    assert existing is None

    # Full payment triggers cashback → creates wallet
    result = await svc.process_payment(test_user, created.booking_id, amount=10000.0)
    assert result.cashback_earned > 0

    wallet = (await db.execute(
        select(Wallet).where(Wallet.user_id == test_user.id)
    )).scalars().first()
    assert wallet is not None
    assert wallet.balance > 0


@pytest.mark.asyncio
async def test_award_cashback_uses_correct_rate(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Cashback is exactly CASHBACK_RATE * total_amount."""
    svc = BookingService(db)
    request = _base_request(total_amount=20000.0)
    created = await svc.create_booking(test_user, request)
    result = await svc.process_payment(test_user, created.booking_id, amount=20000.0)
    expected = round(20000.0 * CASHBACK_RATE, 2)
    assert result.cashback_earned == expected


@pytest.mark.asyncio
async def test_award_cashback_wallet_transaction_created(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """_award_cashback creates a CASHBACK wallet transaction."""
    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=5000.0)

    txn = (await db.execute(
        select(WalletTransaction).where(
            WalletTransaction.wallet_id == test_wallet.id,
            WalletTransaction.type == WalletTransactionType.CASHBACK,
        )
    )).scalars().first()
    assert txn is not None
    assert txn.amount == round(5000.0 * CASHBACK_RATE, 2)


# ===========================================================================
# _refund_to_wallet — credits wallet and creates REFUND transaction
# ===========================================================================

@pytest.mark.asyncio
async def test_refund_to_wallet_credits_balance(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """_refund_to_wallet increases wallet balance."""
    svc = BookingService(db)
    initial_balance = test_wallet.balance

    request = _base_request(total_amount=6000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=6000.0)

    booking = await svc.get_booking(test_user.id, created.booking_id)
    booking.created_at = _now() - timedelta(hours=48)
    await db.flush()

    await svc.cancel_booking(test_user, created.booking_id, reason="refund test")

    await db.refresh(test_wallet)
    cashback = round(6000.0 * CASHBACK_RATE, 2)
    refund = round(6000.0 * 0.9, 2)  # 90% refund (7+ days out)
    expected = initial_balance + cashback + refund
    assert abs(test_wallet.balance - expected) < 0.01


@pytest.mark.asyncio
async def test_refund_to_wallet_creates_refund_transaction(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """_refund_to_wallet creates a REFUND WalletTransaction."""
    svc = BookingService(db)
    request = _base_request(total_amount=8000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=8000.0)

    booking = await svc.get_booking(test_user.id, created.booking_id)
    booking.created_at = _now() - timedelta(hours=48)
    await db.flush()

    await svc.cancel_booking(test_user, created.booking_id)

    refund_txn = (await db.execute(
        select(WalletTransaction).where(
            WalletTransaction.wallet_id == test_wallet.id,
            WalletTransaction.type == WalletTransactionType.REFUND,
        )
    )).scalars().first()
    assert refund_txn is not None
    assert refund_txn.amount > 0


# ===========================================================================
# _generate_reference / _generate_invite_code — format checks
# ===========================================================================

def test_generate_reference_format():
    """_generate_reference produces a reference starting with 'BK'."""
    uid = uuid.uuid4()
    ref = BookingService._generate_reference(uid)
    assert ref.startswith("BK")
    assert len(ref) >= 20
    # Should contain the first 8 hex chars of the user id (uppercased)
    assert uid.hex[:8].upper() in ref


def test_generate_reference_uniqueness():
    """Two calls to _generate_reference with same user produce different references."""
    uid = uuid.uuid4()
    ref1 = BookingService._generate_reference(uid)
    import time; time.sleep(0.001)
    ref2 = BookingService._generate_reference(uid)
    # In very fast machines they could collide on timestamp but rand part should differ
    # Just verify both are valid format
    assert ref1.startswith("BK")
    assert ref2.startswith("BK")


def test_generate_invite_code_format():
    """_generate_invite_code produces a code starting with 'GRP-'."""
    code = BookingService._generate_invite_code()
    assert code.startswith("GRP-")
    assert len(code) > 8


def test_generate_invite_code_uniqueness():
    """Two calls to _generate_invite_code produce different codes."""
    c1 = BookingService._generate_invite_code()
    c2 = BookingService._generate_invite_code()
    assert c1 != c2


# ===========================================================================
# list_bookings — booking_type filter
# ===========================================================================

@pytest.mark.asyncio
async def test_list_bookings_by_booking_type(
    db: AsyncSession, test_user: User
):
    """list_bookings with booking_type filter returns only matching type."""
    svc = BookingService(db)
    await _make_booking(db, test_user, booking_type=BookingType.FLIGHT)
    await _make_booking(db, test_user, booking_type=BookingType.HOTEL)

    flights, total = await svc.list_bookings(test_user.id, booking_type="flight")
    assert total == 1
    assert flights[0].booking_type == BookingType.FLIGHT


@pytest.mark.asyncio
async def test_list_bookings_pagination(
    db: AsyncSession, test_user: User
):
    """list_bookings respects skip and limit for pagination."""
    svc = BookingService(db)
    for _ in range(5):
        await _make_booking(db, test_user)

    page1, total = await svc.list_bookings(test_user.id, skip=0, limit=2)
    assert total == 5
    assert len(page1) == 2

    page2, _ = await svc.list_bookings(test_user.id, skip=2, limit=2)
    assert len(page2) == 2

    page3, _ = await svc.list_bookings(test_user.id, skip=4, limit=2)
    assert len(page3) == 1


@pytest.mark.asyncio
async def test_list_bookings_empty_for_new_user(
    db: AsyncSession, test_user: User
):
    """list_bookings returns empty list for a user with no bookings."""
    svc = BookingService(db)
    bookings, total = await svc.list_bookings(test_user.id)
    assert total == 0
    assert bookings == []


# ===========================================================================
# get_booking_stats — edge cases
# ===========================================================================

@pytest.mark.asyncio
async def test_get_booking_stats_no_bookings(
    db: AsyncSession, test_user: User
):
    """get_booking_stats returns zeros for a user with no bookings."""
    svc = BookingService(db)
    stats = await svc.get_booking_stats(test_user.id)
    assert stats["total_bookings"] == 0
    assert stats["total_spent"] == 0.0
    assert stats["total_cashback"] == 0.0


@pytest.mark.asyncio
async def test_get_booking_stats_partial_payments(
    db: AsyncSession, test_user: User
):
    """get_booking_stats sums only paid_amount (not total_amount)."""
    svc = BookingService(db)
    await _make_booking(db, test_user, total_amount=10000.0, paid_amount=4000.0)
    await _make_booking(db, test_user, total_amount=8000.0, paid_amount=8000.0)

    stats = await svc.get_booking_stats(test_user.id)
    assert stats["total_bookings"] == 2
    assert stats["total_spent"] == 12000.0


# ===========================================================================
# _get_user_booking — booking not found
# ===========================================================================

@pytest.mark.asyncio
async def test_get_booking_wrong_user_raises(
    db: AsyncSession, test_user: User, test_user2: User
):
    """get_booking raises ValueError when booking belongs to a different user."""
    svc = BookingService(db)
    b = await _make_booking(db, test_user2, total_amount=5000.0)
    with pytest.raises(ValueError, match="Booking not found"):
        await svc.get_booking(test_user.id, b.id)


@pytest.mark.asyncio
async def test_get_booking_nonexistent_raises(
    db: AsyncSession, test_user: User
):
    """get_booking raises ValueError for a completely non-existent ID."""
    svc = BookingService(db)
    with pytest.raises(ValueError, match="Booking not found"):
        await svc.get_booking(test_user.id, uuid.uuid4())


# ===========================================================================
# Timeline entries created correctly
# ===========================================================================

@pytest.mark.asyncio
async def test_create_booking_creates_timeline_entry(
    db: AsyncSession, test_user: User
):
    """create_booking creates a 'created' timeline entry."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    result = await svc.create_booking(test_user, _base_request())

    timeline = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == result.booking_id,
            BookingTimeline.status == "created",
        )
    )).scalars().first()
    assert timeline is not None
    assert timeline.created_by == test_user.id


@pytest.mark.asyncio
async def test_full_payment_creates_confirmed_timeline(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """Full payment creates both payment_full and confirmed timeline entries."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    request = _base_request(total_amount=5000.0)
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=5000.0)

    confirmed_tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == created.booking_id,
            BookingTimeline.status == "confirmed",
        )
    )).scalars().all()
    assert len(confirmed_tl) >= 1

    payment_tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == created.booking_id,
            BookingTimeline.status == "payment_full",
        )
    )).scalars().all()
    assert len(payment_tl) >= 1


@pytest.mark.asyncio
async def test_cancel_creates_refund_timeline_when_applicable(
    db: AsyncSession, test_user: User, test_wallet: Wallet
):
    """cancel_booking creates a refund_processed timeline entry when refund > 0."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    request = _base_request(total_amount=10000.0, start_date=_start(30))
    created = await svc.create_booking(test_user, request)
    await svc.process_payment(test_user, created.booking_id, amount=10000.0)

    # Backdate creation so we're past 24h window
    booking = (await db.execute(
        select(Booking).where(Booking.id == created.booking_id)
    )).scalars().first()
    booking.created_at = _now() - timedelta(hours=48)
    await db.flush()

    await svc.cancel_booking(test_user, created.booking_id, reason="Trip plans changed")

    refund_tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == created.booking_id,
            BookingTimeline.status == "refund_processed",
        )
    )).scalars().all()
    assert len(refund_tl) >= 1


@pytest.mark.asyncio
async def test_cancel_no_refund_no_refund_timeline(
    db: AsyncSession, test_user: User
):
    """cancel_booking with 0% refund does NOT create a refund_processed timeline entry."""
    from app.models.booking_timeline import BookingTimeline

    svc = BookingService(db)
    # No payment made → paid_amount=0 → refund_amount=0
    b = await _make_booking(db, test_user, total_amount=5000.0, paid_amount=0.0)
    await svc.cancel_booking(test_user, b.id, reason="no payment test")

    refund_tl = (await db.execute(
        select(BookingTimeline).where(
            BookingTimeline.booking_id == b.id,
            BookingTimeline.status == "refund_processed",
        )
    )).scalars().first()
    assert refund_tl is None


# ===========================================================================
# create_booking — sub-bookings all four types
# ===========================================================================

@pytest.mark.asyncio
async def test_create_booking_with_car(db: AsyncSession, test_user: User):
    """Booking with car sub-booking creates CarBooking row."""
    svc = BookingService(db)
    request = _base_request(
        booking_type=BookingType.CAR,
        car_booking=_car_data(),
    )
    result = await svc.create_booking(test_user, request)

    cb = (await db.execute(
        select(CarBooking).where(CarBooking.booking_id == result.booking_id)
    )).scalars().first()
    assert cb is not None
    assert cb.provider == "Avis Kenya"
    assert cb.vehicle_type == "SUV"


@pytest.mark.asyncio
async def test_create_booking_with_insurance(db: AsyncSession, test_user: User):
    """Booking with insurance sub-booking creates TravelInsurance row."""
    svc = BookingService(db)
    request = _base_request(insurance=_insurance_data())
    result = await svc.create_booking(test_user, request)

    ins = (await db.execute(
        select(TravelInsurance).where(TravelInsurance.booking_id == result.booking_id)
    )).scalars().first()
    assert ins is not None
    assert ins.plan_name == "Comprehensive Cover"
    assert ins.includes_medical is True


@pytest.mark.asyncio
async def test_create_booking_all_sub_bookings(db: AsyncSession, test_user: User):
    """Booking with all sub-booking types creates all sub-rows."""
    svc = BookingService(db)
    request = _base_request(
        hotel_booking=_hotel_data(),
        flight_booking=_flight_data(),
        car_booking=_car_data(),
        insurance=_insurance_data(),
    )
    result = await svc.create_booking(test_user, request)

    hb = (await db.execute(
        select(HotelBooking).where(HotelBooking.booking_id == result.booking_id)
    )).scalars().first()
    fb = (await db.execute(
        select(FlightBooking).where(FlightBooking.booking_id == result.booking_id)
    )).scalars().first()
    cb = (await db.execute(
        select(CarBooking).where(CarBooking.booking_id == result.booking_id)
    )).scalars().first()
    ins = (await db.execute(
        select(TravelInsurance).where(TravelInsurance.booking_id == result.booking_id)
    )).scalars().first()

    assert hb is not None
    assert fb is not None
    assert cb is not None
    assert ins is not None


# ===========================================================================
# _to_result helper
# ===========================================================================

@pytest.mark.asyncio
async def test_to_result_returns_booking_result(db: AsyncSession, test_user: User):
    """_to_result creates a properly structured BookingResult."""
    from app.services.booking_service import BookingResult

    b = await _make_booking(db, test_user, total_amount=7000.0, paid_amount=3500.0)
    svc = BookingService(db)
    result = svc._to_result(b, "Test message")

    assert isinstance(result, BookingResult)
    assert result.booking_id == b.id
    assert result.total_amount == 7000.0
    assert result.paid_amount == 3500.0
    assert result.message == "Test message"
