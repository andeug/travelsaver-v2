import pytest
from datetime import datetime, timedelta
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.booking import Booking
from app.models.destination import Destination


@pytest.mark.booking
@pytest.mark.unit
class TestBooking:
    """Test booking endpoints."""

    async def test_create_booking_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        """Test successful booking creation."""
        # Create a test destination
        destination = Destination(
            name="Paris, France",
            slug="paris-france",
            description="The City of Light",
            location="Paris, France",
            latitude=48.8566,
            longitude=2.3522,
            country="FR",
            category="city",
            rating=4.8,
            image_url="https://example.com/paris.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        check_in = (datetime.now() + timedelta(days=30)).date()
        check_out = (datetime.now() + timedelta(days=37)).date()

        payload = {
            "destination_id": str(destination.id),
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guests": 2,
            "notes": "Late arrival expected",
        }

        response = await async_client.post(
            "/api/bookings", json=payload, headers=auth_headers
        )

        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["destination_id"] == str(destination.id)
        assert data["data"]["status"] == "PENDING"
        assert data["data"]["total_price"] > 0
        assert "id" in data["data"]

    async def test_create_booking_invalid_dates(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        """Test booking creation fails with invalid dates."""
        destination = Destination(
            name="Tokyo",
            slug="tokyo",
            description="Tokyo",
            location="Tokyo, Japan",
            latitude=35.6762,
            longitude=139.6503,
            country="JP",
            category="city",
            rating=4.7,
            image_url="https://example.com/tokyo.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        # Check-out before check-in
        check_in = (datetime.now() + timedelta(days=30)).date()
        check_out = (datetime.now() + timedelta(days=20)).date()

        payload = {
            "destination_id": str(destination.id),
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guests": 1,
        }

        response = await async_client.post(
            "/api/bookings", json=payload, headers=auth_headers
        )

        assert response.status_code == 422

    async def test_create_booking_past_dates(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        """Test booking creation fails with past dates."""
        destination = Destination(
            name="Bali",
            slug="bali",
            description="Bali",
            location="Bali, Indonesia",
            latitude=-8.6705,
            longitude=115.2126,
            country="ID",
            category="beach",
            rating=4.6,
            image_url="https://example.com/bali.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        # Past dates
        check_in = (datetime.now() - timedelta(days=10)).date()
        check_out = (datetime.now() - timedelta(days=5)).date()

        payload = {
            "destination_id": str(destination.id),
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guests": 1,
        }

        response = await async_client.post(
            "/api/bookings", json=payload, headers=auth_headers
        )

        assert response.status_code == 422

    async def test_create_booking_destination_not_found(
        self, async_client: AsyncClient, auth_headers: dict
    ):
        """Test booking creation fails with nonexistent destination."""
        check_in = (datetime.now() + timedelta(days=30)).date()
        check_out = (datetime.now() + timedelta(days=37)).date()

        payload = {
            "destination_id": "00000000-0000-0000-0000-000000000000",
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guests": 1,
        }

        response = await async_client.post(
            "/api/bookings", json=payload, headers=auth_headers
        )

        assert response.status_code == 404

    async def test_create_booking_unauthorized(self, async_client: AsyncClient):
        """Test booking creation fails without authentication."""
        check_in = (datetime.now() + timedelta(days=30)).date()
        check_out = (datetime.now() + timedelta(days=37)).date()

        payload = {
            "destination_id": "00000000-0000-0000-0000-000000000000",
            "check_in": check_in.isoformat(),
            "check_out": check_out.isoformat(),
            "guests": 1,
        }

        response = await async_client.post("/api/bookings", json=payload)

        assert response.status_code == 401

    async def test_list_bookings_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test listing user's bookings."""
        response = await async_client.get("/api/bookings", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert len(data["data"]["items"]) == 2
        assert "pagination" in data["data"]

    async def test_list_bookings_pagination(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test booking list pagination."""
        response = await async_client.get(
            "/api/bookings?page=1&limit=1", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 1
        assert data["data"]["pagination"]["total"] == 2
        assert data["data"]["pagination"]["pages"] == 2

    async def test_list_bookings_filter_by_status(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test filtering bookings by status."""
        response = await async_client.get(
            "/api/bookings?status=CONFIRMED", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 1
        assert data["data"]["items"][0]["status"] == "CONFIRMED"

    async def test_list_bookings_unauthorized(self, async_client: AsyncClient):
        """Test listing bookings fails without authentication."""
        response = await async_client.get("/api/bookings")

        assert response.status_code == 401

    async def test_get_booking_detail_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test getting booking details."""
        bookings = seed_bookings
        booking_id = str(bookings[0].id)

        response = await async_client.get(
            f"/api/bookings/{booking_id}", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["id"] == booking_id
        assert data["data"]["status"] == "CONFIRMED"
        assert "destination" in data["data"]
        assert "check_in" in data["data"]

    async def test_get_booking_detail_not_found(
        self, async_client: AsyncClient, auth_headers: dict
    ):
        """Test getting booking details for nonexistent booking."""
        response = await async_client.get(
            "/api/bookings/00000000-0000-0000-0000-000000000000",
            headers=auth_headers,
        )

        assert response.status_code == 404

    async def test_get_booking_detail_unauthorized(
        self,
        async_client: AsyncClient,
        test_user_2: User,
        auth_headers_2: dict,
        seed_bookings,
    ):
        """Test getting other user's booking details fails."""
        bookings = seed_bookings
        booking_id = str(bookings[0].id)

        # test_user_2 should not be able to access test_user's booking
        response = await async_client.get(
            f"/api/bookings/{booking_id}", headers=auth_headers_2
        )

        assert response.status_code == 403

    async def test_cancel_booking_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test successful booking cancellation."""
        bookings = seed_bookings
        # Cancel the PENDING booking
        booking_id = str(bookings[1].id)

        response = await async_client.delete(
            f"/api/bookings/{booking_id}",
            headers=auth_headers,
            json={"reason": "Change of plans"},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["status"] == "CANCELLED"

    async def test_cancel_booking_already_cancelled(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        seed_bookings,
    ):
        """Test cancelling already cancelled booking fails."""
        bookings = seed_bookings
        booking_id = str(bookings[0].id)

        # Cancel once
        await async_client.delete(
            f"/api/bookings/{booking_id}",
            headers=auth_headers,
            json={"reason": "Change of plans"},
        )

        # Try to cancel again
        response = await async_client.delete(
            f"/api/bookings/{booking_id}",
            headers=auth_headers,
            json={"reason": "Second attempt"},
        )

        assert response.status_code == 409

    async def test_cancel_booking_completed(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        seed_bookings,
    ):
        """Test cancelling completed booking fails."""
        bookings = seed_bookings
        booking = bookings[0]

        # Change status to COMPLETED
        booking.status = "COMPLETED"
        db_session.add(booking)
        await db_session.commit()

        response = await async_client.delete(
            f"/api/bookings/{str(booking.id)}",
            headers=auth_headers,
            json={"reason": "Change of plans"},
        )

        assert response.status_code == 409

    async def test_update_booking_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test updating booking details."""
        bookings = seed_bookings
        booking = bookings[1]
        new_check_in = (datetime.now() + timedelta(days=32)).date()

        payload = {
            "check_in": new_check_in.isoformat(),
            "notes": "Updated notes",
        }

        response = await async_client.put(
            f"/api/bookings/{str(booking.id)}",
            json=payload,
            headers=auth_headers,
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["notes"] == "Updated notes"

    async def test_update_booking_confirmed_fails(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        seed_bookings,
    ):
        """Test updating confirmed booking fails."""
        bookings = seed_bookings
        # booking[0] is CONFIRMED
        booking = bookings[0]
        new_check_in = (datetime.now() + timedelta(days=32)).date()

        payload = {
            "check_in": new_check_in.isoformat(),
        }

        response = await async_client.put(
            f"/api/bookings/{str(booking.id)}",
            json=payload,
            headers=auth_headers,
        )

        assert response.status_code == 409


@pytest.mark.booking
@pytest.mark.integration
class TestBookingIntegration:
    """Integration tests for booking flow."""

    async def test_full_booking_flow(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
    ):
        """Test complete booking flow: create -> pay -> confirm."""
        # Create destination
        destination = Destination(
            name="Venice",
            slug="venice",
            description="City of canals",
            location="Venice, Italy",
            latitude=45.4408,
            longitude=12.3155,
            country="IT",
            category="city",
            rating=4.7,
            image_url="https://example.com/venice.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        # Create wallet
        from app.models.wallet import Wallet

        wallet = Wallet(user_id=test_user.id, balance=5000.00, currency="USD")
        db_session.add(wallet)
        await db_session.commit()

        # Create booking
        check_in = (datetime.now() + timedelta(days=30)).date()
        check_out = (datetime.now() + timedelta(days=35)).date()

        create_response = await async_client.post(
            "/api/bookings",
            json={
                "destination_id": str(destination.id),
                "check_in": check_in.isoformat(),
                "check_out": check_out.isoformat(),
                "guests": 1,
            },
            headers=auth_headers,
        )
        assert create_response.status_code == 201
        booking_id = create_response.json()["data"]["id"]
        total_price = create_response.json()["data"]["total_price"]

        # Get booking details
        get_response = await async_client.get(
            f"/api/bookings/{booking_id}", headers=auth_headers
        )
        assert get_response.status_code == 200
        assert get_response.json()["data"]["status"] == "PENDING"

        # Pay for booking
        pay_response = await async_client.post(
            f"/api/bookings/{booking_id}/payment",
            json={
                "payment_method": "WALLET",
                "amount": total_price,
            },
            headers=auth_headers,
        )
        assert pay_response.status_code == 200
        assert pay_response.json()["data"]["status"] == "CONFIRMED"

        # Verify final booking status
        final_response = await async_client.get(
            f"/api/bookings/{booking_id}", headers=auth_headers
        )
        assert final_response.status_code == 200
        assert final_response.json()["data"]["status"] == "CONFIRMED"
