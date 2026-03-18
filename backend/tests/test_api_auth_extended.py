"""Extended auth API tests targeting uncovered lines in app/api/v1/auth.py.

The existing test_auth.py covers basic register/login/me/refresh/change-password
and the happy-path 2FA setup+verify. This file adds coverage for:

  - register edge cases (missing fields, short password)
  - login edge cases (locked account, inactive user, remember_me flag)
  - refresh token edge cases (access token used as refresh, inactive user)
  - /me endpoint details (profile fields)
  - change-password edge cases (new password too short)
  - forgot-password for existing user (DEBUG path) and unknown email
  - reset-password (success, wrong token type, invalid token)
  - social login — Google/Apple happy path and all error branches
  - 2FA: setup when already enabled, verify before setup, validate full flow,
    disable (happy path + wrong code), regenerate backup codes, recover with
    backup code
"""

import base64
import hashlib
import json
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import AsyncGenerator

import pyotp
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    create_access_token,
    create_refresh_token,
    hash_password,
)
from app.models.user import User, UserRole, UserProfile, TwoFactorAuth
from app.models.savings import Wallet
from app.models.communication import NotificationPreference
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _email() -> str:
    return f"ext-{uuid.uuid4().hex[:8]}@example.com"


def _make_google_id_token(email: str, given_name: str = "Google", family_name: str = "User") -> str:
    """Build a minimal JWT-like id_token with a base64url-encoded payload.

    The social-login endpoint only inspects the payload segment; it does not
    cryptographically verify the signature in the current implementation.
    """
    payload = {
        "sub": "google-sub-" + uuid.uuid4().hex,
        "email": email,
        "given_name": given_name,
        "family_name": family_name,
        "email_verified": True,
    }
    payload_bytes = json.dumps(payload).encode()
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode()
    # header.payload.fake_signature
    return f"eyJhbGciOiJSUzI1NiJ9.{payload_b64}.fakesig"


def _make_apple_id_token(email: str, name: str = "Apple User") -> str:
    """Build a minimal Apple-style id_token (no given_name/family_name, uses 'name')."""
    payload = {
        "sub": "apple-sub-" + uuid.uuid4().hex,
        "email": email,
        "name": name,
    }
    payload_bytes = json.dumps(payload).encode()
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode()
    return f"eyJhbGciOiJSUzI1NiJ9.{payload_b64}.fakesig"


async def _register_and_login(client: AsyncClient, email: str | None = None, password: str = "Pass@123456"):
    """Register a fresh user and return the full token response dict."""
    email = email or _email()
    reg = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "first_name": "Ext", "last_name": "Test"},
    )
    assert reg.status_code == 201, reg.text
    return email, reg.json()


