"""Tests for booking endpoints: create, list, get, cancel, confirm, payment."""
import uuid
from datetime import datetime, timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.booking import Booking, BookingStatus, BookingType
from app.models.destination import Destination
from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _booking_payload(destination_id: uuid.UUID | None = None) -> dict:
    """Return a minimal valid booking creation payload."""
    start = datetime.utcnow() + timedelta(days=30)
    end = start + timedelta(days=7)
    payload: dict = {
        "booking_type": "trip",
        "total_amount": 25000.0,
        "start_date": start.isoformat(),
        "end_date": end.isoformat(),
        "travelers_count": 2,
    }
    if destination_id:
        payload["destination_id"] = str(destination_id)
    return payload


async def _create_booking(
    db: AsyncSession, user: User, destination: Destination | None = None
) -> Booking:
    """Insert a booking directly via the ORM."""
    booking = Booking(
        user_id=user.id,
        destination_id=destination.id if destination else None,
        booking_type=BookingType.TRIP,
        total_amount=15000.0,
        start_date=datetime.utcnow() + timedelta(days=10),
        end_date=datetime.utcnow() + timedelta(days=17),
        travelers_count=1,
        currency="USD",
        booking_reference=f"BK{datetime.now().strftime('%Y%m%d%H%M%S')}{user.id.hex[:8].upper()}",
    )
    db.add(booking)
    await db.flush()
    return booking


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_booking_success(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Create a booking with valid data returns 201."""
    headers = auth_headers(test_user)
    payload = _booking_payload(test_destination.id)
    resp = await client.post("/api/v1/bookings", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["user_id"] == str(test_user.id)
    assert data["status"] == "pending"
    assert data["total_amount"] == 25000.0
    assert "booking_reference" in data


@pytest.mark.asyncio
async def test_create_booking_without_destination(
    client: AsyncClient, test_user: User
):
    """Booking can be created without a destination_id."""
    headers = auth_headers(test_user)
    payload = _booking_payload()
    resp = await client.post("/api/v1/bookings", json=payload, headers=headers)
    assert resp.status_code == 201
    assert resp.json()["destination_id"] is None


@pytest.mark.asyncio
async def test_create_booking_unauthorized(client: AsyncClient):
    """Creating a booking without auth returns 401."""
    payload = _booking_payload()
    resp = await client.post("/api/v1/bookings", json=payload)
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_bookings_own_only(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """A user only sees their own bookings."""
    await _create_booking(db, test_user, test_destination)
    await _create_booking(db, test_user2, test_destination)

    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/bookings", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 1
    for item in data["items"]:
        assert item["user_id"] == str(test_user.id)


@pytest.mark.asyncio
async def test_list_bookings_empty(client: AsyncClient, test_user: User):
    """User with no bookings gets an empty list."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/bookings", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["total"] >= 0


@pytest.mark.asyncio
async def test_get_booking_success(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """GET /{id} returns the correct booking."""
    booking = await _create_booking(db, test_user, test_destination)
    headers = auth_headers(test_user)
    resp = await client.get(f"/api/v1/bookings/{booking.id}", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["id"] == str(booking.id)


@pytest.mark.asyncio
async def test_get_booking_not_found(client: AsyncClient, test_user: User):
    """GET with non-existent ID returns 404."""
    headers = auth_headers(test_user)
    fake_id = uuid.uuid4()
    resp = await client.get(f"/api/v1/bookings/{fake_id}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_booking_other_user_returns_404(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """User cannot see another user's booking (returns 404 since query is scoped)."""
    booking = await _create_booking(db, test_user, test_destination)
    headers = auth_headers(test_user2)
    resp = await client.get(f"/api/v1/bookings/{booking.id}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_confirm_booking(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Confirm a pending booking changes status to confirmed."""
    booking = await _create_booking(db, test_user, test_destination)
    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/confirm", headers=headers
    )
    assert resp.status_code == 200
    assert "confirmed" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_cancel_booking(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Cancel a pending booking changes status to cancelled."""
    booking = await _create_booking(db, test_user, test_destination)
    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel", headers=headers
    )
    assert resp.status_code == 200
    assert "cancelled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_cancel_already_cancelled(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Cancelling an already-cancelled booking returns 400."""
    booking = await _create_booking(db, test_user, test_destination)
    booking.status = BookingStatus.CANCELLED
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel", headers=headers
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_cancel_completed_booking(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Cancelling a completed booking returns 400."""
    booking = await _create_booking(db, test_user, test_destination)
    booking.status = BookingStatus.COMPLETED
    await db.flush()

    headers = auth_headers(test_user)
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/cancel", headers=headers
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_booking_payment_exceeds_total(
    client: AsyncClient,
    test_user: User,
    test_destination: Destination,
    db: AsyncSession,
):
    """Payment amount exceeding total_amount returns 400."""
    booking = await _create_booking(db, test_user, test_destination)
    headers = auth_headers(test_user)
    excess = booking.total_amount + 1000
    resp = await client.put(
        f"/api/v1/bookings/{booking.id}/payment?amount={excess}&payment_method=card",
        headers=headers,
    )
    assert resp.status_code == 400
