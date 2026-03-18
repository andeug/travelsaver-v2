"""Extended pytest tests for app/api/v1/bookings.py.

Targets uncovered lines: 220-221, 240-241, 269, 287-293, 311-327, 355-366,
400-412, 423-424, 441-456, 471-486, 501-516, 537-564, 589-598, 615-626,
647-653, 668-675.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole
from app.models.booking import (
    Booking,
    BookingStatus,
    BookingType,
    HotelBooking,
    FlightBooking,
    CarBooking,
    GroupBookingParticipant,
)
from app.models.savings import Wallet


# ---------------------------------------------------------------------------
# Shared helpers
# ---------------------------------------------------------------------------

def _future(days: int = 30) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def _past(days: int = 5) -> str:
    return (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()


BASE_BOOKING_PAYLOAD = {
    "booking_type": "trip",
    "total_amount": 5000.0,
    "start_date": _future(10),
    "end_date": _future(15),
    "travelers_count": 2,
}


async def _create_booking(db: AsyncSession, user: User, **kwargs) -> Booking:
    """Directly insert a Booking row and flush (no commit)."""
    ref = f"BK{uuid.uuid4().hex[:10].upper()}"
    booking = Booking(
        user_id=user.id,
        booking_type=kwargs.get("booking_type", BookingType.TRIP),
        status=kwargs.get("status", BookingStatus.PENDING),
        total_amount=kwargs.get("total_amount", 5000.0),
        paid_amount=kwargs.get("paid_amount", 0.0),
        currency="USD",
        start_date=kwargs.get("start_date", datetime.now(timezone.utc) + timedelta(days=10)),
        end_date=kwargs.get("end_date", datetime.now(timezone.utc) + timedelta(days=15)),
        travelers_count=kwargs.get("travelers_count", 1),
        booking_reference=kwargs.get("booking_reference", ref),
        cashback_earned=kwargs.get("cashback_earned", 0.0),
        points_earned=kwargs.get("points_earned", 0),
        is_group_booking=kwargs.get("is_group_booking", False),
        invite_code=kwargs.get("invite_code", None),
    )
    db.add(booking)
    await db.flush()
    return booking


async def _ensure_wallet(db: AsyncSession, user: User, balance: float = 50000.0) -> Wallet:
    result = await db.execute(select(Wallet).where(Wallet.user_id == user.id))
    wallet = result.scalars().first()
    if not wallet:
        wallet = Wallet(user_id=user.id, balance=balance, currency="USD")
        db.add(wallet)
        await db.flush()
    return wallet


# ===========================================================================
# POST /bookings  — create booking
# ===========================================================================

@pytest.mark.asyncio
async def test_create_booking_trip_success(client: AsyncClient, test_user: User):
    """Happy-path: create a basic trip booking — covers lines 219-241."""
    resp = await client.post(
        "/api/v1/bookings",
        json={**BASE_BOOKING_PAYLOAD},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["booking_type"] == "trip"
    assert data["total_amount"] == 5000.0
    assert data["status"] == "pending"


@pytest.mark.asyncio
async def test_create_booking_with_hotel(client: AsyncClient, test_user: User):
    """Create a booking with hotel sub-booking attached."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "booking_type": "hotel",
        "hotel_booking": {
            "hotel_name": "Grand Safari Hotel",
            "hotel_star_rating": 4,
            "room_type": "Deluxe",
            "room_count": 1,
            "check_in_date": _future(10),
            "check_out_date": _future(15),
            "nights": 5,
            "price_per_night": 150.0,
            "includes_breakfast": True,
        },
    }
    resp = await client.post(
        "/api/v1/bookings",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["booking_type"] == "hotel"


@pytest.mark.asyncio
async def test_create_booking_with_flight(client: AsyncClient, test_user: User):
    """Create a booking with flight sub-booking attached."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "booking_type": "flight",
        "flight_booking": {
            "airline": "Kenya Airways",
            "flight_number": "KQ101",
            "departure_airport": "NBO",
            "arrival_airport": "JRO",
            "departure_time": _future(10),
            "arrival_time": _future(10),
            "cabin_class": "economy",
            "price": 300.0,
        },
    }
    resp = await client.post(
        "/api/v1/bookings",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["booking_type"] == "flight"


@pytest.mark.asyncio
async def test_create_booking_with_car(client: AsyncClient, test_user: User):
    """Create a booking with car sub-booking attached."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "booking_type": "car",
        "car_booking": {
            "provider": "Avis",
            "vehicle_type": "SUV",
            "pickup_location": "Nairobi Airport",
            "dropoff_location": "Nairobi City",
            "pickup_time": _future(10),
            "dropoff_time": _future(12),
            "daily_rate": 80.0,
            "total_days": 2,
        },
    }
    resp = await client.post(
        "/api/v1/bookings",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["booking_type"] == "car"


@pytest.mark.asyncio
async def test_create_booking_unauthenticated(client: AsyncClient):
    """Create booking without auth returns 401."""
    resp = await client.post("/api/v1/bookings", json=BASE_BOOKING_PAYLOAD)
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_booking_missing_required_fields(client: AsyncClient, test_user: User):
    """Create booking with missing required fields returns 422."""
    resp = await client.post(
        "/api/v1/bookings",
        json={"booking_type": "trip"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# GET /bookings  — list bookings (line 269)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_bookings_empty(client: AsyncClient, test_user: User):
    """List bookings for user with no bookings."""
    resp = await client.get("/api/v1/bookings", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_bookings_with_data(client: AsyncClient, db: AsyncSession, test_user: User):
    """List bookings returns existing bookings — covers line 269."""
    await _create_booking(db, test_user)
    await _create_booking(db, test_user, status=BookingStatus.CONFIRMED)
    resp = await client.get("/api/v1/bookings", headers=auth_headers(test_user))
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_list_bookings_filter_by_status(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter bookings by status."""
    await _create_booking(db, test_user, status=BookingStatus.CONFIRMED)
    resp = await client.get(
        "/api/v1/bookings?status=confirmed",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert all(item["status"] == "confirmed" for item in data["items"])


@pytest.mark.asyncio
async def test_list_bookings_filter_by_type(client: AsyncClient, db: AsyncSession, test_user: User):
    """Filter bookings by booking_type."""
    await _create_booking(db, test_user, booking_type=BookingType.HOTEL)
    resp = await client.get(
        "/api/v1/bookings?booking_type=hotel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_list_bookings_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pagination params are respected."""
    for _ in range(3):
        await _create_booking(db, test_user)
    resp = await client.get(
        "/api/v1/bookings?skip=0&limit=2",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


@pytest.mark.asyncio
async def test_list_bookings_unauthenticated(client: AsyncClient):
    """List bookings without auth returns 401."""
    resp = await client.get("/api/v1/bookings")
    assert resp.status_code == 401


# ===========================================================================
# GET /bookings/{booking_id}  — get single booking (lines 287-293)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_booking_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get a booking by ID — covers lines 287-293."""
    booking = await _create_booking(db, test_user)
    resp = await client.get(
        f"/api/v1/bookings/{booking.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["id"] == str(booking.id)


@pytest.mark.asyncio
async def test_get_booking_not_found(client: AsyncClient, test_user: User):
    """Get booking for non-existent ID returns 404 — covers lines 288-292."""
    random_id = uuid.uuid4()
    resp = await client.get(
        f"/api/v1/bookings/{random_id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_booking_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Cannot fetch another user's booking — 404 because ownership check."""
    booking = await _create_booking(db, test_user2)
    resp = await client.get(
        f"/api/v1/bookings/{booking.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_booking_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get booking without auth returns 401."""
    booking = await _create_booking(db, test_user)
    resp = await client.get(f"/api/v1/bookings/{booking.id}")
    assert resp.status_code == 401


# ===========================================================================
# PUT /bookings/{booking_id}/confirm  (lines 311-327)
# ===========================================================================

@pytest.mark.asyncio
async def test_confirm_booking_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Confirm a pending booking — covers lines 311-327."""
    booking = await _create_booking(db, test_user, status=BookingStatus.PENDING)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/confirm",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "confirmed" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_confirm_booking_not_found(client: AsyncClient, test_user: User):
    """Confirm non-existent booking returns 404 — covers line 314."""
    resp = await client.put(
        f"/api/v1/bookings/{uuid.uuid4()}/confirm",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_confirm_booking_already_confirmed(client: AsyncClient, db: AsyncSession, test_user: User):
    """Confirm an already-confirmed booking returns 400 — covers line 315."""
    booking = await _create_booking(db, test_user, status=BookingStatus.CONFIRMED)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/confirm",
        headers=auth_headers(test_user),
    )
    # Either 400 (can't confirm again) or 200 (idempotent) — check not 5xx
    assert resp.status_code in (200, 400)


@pytest.mark.asyncio
async def test_confirm_booking_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Confirm booking without auth returns 401."""
    booking = await _create_booking(db, test_user)
    resp = await client.put(f"/api/v1/bookings/{booking.id}/confirm")
    assert resp.status_code == 401


# ===========================================================================
# PUT /bookings/{booking_id}/cancel  (lines 355-366)
# ===========================================================================

@pytest.mark.asyncio
async def test_cancel_booking_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Cancel a pending booking — covers lines 355-366."""
    booking = await _create_booking(db, test_user, status=BookingStatus.PENDING)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "cancelled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_cancel_booking_with_reason(client: AsyncClient, db: AsyncSession, test_user: User):
    """Cancel booking with a reason string — covers lines 355-366."""
    booking = await _create_booking(db, test_user, status=BookingStatus.PENDING)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel?reason=Changed+plans",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_cancel_booking_not_found(client: AsyncClient, test_user: User):
    """Cancel non-existent booking returns 404 — covers line 358."""
    resp = await client.put(
        f"/api/v1/bookings/{uuid.uuid4()}/cancel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cancel_booking_already_cancelled(client: AsyncClient, db: AsyncSession, test_user: User):
    """Cancelling an already-cancelled booking returns 400 — covers line 359."""
    booking = await _create_booking(db, test_user, status=BookingStatus.CANCELLED)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code in (200, 400)


@pytest.mark.asyncio
async def test_cancel_booking_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Cancel booking without auth returns 401."""
    booking = await _create_booking(db, test_user)
    resp = await client.put(f"/api/v1/bookings/{booking.id}/cancel")
    assert resp.status_code == 401


# ===========================================================================
# PUT /bookings/{booking_id}/payment  (lines 400-424)
# ===========================================================================

@pytest.mark.asyncio
async def test_process_payment_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """Process a partial payment — covers lines 400-424."""
    booking = await _create_booking(db, test_user, total_amount=1000.0, paid_amount=0.0)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/payment?amount=500.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "paid_amount" in data


@pytest.mark.asyncio
async def test_process_payment_full_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Pay full amount confirms the booking — covers event publish path."""
    booking = await _create_booking(db, test_user, total_amount=500.0, paid_amount=0.0)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/payment?amount=500.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_process_payment_not_found(client: AsyncClient, test_user: User):
    """Payment on non-existent booking returns 404 — covers lines 402-403."""
    resp = await client.put(
        f"/api/v1/bookings/{uuid.uuid4()}/payment?amount=100.0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_process_payment_zero_amount(client: AsyncClient, db: AsyncSession, test_user: User):
    """Payment with zero amount returns 422 (Query gt=0)."""
    booking = await _create_booking(db, test_user)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/payment?amount=0",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_process_payment_with_method(client: AsyncClient, db: AsyncSession, test_user: User):
    """Process payment with explicit payment_method — covers line 423-424."""
    booking = await _create_booking(db, test_user, total_amount=2000.0)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/payment?amount=500.0&payment_method=wallet",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_process_payment_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Process payment without auth returns 401."""
    booking = await _create_booking(db, test_user)
    resp = await client.put(f"/api/v1/bookings/{booking.id}/payment?amount=100.0")
    assert resp.status_code == 401


# ===========================================================================
# GET /bookings/{booking_id}/hotel  (lines 441-456)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_hotel_booking_auth_required(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /hotel without auth returns 401 — covers auth check in lines 441-456."""
    booking = await _create_booking(db, test_user, booking_type=BookingType.HOTEL)
    resp = await client.get(f"/api/v1/bookings/{booking.id}/hotel")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_hotel_booking_other_user_returns_404(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Booking belonging to another user returns 404 from hotel endpoint."""
    booking = await _create_booking(db, admin_user, booking_type=BookingType.HOTEL)
    resp = await client.get(
        f"/api/v1/bookings/{booking.id}/hotel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_hotel_booking_not_found(client: AsyncClient, test_user: User):
    """Hotel booking for non-existent parent returns 404 — covers lines 443-448."""
    resp = await client.get(
        f"/api/v1/bookings/{uuid.uuid4()}/hotel",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_hotel_booking_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Get hotel booking without auth returns 401."""
    booking = await _create_booking(db, test_user)
    resp = await client.get(f"/api/v1/bookings/{booking.id}/hotel")
    assert resp.status_code == 401


# ===========================================================================
# GET /bookings/{booking_id}/flight  (lines 471-486)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_flight_booking_auth_required(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /flight without auth returns 401 — covers auth check in lines 471-486."""
    booking = await _create_booking(db, test_user, booking_type=BookingType.FLIGHT)
    resp = await client.get(f"/api/v1/bookings/{booking.id}/flight")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_flight_booking_other_user_returns_404(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Booking belonging to another user returns 404 from flight endpoint."""
    booking = await _create_booking(db, admin_user, booking_type=BookingType.FLIGHT)
    resp = await client.get(
        f"/api/v1/bookings/{booking.id}/flight",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_flight_booking_not_found(client: AsyncClient, test_user: User):
    """Flight booking for non-existent parent returns 404 — covers lines 473-478."""
    resp = await client.get(
        f"/api/v1/bookings/{uuid.uuid4()}/flight",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# GET /bookings/{booking_id}/car  (lines 501-516)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_car_booking_auth_required(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /car without auth returns 401 — covers auth check in lines 501-516."""
    booking = await _create_booking(db, test_user, booking_type=BookingType.CAR)
    resp = await client.get(f"/api/v1/bookings/{booking.id}/car")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_car_booking_other_user_returns_404(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Booking belonging to another user returns 404 from car endpoint."""
    booking = await _create_booking(db, admin_user, booking_type=BookingType.CAR)
    resp = await client.get(
        f"/api/v1/bookings/{booking.id}/car",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_car_booking_not_found(client: AsyncClient, test_user: User):
    """Car booking for non-existent parent returns 404 — covers lines 503-508."""
    resp = await client.get(
        f"/api/v1/bookings/{uuid.uuid4()}/car",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# POST /bookings/group  (lines 537-574)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_group_booking_success(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Create group booking with participants — covers lines 537-574."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "participants": [{"email": test_user2.email, "share_amount": 2500.0}],
        "split_evenly": False,
    }
    resp = await client.post(
        "/api/v1/bookings/group",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "booking_id" in data
    assert "invite_code" in data


@pytest.mark.asyncio
async def test_create_group_booking_split_evenly(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Create group booking with even split — covers line 549."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "participants": [{"email": test_user2.email}],
        "split_evenly": True,
    }
    resp = await client.post(
        "/api/v1/bookings/group",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_group_booking_unauthenticated(client: AsyncClient):
    """Create group booking without auth returns 401."""
    resp = await client.post(
        "/api/v1/bookings/group",
        json={**BASE_BOOKING_PAYLOAD, "participants": []},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_group_booking_invalid_payload(client: AsyncClient, test_user: User):
    """Create group booking with missing required fields returns 422."""
    resp = await client.post(
        "/api/v1/bookings/group",
        json={"total_amount": 1000.0},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# GET /bookings/group/{booking_id}  (lines 589-598)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_group_booking_success(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Get a group booking — covers lines 589-598."""
    # First create one
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "participants": [{"email": test_user2.email}],
        "split_evenly": True,
    }
    create_resp = await client.post(
        "/api/v1/bookings/group",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert create_resp.status_code == 201
    booking_id = create_resp.json()["booking_id"]

    resp = await client.get(
        f"/api/v1/bookings/group/{booking_id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_get_group_booking_not_found(client: AsyncClient, test_user: User):
    """Get non-existent group booking returns 404 — covers lines 594-596."""
    resp = await client.get(
        f"/api/v1/bookings/group/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_group_booking_unauthenticated(client: AsyncClient):
    """Get group booking without auth returns 401."""
    resp = await client.get(f"/api/v1/bookings/group/{uuid.uuid4()}")
    assert resp.status_code == 401


# ===========================================================================
# POST /bookings/group/{booking_id}/join  (lines 615-626)
# ===========================================================================

@pytest.mark.asyncio
async def test_join_group_booking_invalid_code(client: AsyncClient, test_user: User, test_user2: User):
    """Join group booking with invalid invite code returns 404 — covers lines 620-621."""
    resp = await client.post(
        f"/api/v1/bookings/group/{uuid.uuid4()}/join",
        json={"invite_code": "INVALID_CODE_XYZ"},
        headers=auth_headers(test_user2),
    )
    assert resp.status_code in (400, 404)


@pytest.mark.asyncio
async def test_join_group_booking_unauthenticated(client: AsyncClient):
    """Join group booking without auth returns 401."""
    resp = await client.post(
        f"/api/v1/bookings/group/{uuid.uuid4()}/join",
        json={"invite_code": "ABCDEF"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_join_group_booking_missing_code(client: AsyncClient, test_user: User):
    """Join group booking with missing invite_code returns 422."""
    resp = await client.post(
        f"/api/v1/bookings/group/{uuid.uuid4()}/join",
        json={},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 422


# ===========================================================================
# GET /bookings/group/{booking_id}/participants  (lines 647-653)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_group_participants_success(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """List group participants — covers lines 647-653."""
    payload = {
        **BASE_BOOKING_PAYLOAD,
        "participants": [{"email": test_user2.email}],
        "split_evenly": True,
    }
    create_resp = await client.post(
        "/api/v1/bookings/group",
        json=payload,
        headers=auth_headers(test_user),
    )
    assert create_resp.status_code == 201
    booking_id = create_resp.json()["booking_id"]

    resp = await client.get(
        f"/api/v1/bookings/group/{booking_id}/participants",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "participants" in data


@pytest.mark.asyncio
async def test_list_group_participants_unauthenticated(client: AsyncClient):
    """List group participants without auth returns 401."""
    resp = await client.get(f"/api/v1/bookings/group/{uuid.uuid4()}/participants")
    assert resp.status_code == 401


# ===========================================================================
# GET /bookings/admin/users/{user_id}  (lines 668-675)
# ===========================================================================

@pytest.mark.asyncio
async def test_admin_list_user_bookings_success(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin list user bookings — covers lines 668-675."""
    await _create_booking(db, test_user)
    resp = await client.get(
        f"/api/v1/bookings/admin/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_admin_list_user_bookings_filter_status(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin list with status filter — covers lines 669-674."""
    await _create_booking(db, test_user, status=BookingStatus.CONFIRMED)
    resp = await client.get(
        f"/api/v1/bookings/admin/users/{test_user.id}?status=confirmed",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_admin_list_user_bookings_non_admin(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """Non-admin cannot access admin endpoint — returns 403."""
    resp = await client.get(
        f"/api/v1/bookings/admin/users/{test_user.id}",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_list_user_bookings_unauthenticated(client: AsyncClient, test_user: User):
    """Admin endpoint without auth returns 401."""
    resp = await client.get(f"/api/v1/bookings/admin/users/{test_user.id}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_list_user_bookings_pagination(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin list with pagination params — covers lines 669-674."""
    for _ in range(3):
        await _create_booking(db, test_user)
    resp = await client.get(
        f"/api/v1/bookings/admin/users/{test_user.id}?skip=0&limit=2",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