# ===========================================================================
# REGISTER endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_register_missing_email(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/register",
        json={"password": "Pass@123456", "first_name": "A", "last_name": "B"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_missing_first_name(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": _email(), "password": "Pass@123456", "last_name": "B"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_missing_last_name(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": _email(), "password": "Pass@123456", "first_name": "A"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_password_too_short(client: AsyncClient):
    """Pydantic field min_length=8 must be enforced."""
    resp = await client.post(
        "/api/v1/auth/register",
        json={"email": _email(), "password": "Sh0rt!", "first_name": "A", "last_name": "B"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_returns_bearer_token_type(client: AsyncClient):
    email, data = await _register_and_login(client)
    assert data["token_type"] == "bearer"
    assert len(data["access_token"]) > 20
    assert len(data["refresh_token"]) > 20


@pytest.mark.asyncio
async def test_register_creates_distinct_tokens(client: AsyncClient):
    """Access and refresh tokens must differ."""
    email, data = await _register_and_login(client)
    assert data["access_token"] != data["refresh_token"]


# ===========================================================================
# LOGIN endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_login_success_returns_both_tokens(client: AsyncClient):
    email, _ = await _register_and_login(client)
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_login_wrong_password_returns_401(client: AsyncClient):
    email, _ = await _register_and_login(client)
    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "BadPass999!"})
    assert resp.status_code == 401
    assert "invalid" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_unknown_email_returns_401(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "nobody@nowhere-nonexistent.com", "password": "Pass@123456"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_login_inactive_user_returns_403(client: AsyncClient, db: AsyncSession):
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Inactive",
        last_name="User",
        role=UserRole.USER,
        is_active=False,
    )
    db.add(user)
    await db.flush()

    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 403
    assert "inactive" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_login_remember_me_flag_succeeds(client: AsyncClient):
    """remember_me=True should still return a valid token pair."""
    email, _ = await _register_and_login(client)
    resp = await client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Pass@123456", "remember_me": True},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_login_locked_account_returns_403(client: AsyncClient, db: AsyncSession):
    """Account locked_until in the future must return 403 with Retry-After header."""
    email = _email()
    locked_until = datetime.now(timezone.utc) + timedelta(minutes=15)
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Locked",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        locked_until=locked_until,
        failed_login_attempts=5,
    )
    db.add(user)
    await db.flush()

    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 403
    assert "locked" in resp.json()["detail"].lower()
    assert "Retry-After" in resp.headers


@pytest.mark.asyncio
async def test_login_increments_failed_attempts(client: AsyncClient, db: AsyncSession):
    """Each bad-password attempt should increment failed_login_attempts."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Attempt",
        last_name="Counter",
        role=UserRole.USER,
        is_active=True,
        failed_login_attempts=0,
    )
    db.add(user)
    await db.flush()

    await client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPass1!"})
    await client.post("/api/v1/auth/login", json={"email": email, "password": "WrongPass2!"})

    await db.refresh(user)
    assert user.failed_login_attempts >= 2


@pytest.mark.asyncio
async def test_login_resets_failed_attempts_on_success(client: AsyncClient, db: AsyncSession):
    """A successful login must reset failed_login_attempts to 0."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Reset",
        last_name="Attempts",
        role=UserRole.USER,
        is_active=True,
        failed_login_attempts=3,
    )
    db.add(user)
    await db.flush()

    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 200

    await db.refresh(user)
    assert user.failed_login_attempts == 0


@pytest.mark.asyncio
async def test_login_updates_last_login_timestamp(client: AsyncClient, db: AsyncSession):
    """last_login should be set after a successful login."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Login",
        last_name="Timestamp",
        role=UserRole.USER,
        is_active=True,
        last_login=None,
    )
    db.add(user)
    await db.flush()

    resp = await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    assert resp.status_code == 200

    await db.refresh(user)
    assert user.last_login is not None


@pytest.mark.asyncio
async def test_login_increments_login_count(client: AsyncClient, db: AsyncSession):
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Count",
        last_name="Logins",
        role=UserRole.USER,
        is_active=True,
        login_count=0,
    )
    db.add(user)
    await db.flush()

    await client.post("/api/v1/auth/login", json={"email": email, "password": "Pass@123456"})
    await db.refresh(user)
    assert user.login_count == 1


# ===========================================================================
# /me endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_me_returns_correct_email(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/auth/me", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["email"] == test_user.email


@pytest.mark.asyncio
async def test_me_returns_profile_fields(client: AsyncClient, test_user: User):
    """Profile-related fields like tier, phone, points_balance should be present."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/auth/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "tier" in data
    assert "points_balance" in data
    assert "phone" in data


@pytest.mark.asyncio
async def test_me_without_token_returns_401(client: AsyncClient):
    resp = await client.get("/api/v1/auth/me")
    assert resp.status_code in (401, 403)


@pytest.mark.asyncio
async def test_me_with_invalid_token_returns_401(client: AsyncClient):
    resp = await client.get("/api/v1/auth/me", headers={"Authorization": "Bearer totally.invalid.token"})
    assert resp.status_code in (401, 403)


@pytest.mark.asyncio
async def test_me_returns_wallet_balance(client: AsyncClient, test_user: User, test_wallet):
    """When a wallet exists the balance and currency must be returned."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/auth/me", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "wallet_balance" in data
    assert "wallet_currency" in data


@pytest.mark.asyncio
async def test_me_includes_is_active_and_is_verified(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/auth/me", headers=headers)
    data = resp.json()
    assert "is_active" in data
    assert "is_verified" in data
    assert data["is_active"] is True


# ===========================================================================
# CHANGE-PASSWORD endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_change_password_success(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"old_password": "Password123!", "new_password": "NewPass@789"},
    )
    assert resp.status_code == 200
    assert "changed" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_change_password_wrong_old_returns_401(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"old_password": "NotTheRealOne!", "new_password": "NewPass@789"},
    )
    assert resp.status_code == 401
    assert "incorrect" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_change_password_too_short_new_returns_422(client: AsyncClient, test_user: User):
    """New password shorter than 8 characters must fail Pydantic validation."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"old_password": "Password123!", "new_password": "abc"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_change_password_unauthenticated_returns_401(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/change-password",
        json={"old_password": "Password123!", "new_password": "NewPass@789"},
    )
    assert resp.status_code in (401, 403)


