import pytest
from decimal import Decimal
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.wallet import Wallet, WalletTransaction, WalletTopup


@pytest.mark.wallet
@pytest.mark.unit
class TestWallet:
    """Test wallet endpoints."""

    async def test_get_wallet_balance_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
    ):
        """Test getting wallet balance."""
        response = await async_client.get("/api/wallet", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["balance"] == 5000.00
        assert data["data"]["currency"] == "USD"
        assert data["data"]["user_id"] == str(test_user.id)

    async def test_get_wallet_balance_unauthorized(self, async_client: AsyncClient):
        """Test getting wallet balance without authentication."""
        response = await async_client.get("/api/wallet")

        assert response.status_code == 401

    async def test_get_wallet_balance_no_wallet(
        self,
        async_client: AsyncClient,
        test_user_2: User,
        auth_headers_2: dict,
    ):
        """Test getting wallet balance when user has no wallet."""
        response = await async_client.get("/api/wallet", headers=auth_headers_2)

        # Should return 404 or create wallet automatically depending on implementation
        assert response.status_code in [404, 200]

    async def test_top_up_wallet_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
    ):
        """Test initiating wallet top-up."""
        payload = {
            "amount": 500.00,
            "currency": "USD",
            "payment_method": "STRIPE",
        }

        response = await async_client.post(
            "/api/wallet/topup", json=payload, headers=auth_headers
        )

        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["amount"] == 500.00
        assert data["data"]["currency"] == "USD"
        assert data["data"]["payment_method"] == "STRIPE"
        assert data["data"]["payment_status"] == "PENDING"
        assert "id" in data["data"]
        assert "payment_url" in data["data"]

    async def test_top_up_wallet_invalid_amount(
        self, async_client: AsyncClient, auth_headers: dict, test_user_wallet: Wallet
    ):
        """Test top-up fails with invalid amount."""
        payload = {
            "amount": -100.00,
            "currency": "USD",
            "payment_method": "STRIPE",
        }

        response = await async_client.post(
            "/api/wallet/topup", json=payload, headers=auth_headers
        )

        assert response.status_code == 422

    async def test_top_up_wallet_minimum_amount(
        self, async_client: AsyncClient, auth_headers: dict, test_user_wallet: Wallet
    ):
        """Test top-up with amount below minimum."""
        payload = {
            "amount": 0.50,
            "currency": "USD",
            "payment_method": "STRIPE",
        }

        response = await async_client.post(
            "/api/wallet/topup", json=payload, headers=auth_headers
        )

        assert response.status_code == 422

    async def test_top_up_wallet_unauthorized(self, async_client: AsyncClient):
        """Test top-up fails without authentication."""
        payload = {
            "amount": 500.00,
            "currency": "USD",
            "payment_method": "STRIPE",
        }

        response = await async_client.post("/api/wallet/topup", json=payload)

        assert response.status_code == 401

    async def test_confirm_wallet_topup_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test confirming wallet top-up."""
        # Create a pending top-up
        topup = WalletTopup(
            wallet_id=test_user_wallet.id,
            user_id=test_user.id,
            amount=500.00,
            currency="USD",
            payment_status="PENDING",
            payment_method="STRIPE",
            payment_id="stripe_pi_12345",
        )
        db_session.add(topup)
        await db_session.commit()
        await db_session.refresh(topup)

        response = await async_client.post(
            f"/api/wallet/topup/{topup.id}/confirm",
            json={"payment_id": "stripe_pi_12345"},
            headers=auth_headers,
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["payment_status"] == "COMPLETED"
        assert data["data"]["wallet_balance"] == 5500.00

    async def test_confirm_wallet_topup_invalid_payment_id(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test confirming top-up with invalid payment ID."""
        topup = WalletTopup(
            wallet_id=test_user_wallet.id,
            user_id=test_user.id,
            amount=500.00,
            currency="USD",
            payment_status="PENDING",
            payment_method="STRIPE",
            payment_id="stripe_pi_12345",
        )
        db_session.add(topup)
        await db_session.commit()
        await db_session.refresh(topup)

        response = await async_client.post(
            f"/api/wallet/topup/{topup.id}/confirm",
            json={"payment_id": "stripe_pi_wrong"},
            headers=auth_headers,
        )

        assert response.status_code == 400

    async def test_confirm_wallet_topup_not_found(
        self, async_client: AsyncClient, auth_headers: dict
    ):
        """Test confirming nonexistent top-up."""
        response = await async_client.post(
            "/api/wallet/topup/00000000-0000-0000-0000-000000000000/confirm",
            json={"payment_id": "stripe_pi_12345"},
            headers=auth_headers,
        )

        assert response.status_code == 404

    async def test_get_topup_status_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test getting top-up status."""
        topup = WalletTopup(
            wallet_id=test_user_wallet.id,
            user_id=test_user.id,
            amount=500.00,
            currency="USD",
            payment_status="COMPLETED",
            payment_method="STRIPE",
            payment_id="stripe_pi_12345",
        )
        db_session.add(topup)
        await db_session.commit()
        await db_session.refresh(topup)

        response = await async_client.get(
            f"/api/wallet/topup/{topup.id}/status", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["payment_status"] == "COMPLETED"
        assert data["data"]["amount"] == 500.00

    async def test_get_topup_status_not_found(
        self, async_client: AsyncClient, auth_headers: dict
    ):
        """Test getting status of nonexistent top-up."""
        response = await async_client.get(
            "/api/wallet/topup/00000000-0000-0000-0000-000000000000/status",
            headers=auth_headers,
        )

        assert response.status_code == 404

    async def test_wallet_payment_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
        db_session: AsyncSession,
        seed_bookings,
    ):
        """Test payment from wallet."""
        from app.models.booking import Booking

        bookings = seed_bookings
        booking = bookings[1]  # PENDING booking

        response = await async_client.post(
            f"/api/bookings/{booking.id}/payment",
            json={
                "payment_method": "WALLET",
                "amount": booking.total_price,
            },
            headers=auth_headers,
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["status"] == "CONFIRMED"

        # Check wallet balance
        await db_session.refresh(test_user_wallet)
        assert test_user_wallet.balance == 5000.00 - booking.total_price

    async def test_wallet_payment_insufficient_balance(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
        db_session: AsyncSession,
        seed_bookings,
    ):
        """Test payment fails with insufficient wallet balance."""
        from app.models.booking import Booking

        # Set low wallet balance
        test_user_wallet.balance = 100.00
        db_session.add(test_user_wallet)
        await db_session.commit()

        bookings = seed_bookings
        booking = bookings[1]

        response = await async_client.post(
            f"/api/bookings/{booking.id}/payment",
            json={
                "payment_method": "WALLET",
                "amount": booking.total_price,
            },
            headers=auth_headers,
        )

        assert response.status_code == 400
        data = response.json()
        assert "insufficient" in data.get("message", "").lower()

    async def test_get_transaction_history_success(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test getting wallet transaction history."""
        # Create some transactions
        transaction1 = WalletTransaction(
            wallet_id=test_user_wallet.id,
            type="TOPUP",
            amount=1000.00,
            balance_before=4000.00,
            balance_after=5000.00,
            description="Wallet top-up",
            reference_id="topup_123",
        )
        transaction2 = WalletTransaction(
            wallet_id=test_user_wallet.id,
            type="PAYMENT",
            amount=500.00,
            balance_before=5000.00,
            balance_after=4500.00,
            description="Booking payment",
            reference_id="booking_456",
        )
        db_session.add(transaction1)
        db_session.add(transaction2)
        await db_session.commit()

        response = await async_client.get(
            "/api/wallet/transactions", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert len(data["data"]["items"]) >= 2
        assert data["data"]["pagination"]["total"] >= 2

    async def test_get_transaction_history_filter_by_type(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test filtering transaction history by type."""
        transaction1 = WalletTransaction(
            wallet_id=test_user_wallet.id,
            type="TOPUP",
            amount=1000.00,
            balance_before=4000.00,
            balance_after=5000.00,
            description="Top-up",
            reference_id="topup_123",
        )
        transaction2 = WalletTransaction(
            wallet_id=test_user_wallet.id,
            type="PAYMENT",
            amount=500.00,
            balance_before=5000.00,
            balance_after=4500.00,
            description="Payment",
            reference_id="booking_456",
        )
        db_session.add(transaction1)
        db_session.add(transaction2)
        await db_session.commit()

        response = await async_client.get(
            "/api/wallet/transactions?type=TOPUP", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert all(item["type"] == "TOPUP" for item in data["data"]["items"])

    async def test_get_transaction_history_pagination(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        db_session: AsyncSession,
        test_user_wallet: Wallet,
    ):
        """Test transaction history pagination."""
        # Create multiple transactions
        for i in range(5):
            transaction = WalletTransaction(
                wallet_id=test_user_wallet.id,
                type="TOPUP",
                amount=100.00 * (i + 1),
                balance_before=1000.00 * i,
                balance_after=1000.00 * (i + 1),
                description=f"Transaction {i+1}",
                reference_id=f"trans_{i}",
            )
            db_session.add(transaction)
        await db_session.commit()

        response = await async_client.get(
            "/api/wallet/transactions?page=1&limit=2", headers=auth_headers
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 2
        assert data["data"]["pagination"]["total"] >= 5

    async def test_get_transaction_history_unauthorized(
        self, async_client: AsyncClient
    ):
        """Test transaction history fails without authentication."""
        response = await async_client.get("/api/wallet/transactions")

        assert response.status_code == 401


@pytest.mark.wallet
@pytest.mark.integration
class TestWalletIntegration:
    """Integration tests for wallet operations."""

    async def test_full_wallet_flow(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
        db_session: AsyncSession,
    ):
        """Test complete wallet flow: top-up -> check balance -> pay -> history."""
        initial_balance = test_user_wallet.balance

        # Top-up wallet
        topup_response = await async_client.post(
            "/api/wallet/topup",
            json={
                "amount": 1000.00,
                "currency": "USD",
                "payment_method": "STRIPE",
            },
            headers=auth_headers,
        )
        assert topup_response.status_code == 201
        topup_id = topup_response.json()["data"]["id"]

        # Confirm top-up
        confirm_response = await async_client.post(
            f"/api/wallet/topup/{topup_id}/confirm",
            json={"payment_id": "stripe_pi_test"},
            headers=auth_headers,
        )
        assert confirm_response.status_code == 200
        new_balance = confirm_response.json()["data"]["wallet_balance"]
        assert new_balance == initial_balance + 1000.00

        # Check wallet balance
        balance_response = await async_client.get("/api/wallet", headers=auth_headers)
        assert balance_response.status_code == 200
        assert balance_response.json()["data"]["balance"] == new_balance

        # Check transaction history
        history_response = await async_client.get(
            "/api/wallet/transactions", headers=auth_headers
        )
        assert history_response.status_code == 200
        assert len(history_response.json()["data"]["items"]) > 0

    async def test_multiple_topups(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
        db_session: AsyncSession,
    ):
        """Test multiple wallet top-ups."""
        initial_balance = test_user_wallet.balance
        topup_amounts = [500.00, 750.00, 250.00]
        total_topup = sum(topup_amounts)

        for amount in topup_amounts:
            topup_response = await async_client.post(
                "/api/wallet/topup",
                json={
                    "amount": amount,
                    "currency": "USD",
                    "payment_method": "STRIPE",
                },
                headers=auth_headers,
            )
            assert topup_response.status_code == 201
            topup_id = topup_response.json()["data"]["id"]

            confirm_response = await async_client.post(
                f"/api/wallet/topup/{topup_id}/confirm",
                json={"payment_id": f"stripe_pi_{amount}"},
                headers=auth_headers,
            )
            assert confirm_response.status_code == 200

        # Verify final balance
        balance_response = await async_client.get("/api/wallet", headers=auth_headers)
        assert balance_response.status_code == 200
        final_balance = balance_response.json()["data"]["balance"]
        assert final_balance == initial_balance + total_topup

    async def test_transaction_atomicity(
        self,
        async_client: AsyncClient,
        test_user: User,
        auth_headers: dict,
        test_user_wallet: Wallet,
        db_session: AsyncSession,
    ):
        """Test transaction atomicity in wallet operations."""
        initial_balance = test_user_wallet.balance

        # Create top-up but don't confirm
        topup_response = await async_client.post(
            "/api/wallet/topup",
            json={
                "amount": 500.00,
                "currency": "USD",
                "payment_method": "STRIPE",
            },
            headers=auth_headers,
        )

        # Balance should not change
        balance_response = await async_client.get("/api/wallet", headers=auth_headers)
        assert balance_response.json()["data"]["balance"] == initial_balance
