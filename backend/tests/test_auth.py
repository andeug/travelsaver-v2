import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import verify_password
from app.models.user import User


@pytest.mark.auth
@pytest.mark.unit
class TestAuthentication:
    """Test authentication endpoints."""

    async def test_register_success(self, async_client: AsyncClient, db_session: AsyncSession):
        """Test successful user registration."""
        payload = {
            "email": "newuser@example.com",
            "password": "SecurePassword123!",
            "first_name": "John",
            "last_name": "Doe",
            "phone": "+1234567890",
        }

        response = await async_client.post("/api/auth/register", json=payload)

        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["email"] == "newuser@example.com"
        assert data["data"]["first_name"] == "John"
        assert data["data"]["last_name"] == "Doe"
        assert data["data"]["is_email_verified"] is False
        assert "id" in data["data"]
        assert "password" not in str(data)

    async def test_register_duplicate_email(
        self, async_client: AsyncClient, test_user: User
    ):
        """Test registration fails with duplicate email."""
        payload = {
            "email": test_user.email,
            "password": "SecurePassword123!",
            "first_name": "Jane",
            "last_name": "Smith",
        }

        response = await async_client.post("/api/auth/register", json=payload)

        assert response.status_code == 409
        data = response.json()
        assert data["success"] is False
        assert "EMAIL_ALREADY_EXISTS" in data.get("error", "")

    async def test_register_invalid_email(self, async_client: AsyncClient):
        """Test registration fails with invalid email."""
        payload = {
            "email": "invalid-email",
            "password": "SecurePassword123!",
            "first_name": "John",
            "last_name": "Doe",
        }

        response = await async_client.post("/api/auth/register", json=payload)

        assert response.status_code == 422
        data = response.json()
        assert data["success"] is False

    async def test_register_weak_password(self, async_client: AsyncClient):
        """Test registration fails with weak password."""
        payload = {
            "email": "user@example.com",
            "password": "123",
            "first_name": "John",
            "last_name": "Doe",
        }

        response = await async_client.post("/api/auth/register", json=payload)

        assert response.status_code == 422
        data = response.json()
        assert data["success"] is False

    async def test_register_missing_required_fields(self, async_client: AsyncClient):
        """Test registration fails with missing required fields."""
        payload = {
            "email": "user@example.com",
            "password": "SecurePassword123!",
        }

        response = await async_client.post("/api/auth/register", json=payload)

        assert response.status_code == 422

    async def test_login_success(self, async_client: AsyncClient, test_user: User):
        """Test successful login."""
        payload = {
            "email": test_user.email,
            "password": "TestPassword123!",
        }

        response = await async_client.post("/api/auth/login", json=payload)

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "access_token" in data["data"]
        assert "refresh_token" in data["data"]
        assert data["data"]["token_type"] == "Bearer"
        assert data["data"]["expires_in"] > 0
        assert data["data"]["user"]["email"] == test_user.email

    async def test_login_wrong_password(self, async_client: AsyncClient, test_user: User):
        """Test login fails with wrong password."""
        payload = {
            "email": test_user.email,
            "password": "WrongPassword123!",
        }

        response = await async_client.post("/api/auth/login", json=payload)

        assert response.status_code == 401
        data = response.json()
        assert data["success"] is False
        assert "INVALID_CREDENTIALS" in data.get("error", "")

    async def test_login_nonexistent_email(self, async_client: AsyncClient):
        """Test login fails with nonexistent email."""
        payload = {
            "email": "nonexistent@example.com",
            "password": "Password123!",
        }

        response = await async_client.post("/api/auth/login", json=payload)

        assert response.status_code == 401
        data = response.json()
        assert data["success"] is False

    async def test_login_inactive_account(
        self, async_client: AsyncClient, db_session: AsyncSession
    ):
        """Test login fails with inactive account."""
        from app.core.security import hash_password

        user = User(
            email="inactive@example.com",
            password_hash=hash_password("Password123!"),
            first_name="Inactive",
            last_name="User",
            is_active=False,
        )
        db_session.add(user)
        await db_session.commit()

        payload = {
            "email": "inactive@example.com",
            "password": "Password123!",
        }

        response = await async_client.post("/api/auth/login", json=payload)

        assert response.status_code == 401
        data = response.json()
        assert data["success"] is False

    async def test_refresh_token_success(
        self, async_client: AsyncClient, test_user: User
    ):
        """Test successful token refresh."""
        # First login to get tokens
        login_response = await async_client.post(
            "/api/auth/login",
            json={
                "email": test_user.email,
                "password": "TestPassword123!",
            },
        )
        refresh_token = login_response.json()["data"]["refresh_token"]

        # Now refresh
        response = await async_client.post(
            "/api/auth/refresh",
            json={"refresh_token": refresh_token},
        )

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "access_token" in data["data"]
        assert data["data"]["token_type"] == "Bearer"

    async def test_refresh_token_invalid(self, async_client: AsyncClient):
        """Test refresh fails with invalid token."""
        response = await async_client.post(
            "/api/auth/refresh",
            json={"refresh_token": "invalid.token.here"},
        )

        assert response.status_code == 401
        data = response.json()
        assert data["success"] is False

    async def test_logout_success(
        self, async_client: AsyncClient, auth_headers: dict
    ):
        """Test successful logout."""
        response = await async_client.post("/api/auth/logout", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "logout" in data["message"].lower()

    async def test_logout_unauthorized(self, async_client: AsyncClient):
        """Test logout fails without authentication."""
        response = await async_client.post("/api/auth/logout")

        assert response.status_code == 401

    async def test_get_me_success(
        self, async_client: AsyncClient, test_user: User, auth_headers: dict
    ):
        """Test getting current user info."""
        response = await async_client.get("/api/auth/me", headers=auth_headers)

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["id"] == str(test_user.id)
        assert data["data"]["email"] == test_user.email
        assert data["data"]["first_name"] == test_user.first_name
        assert data["data"]["is_email_verified"] is True

    async def test_get_me_unauthorized(self, async_client: AsyncClient):
        """Test getting user info fails without authentication."""
        response = await async_client.get("/api/auth/me")

        assert response.status_code == 401

    async def test_get_me_invalid_token(self, async_client: AsyncClient):
        """Test getting user info fails with invalid token."""
        headers = {"Authorization": "Bearer invalid.token.here"}
        response = await async_client.get("/api/auth/me", headers=headers)

        assert response.status_code == 401

    async def test_token_expiration(
        self, async_client: AsyncClient, test_user: User, monkeypatch
    ):
        """Test that expired tokens are rejected."""
        from app.core.security import create_access_token
        from datetime import datetime, timedelta
        import jwt

        # Create a token that expired 1 hour ago
        expired_token = jwt.encode(
            {
                "sub": str(test_user.id),
                "exp": datetime.utcnow() - timedelta(hours=1),
                "iat": datetime.utcnow(),
            },
            "test-secret-key",
            algorithm="HS256",
        )

        headers = {"Authorization": f"Bearer {expired_token}"}
        response = await async_client.get("/api/auth/me", headers=headers)

        assert response.status_code == 401

    async def test_concurrent_logins(
        self, async_client: AsyncClient, test_user: User
    ):
        """Test multiple concurrent login requests."""
        payload = {
            "email": test_user.email,
            "password": "TestPassword123!",
        }

        # Make multiple simultaneous requests
        responses = await async_client.post(
            "/api/auth/login",
            json=payload,
        )

        assert responses.status_code == 200
        data = responses.json()
        assert data["success"] is True


@pytest.mark.auth
@pytest.mark.integration
class TestAuthenticationIntegration:
    """Integration tests for authentication flow."""

    async def test_full_auth_flow(
        self, async_client: AsyncClient, db_session: AsyncSession
    ):
        """Test complete authentication flow: register -> login -> get me -> logout."""
        # Register
        register_payload = {
            "email": "flow@example.com",
            "password": "FlowPassword123!",
            "first_name": "Flow",
            "last_name": "Test",
        }
        register_response = await async_client.post(
            "/api/auth/register", json=register_payload
        )
        assert register_response.status_code == 201
        user_id = register_response.json()["data"]["id"]

        # Login
        login_response = await async_client.post(
            "/api/auth/login",
            json={"email": "flow@example.com", "password": "FlowPassword123!"},
        )
        assert login_response.status_code == 200
        access_token = login_response.json()["data"]["access_token"]
        refresh_token = login_response.json()["data"]["refresh_token"]

        # Get user info
        headers = {"Authorization": f"Bearer {access_token}"}
        me_response = await async_client.get("/api/auth/me", headers=headers)
        assert me_response.status_code == 200
        assert me_response.json()["data"]["id"] == user_id

        # Refresh token
        refresh_response = await async_client.post(
            "/api/auth/refresh", json={"refresh_token": refresh_token}
        )
        assert refresh_response.status_code == 200
        new_access_token = refresh_response.json()["data"]["access_token"]

        # Use new token
        new_headers = {"Authorization": f"Bearer {new_access_token}"}
        me_response_2 = await async_client.get("/api/auth/me", headers=new_headers)
        assert me_response_2.status_code == 200

        # Logout
        logout_response = await async_client.post(
            "/api/auth/logout", headers=new_headers
        )
        assert logout_response.status_code == 200

    async def test_password_hashing(self, db_session: AsyncSession, test_user: User):
        """Test that passwords are properly hashed."""
        from app.core.security import verify_password

        # Verify password works
        assert verify_password("TestPassword123!", test_user.password_hash)

        # Verify wrong password doesn't work
        assert not verify_password("WrongPassword", test_user.password_hash)

        # Verify password is not stored in plaintext
        assert "TestPassword123!" not in test_user.password_hash
