"""Tests for authentication endpoints."""
import uuid
import pytest
import pyotp
from httpx import AsyncClient
from app.models.user import User
from tests.conftest import auth_headers


def _email():
    return f"test-{uuid.uuid4().hex[:8]}@example.com"


@pytest.mark.asyncio
async def test_register_success(client: AsyncClient):
    payload = {"email": _email(), "password": "Str0ng!Pass", "first_name": "New", "last_name": "User"}
    resp = await client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 201
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"


@pytest.mark.asyncio
async def test_register_duplicate_email(client: AsyncClient):
    email = _email()
    payload = {"email": email, "password": "Pass@123456", "first_name": "A", "last_name": "B"}
    resp1 = await client.post("/api/v1/auth/register", json=payload)
    assert resp1.status_code == 201
    resp2 = await client.post("/api/v1/auth/register", json=payload)
    assert resp2.status_code == 409


@pytest.mark.asyncio
async def test_register_invalid_email(client: AsyncClient):
    payload = {"email": "notanemail", "password": "Pass@123456", "first_name": "A", "last_name": "B"}
    resp = await client.post("/api/v1/auth/register", json=payload)
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_login_success(client: AsyncClient):
    email = _email()
    # Register first
    await client.post("/api/v1/auth/register", json={"email": email, "password": "Pass@123456", "first_name": "A", "last_name": "B"})
    # Login
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data


@pytest.mark.asyncio
async def test_login_wrong_password(client: AsyncClient):
    email = _email()
    await client.post("/api/v1/auth/register", json={"email": email, "password": "Pass@123456", "first_name": "A", "last_name": "B"})
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPass"})
    assert resp.status_code == 401
    assert "invalid" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_nonexistent_email(client: AsyncClient):
    resp = await client.post("/api/v1/auth/login", json={"email": _email(), "password": "Pass@123456"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_me_authenticated(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/auth/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == test_user.email
    assert data["first_name"] == "Test"
    assert "wallet_balance" in data


@pytest.mark.asyncio
async def test_me_unauthenticated(client: AsyncClient):
    resp = await client.get("/api/v1/auth/me")
    assert resp.status_code in (401, 403)


@pytest.mark.asyncio
async def test_refresh_token(client: AsyncClient):
    email = _email()
    reg = await client.post("/api/v1/auth/register", json={"email": email, "password": "Pass@123456", "first_name": "A", "last_name": "B"})
    refresh = reg.json()["refresh_token"]
    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert resp.status_code == 200
    assert "access_token" in resp.json()


@pytest.mark.asyncio
async def test_refresh_invalid_token(client: AsyncClient):
    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": "invalid.token.here"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_change_password(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/auth/change-password", headers=headers, json={"old_password": "Password123!", "new_password": "NewPass@789"})
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_change_password_wrong_old(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/auth/change-password", headers=headers, json={"old_password": "WrongOld", "new_password": "NewPass@789"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_forgot_password(client: AsyncClient):
    resp = await client.post("/api/v1/auth/forgot-password", json={"email": _email()})
    assert resp.status_code == 200
    assert "password reset" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_2fa_setup(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "secret" in data
    assert "qr_uri" in data
    assert "otpauth://" in data["qr_uri"]


@pytest.mark.asyncio
async def test_2fa_verify(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    setup_resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    secret = setup_resp.json()["secret"]
    totp = pyotp.TOTP(secret)
    code = totp.now()
    resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": code})
    assert resp.status_code == 200
    data = resp.json()
    assert "backup_codes" in data
    assert len(data["backup_codes"]) == 10


@pytest.mark.asyncio
async def test_2fa_verify_bad_code(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    await client.post("/api/v1/auth/2fa/setup", headers=headers)
    resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": "000000"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_destinations_list(client: AsyncClient):
    resp = await client.get("/api/v1/destinations")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data or isinstance(data, list)
    assert data.get("total", 0) >= 0