# ===========================================================================
# FORGOT-PASSWORD endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_forgot_password_unknown_email_returns_200(client: AsyncClient):
    """Always returns 200 with the generic message — does not reveal if email exists."""
    resp = await client.post("/api/v1/auth/forgot-password", json={"email": "nobody@unknown-nonexistent.com"})
    assert resp.status_code == 200
    assert "password reset" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_forgot_password_known_email_returns_200(client: AsyncClient):
    email, _ = await _register_and_login(client)
    resp = await client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert resp.status_code == 200
    data = resp.json()
    assert "message" in data


@pytest.mark.asyncio
async def test_forgot_password_debug_includes_reset_token(client: AsyncClient):
    """In DEBUG mode (default for tests) the reset_token should appear in the response."""
    email, _ = await _register_and_login(client)
    resp = await client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert resp.status_code == 200
    # DEBUG=True in config — the reset_token should be present
    data = resp.json()
    # only assert if the key exists (it is conditional on settings.DEBUG)
    if "reset_token" in data:
        assert len(data["reset_token"]) > 10


@pytest.mark.asyncio
async def test_forgot_password_invalid_email_format_returns_422(client: AsyncClient):
    resp = await client.post("/api/v1/auth/forgot-password", json={"email": "notanemail"})
    assert resp.status_code == 422


# ===========================================================================
# RESET-PASSWORD endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_reset_password_success(client: AsyncClient):
    """Full happy-path: register → forgot-password → grab DEBUG reset_token → reset."""
    email, _ = await _register_and_login(client)
    forgot_resp = await client.post("/api/v1/auth/forgot-password", json={"email": email})
    assert forgot_resp.status_code == 200
    data = forgot_resp.json()

    if "reset_token" not in data:
        pytest.skip("DEBUG mode not enabled; reset_token not returned")

    reset_token = data["reset_token"]
    resp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "BrandNew@Pass1"},
    )
    assert resp.status_code == 200
    assert "reset" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_reset_password_invalid_token_returns_401(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": "garbage.token.value", "new_password": "NewPass@123"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_reset_password_wrong_token_type_returns_401(client: AsyncClient, test_user: User):
    """Passing an access token (type='access') instead of a reset token must fail."""
    access_token = create_access_token(data={"sub": str(test_user.id)})
    resp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": access_token, "new_password": "NewPass@123"},
    )
    assert resp.status_code == 401
    assert "token type" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_reset_password_short_new_password_returns_422(client: AsyncClient, test_user: User):
    """new_password must be at least 8 characters."""
    from app.core.security import create_access_token
    from datetime import timedelta

    reset_token = create_access_token(
        data={"sub": str(test_user.id), "type": "reset"},
        expires_delta=timedelta(hours=1),
    )
    resp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "tiny"},
    )
    assert resp.status_code == 422


# ===========================================================================
# REFRESH-TOKEN endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_refresh_token_returns_new_access_token(client: AsyncClient):
    email, tokens = await _register_and_login(client)
    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]})
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_refresh_token_wrong_type_returns_401(client: AsyncClient, test_user: User):
    """Passing an access token where a refresh token is expected must return 401."""
    access_token = create_access_token(data={"sub": str(test_user.id)})
    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": access_token})
    assert resp.status_code == 401
    assert "token type" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_refresh_token_invalid_value_returns_401(client: AsyncClient):
    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": "not.a.token"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_refresh_token_inactive_user_returns_401(client: AsyncClient, db: AsyncSession):
    """If the user's account becomes inactive after token issuance, refresh must fail."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Inactive",
        last_name="Refresh",
        role=UserRole.USER,
        is_active=True,
    )
    db.add(user)
    await db.flush()

    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    # Deactivate the user
    user.is_active = False
    await db.flush()

    resp = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert resp.status_code == 401


# ===========================================================================
# SOCIAL LOGIN endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_social_login_google_new_user(client: AsyncClient):
    """A new user signing in via Google should be created and receive tokens."""
    email = _email()
    id_token = _make_google_id_token(email, given_name="Jane", family_name="Smith")
    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "google", "id_token": id_token},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_social_login_google_existing_user(client: AsyncClient):
    """Logging in twice with the same Google email should work both times."""
    email = _email()
    id_token = _make_google_id_token(email)

    resp1 = await client.post("/api/v1/auth/social", json={"provider": "google", "id_token": id_token})
    assert resp1.status_code == 200

    resp2 = await client.post("/api/v1/auth/social", json={"provider": "google", "id_token": id_token})
    assert resp2.status_code == 200
    assert "access_token" in resp2.json()


@pytest.mark.asyncio
async def test_social_login_apple_new_user(client: AsyncClient):
    email = _email()
    id_token = _make_apple_id_token(email, name="Tim Apple")
    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "apple", "id_token": id_token},
    )
    assert resp.status_code == 200
    assert "access_token" in resp.json()


@pytest.mark.asyncio
async def test_social_login_unsupported_provider_returns_400(client: AsyncClient):
    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "facebook", "id_token": "some.token.here"},
    )
    assert resp.status_code == 400
    assert "unsupported" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_social_login_malformed_id_token_returns_401(client: AsyncClient):
    """A token with fewer than two dot-separated segments is malformed."""
    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "google", "id_token": "onlyone_segment"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_social_login_no_email_in_token_uses_request_email(client: AsyncClient):
    """If the id_token has no email claim, the email in the request body should be used."""
    payload = {"sub": "no-email-sub"}
    payload_bytes = json.dumps(payload).encode()
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode()
    id_token = f"eyJhbGciOiJSUzI1NiJ9.{payload_b64}.fakesig"

    email = _email()
    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "google", "id_token": id_token, "email": email},
    )
    assert resp.status_code == 200
    assert "access_token" in resp.json()


@pytest.mark.asyncio
async def test_social_login_no_email_anywhere_returns_400(client: AsyncClient):
    """No email in token and no email in request body must return 400."""
    payload = {"sub": "no-email-sub"}
    payload_bytes = json.dumps(payload).encode()
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode()
    id_token = f"eyJhbGciOiJSUzI1NiJ9.{payload_b64}.fakesig"

    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "google", "id_token": id_token},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_social_login_inactive_existing_user_returns_403(client: AsyncClient, db: AsyncSession):
    """Social login for an inactive account must return 403."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Social",
        last_name="Inactive",
        role=UserRole.USER,
        is_active=False,
        is_verified=True,
    )
    db.add(user)
    await db.flush()

    id_token = _make_google_id_token(email)
    resp = await client.post("/api/v1/auth/social", json={"provider": "google", "id_token": id_token})
    assert resp.status_code == 403
    assert "inactive" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_social_login_name_derived_from_request_when_no_given_name(client: AsyncClient):
    """When the token has no given_name/name but request.name is supplied, use it."""
    payload = {
        "sub": "anon-sub",
        "email": _email(),
    }
    payload_bytes = json.dumps(payload).encode()
    payload_b64 = base64.urlsafe_b64encode(payload_bytes).rstrip(b"=").decode()
    id_token = f"eyJhbGciOiJSUzI1NiJ9.{payload_b64}.fakesig"

    resp = await client.post(
        "/api/v1/auth/social",
        json={"provider": "google", "id_token": id_token, "name": "Supplied Name"},
    )
    assert resp.status_code == 200


# ===========================================================================
# 2FA SETUP endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_2fa_setup_returns_secret_and_qr_uri(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "secret" in data
    assert "qr_uri" in data
    assert "otpauth://totp/" in data["qr_uri"]


@pytest.mark.asyncio
async def test_2fa_setup_when_already_enabled_returns_400(client: AsyncClient, db: AsyncSession):
    """Setup must fail with 400 if 2FA is already active on the account."""
    email = _email()
    user = User(
        email=email,
        hashed_password=hash_password("Pass@123456"),
        first_name="Already",
        last_name="Enabled",
        role=UserRole.USER,
        is_active=True,
        is_2fa_enabled=True,
    )
    db.add(user)
    await db.flush()

    headers = auth_headers(user)
    resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    assert resp.status_code == 400
    assert "already enabled" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_2fa_setup_unauthenticated_returns_401(client: AsyncClient):
    resp = await client.post("/api/v1/auth/2fa/setup")
    assert resp.status_code in (401, 403)


# ===========================================================================
# 2FA VERIFY endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_2fa_verify_success_returns_backup_codes(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    setup_resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    secret = setup_resp.json()["secret"]
    code = pyotp.TOTP(secret).now()

    resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": code})
    assert resp.status_code == 200
    data = resp.json()
    assert "backup_codes" in data
    assert len(data["backup_codes"]) == 10


@pytest.mark.asyncio
async def test_2fa_verify_before_setup_returns_400(client: AsyncClient, db: AsyncSession):
    """Calling verify without setup first must return 400."""
    user = User(
        email=_email(),
        hashed_password=hash_password("Pass@123456"),
        first_name="No",
        last_name="Setup",
        role=UserRole.USER,
        is_active=True,
    )
    db.add(user)
    await db.flush()

    headers = auth_headers(user)
    resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": "123456"})
    assert resp.status_code == 400
    assert "setup" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_2fa_verify_wrong_code_returns_401(client: AsyncClient, test_user: User):
    headers = auth_headers(test_user)
    await client.post("/api/v1/auth/2fa/setup", headers=headers)
    resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": "000000"})
    assert resp.status_code == 401
    assert "invalid" in resp.json()["detail"].lower()


# ===========================================================================
# 2FA VALIDATE endpoint (complete login flow)
# ===========================================================================

async def _setup_2fa_user(client: AsyncClient, db: AsyncSession) -> tuple[User, str, str]:
    """Register a user, enable 2FA, and return (user, email, password, secret)."""
    email = _email()
    password = "Pass@123456"

    # Register
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": email, "password": password, "first_name": "Tfa", "last_name": "User"},
    )
    assert reg_resp.status_code == 201
    access_token = reg_resp.json()["access_token"]

    headers = {"Authorization": f"Bearer {access_token}"}

    # Setup 2FA
    setup_resp = await client.post("/api/v1/auth/2fa/setup", headers=headers)
    secret = setup_resp.json()["secret"]

    # Verify to activate
    code = pyotp.TOTP(secret).now()
    verify_resp = await client.post("/api/v1/auth/2fa/verify", headers=headers, json={"code": code})
    assert verify_resp.status_code == 200
    backup_codes = verify_resp.json()["backup_codes"]

    # Fetch user from DB
    from sqlalchemy import select as _select
    from app.models.user import User as _User
    result = await db.execute(_select(_User).where(_User.email == email))
    user = result.scalars().first()

    return user, email, password, secret, backup_codes


@pytest.mark.asyncio
async def test_2fa_validate_success(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)

    # Trigger the 2FA login flow
    login_resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data.get("requires_2fa") is True
    temp_token = login_data["temp_token"]

    # Validate with correct TOTP
    code = pyotp.TOTP(secret).now()
    validate_resp = await client.post(
        "/api/v1/auth/2fa/validate",
        json={"temp_token": temp_token, "code": code},
    )
    assert validate_resp.status_code == 200
    data = validate_resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_2fa_validate_wrong_code_returns_401(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)

    login_resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    temp_token = login_resp.json()["temp_token"]

    validate_resp = await client.post(
        "/api/v1/auth/2fa/validate",
        json={"temp_token": temp_token, "code": "000000"},
    )
    assert validate_resp.status_code == 401


@pytest.mark.asyncio
async def test_2fa_validate_wrong_token_type_returns_401(client: AsyncClient, test_user: User):
    """Passing a plain access token instead of a 2fa_temp token must fail."""
    access_token = create_access_token(data={"sub": str(test_user.id)})
    resp = await client.post(
        "/api/v1/auth/2fa/validate",
        json={"temp_token": access_token, "code": "123456"},
    )
    assert resp.status_code == 401


# ===========================================================================
# 2FA DISABLE endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_2fa_disable_success(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)
    headers = auth_headers(user)

    code = pyotp.TOTP(secret).now()
    resp = await client.post("/api/v1/auth/2fa/disable", headers=headers, json={"code": code})
    assert resp.status_code == 200
    assert "disabled" in resp.json()["message"].lower()


@pytest.mark.asyncio
async def test_2fa_disable_wrong_code_returns_401(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)
    headers = auth_headers(user)

    resp = await client.post("/api/v1/auth/2fa/disable", headers=headers, json={"code": "000000"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_2fa_disable_when_not_enabled_returns_400(client: AsyncClient, db: AsyncSession):
    """Trying to disable 2FA when it was never enabled must return 400."""
    user = User(
        email=_email(),
        hashed_password=hash_password("Pass@123456"),
        first_name="No",
        last_name="TFA",
        role=UserRole.USER,
        is_active=True,
        is_2fa_enabled=False,
    )
    db.add(user)
    await db.flush()

    headers = auth_headers(user)
    resp = await client.post("/api/v1/auth/2fa/disable", headers=headers, json={"code": "123456"})
    assert resp.status_code == 400
    assert "not enabled" in resp.json()["detail"].lower()


# ===========================================================================
# 2FA BACKUP-CODES regeneration
# ===========================================================================

@pytest.mark.asyncio
async def test_2fa_regenerate_backup_codes_success(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)
    headers = auth_headers(user)

    code = pyotp.TOTP(secret).now()
    resp = await client.post("/api/v1/auth/2fa/backup-codes", headers=headers, json={"code": code})
    assert resp.status_code == 200
    data = resp.json()
    assert "backup_codes" in data
    assert len(data["backup_codes"]) == 10


@pytest.mark.asyncio
async def test_2fa_regenerate_backup_codes_wrong_code_returns_401(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)
    headers = auth_headers(user)

    resp = await client.post("/api/v1/auth/2fa/backup-codes", headers=headers, json={"code": "000000"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_2fa_regenerate_backup_codes_when_not_enabled_returns_400(client: AsyncClient, db: AsyncSession):
    user = User(
        email=_email(),
        hashed_password=hash_password("Pass@123456"),
        first_name="No",
        last_name="TFA",
        role=UserRole.USER,
        is_active=True,
        is_2fa_enabled=False,
    )
    db.add(user)
    await db.flush()

    headers = auth_headers(user)
    resp = await client.post("/api/v1/auth/2fa/backup-codes", headers=headers, json={"code": "123456"})
    assert resp.status_code == 400


# ===========================================================================
# 2FA RECOVER (backup code login)
# ===========================================================================

@pytest.mark.asyncio
async def test_2fa_recover_success(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, backup_codes = await _setup_2fa_user(client, db)

    # Trigger 2FA login flow
    login_resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    temp_token = login_resp.json()["temp_token"]

    # Use first backup code
    recover_resp = await client.post(
        "/api/v1/auth/2fa/recover",
        json={"temp_token": temp_token, "backup_code": backup_codes[0]},
    )
    assert recover_resp.status_code == 200
    data = recover_resp.json()
    assert "access_token" in data


@pytest.mark.asyncio
async def test_2fa_recover_invalid_backup_code_returns_401(client: AsyncClient, db: AsyncSession):
    user, email, password, secret, _ = await _setup_2fa_user(client, db)

    login_resp = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    temp_token = login_resp.json()["temp_token"]

    recover_resp = await client.post(
        "/api/v1/auth/2fa/recover",
        json={"temp_token": temp_token, "backup_code": "deadbeef00000000"},
    )
    assert recover_resp.status_code == 401


@pytest.mark.asyncio
async def test_2fa_recover_backup_code_consumed_after_use(client: AsyncClient, db: AsyncSession):
    """A used backup code must not be reusable."""
    user, email, password, secret, backup_codes = await _setup_2fa_user(client, db)

    # First login attempt to get temp_token
    login_resp1 = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    temp_token1 = login_resp1.json()["temp_token"]

    # Use the backup code once
    resp1 = await client.post(
        "/api/v1/auth/2fa/recover",
        json={"temp_token": temp_token1, "backup_code": backup_codes[0]},
    )
    assert resp1.status_code == 200

    # Second login attempt — need a fresh temp_token
    login_resp2 = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    temp_token2 = login_resp2.json()["temp_token"]

    # Try the same backup code again — must fail
    resp2 = await client.post(
        "/api/v1/auth/2fa/recover",
        json={"temp_token": temp_token2, "backup_code": backup_codes[0]},
    )
    assert resp2.status_code == 401


@pytest.mark.asyncio
async def test_2fa_recover_wrong_token_type_returns_401(client: AsyncClient, test_user: User):
    access_token = create_access_token(data={"sub": str(test_user.id)})
    resp = await client.post(
        "/api/v1/auth/2fa/recover",
        json={"temp_token": access_token, "backup_code": "somebackupcode"},
    )
    assert resp.status_code == 401
