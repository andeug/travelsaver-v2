"""Enterprise authentication endpoints: register, login, refresh token, password management, 2FA, social auth."""
import hashlib
import json
import logging
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from uuid import UUID

import pyotp
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_social_id_token,
    generate_social_auth_password,
)
from app.models.user import User, UserRole, UserProfile, ActivityLog, TwoFactorAuth
from app.models.savings import Wallet
from app.api.deps import get_current_user
from app.api.rate_limit import rate_limit, auth_limiter, sensitive_limiter
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["authentication"])


def _make_activity(
    user_id: uuid.UUID,
    action: str,
    request: Request | None = None,
    resource_type: str = "user",
    resource_id: str | None = None,
    details: str | None = None,
) -> ActivityLog:
    """Create an ActivityLog with IP and User-Agent from the request."""
    ip_address = None
    user_agent = None
    if request:
        # Prefer X-Forwarded-For for clients behind a reverse proxy
        ip_address = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or request.client.host if request.client else None
        user_agent = request.headers.get("user-agent", "")[:500]
    return ActivityLog(
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id or str(user_id),
        details=details,
        ip_address=ip_address,
        user_agent=user_agent,
    )


# Request/Response Schemas
class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    first_name: str
    last_name: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False
    client_type: Optional[str] = None  # "admin", "website", "mobile" — used to enforce role restrictions


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: UUID
    email: str
    first_name: str
    last_name: str
    role: str
    is_active: bool
    is_verified: bool
    is_2fa_enabled: bool = False
    created_at: datetime
    wallet_balance: Optional[float] = None
    wallet_currency: str = "KES"
    tier: Optional[str] = None
    points_balance: int = 0
    phone: Optional[str] = None

    class Config:
        from_attributes = True


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str = Field(min_length=8)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordExecute(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class SocialLoginRequest(BaseModel):
    provider: str  # "google" or "apple"
    id_token: str  # The OAuth ID token from the provider
    name: Optional[str] = None
    email: Optional[str] = None


# Endpoints
@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(request: RegisterRequest, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Register a new user account.

    Create a new user with the provided email, password, first name, and last name.
    A wallet and profile are automatically created for the user. Returns JWT access
    and refresh tokens on success. Returns 409 if the email is already registered.
    No authentication required.
    """
    # Check if email already exists
    stmt = select(User).where(User.email == request.email)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    # Validate and hash password
    try:
        hashed_pw = hash_password(request.password)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Create new user
    user = User(
        email=request.email,
        hashed_password=hashed_pw,
        first_name=request.first_name,
        last_name=request.last_name,
        role=UserRole.USER,
        is_active=True,
    )
    db.add(user)
    await db.flush()

    # Create user profile
    profile = UserProfile(user_id=user.id)
    db.add(profile)

    # Create wallet
    wallet = Wallet(user_id=user.id, balance=0.0, currency="KES")
    db.add(wallet)
    await db.commit()

    # Generate email verification token
    from app.core.config import settings as app_settings
    verify_token = create_access_token(
        data={"sub": str(user.id), "type": "email_verify"},
        expires_delta=timedelta(hours=24),
    )
    verify_url = f"{app_settings.FRONTEND_URL}/verify-email?token={verify_token}"
    logger.info("Email verification link for new user %s: %s", user.email, verify_url)

    # Generate tokens
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    response = {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }

    # NOTE: Never expose tokens in API responses, even in debug mode.
    # Use server logs for development testing.
    logger.debug("Verification token generated for user %s (check logs, not response)", user.email)

    return response


@router.post("/login")
async def login(request: LoginRequest, http_request: Request, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Authenticate user and return JWT tokens.

    Validates the user's email and password. If two-factor authentication is enabled
    on the account, returns a short-lived temp_token and requires_2fa=true instead of
    full tokens -- the client must then call /2fa/validate to complete login. Accounts
    are locked for 30 minutes after 5 consecutive failed attempts. The optional
    remember_me flag extends token lifetimes (24h access / 14d refresh).
    No authentication required.
    """
    stmt = select(User).where(User.email == request.email).options(selectinload(User.two_factor))
    result = await db.execute(stmt)
    user = result.scalars().first()

    # Check account lock BEFORE expensive bcrypt verification to avoid
    # unnecessary CPU work and timing side-channels.
    if user and user.locked_until and user.locked_until > datetime.now(timezone.utc):
        remaining = int((user.locked_until - datetime.now(timezone.utc)).total_seconds())
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Account is locked. Try again in {remaining} seconds.",
            headers={"Retry-After": str(remaining)},
        )

    if not user or not verify_password(request.password, user.hashed_password):
        if user:
            user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
            if user.failed_login_attempts >= 5:
                user.locked_until = datetime.now(timezone.utc) + timedelta(minutes=30)
                logger.warning("Account locked after %d failed attempts: %s", user.failed_login_attempts, user.email)
            # Log failed attempt in activity trail
            activity = _make_activity(user.id, "login_failed", http_request, details=f"attempt:{user.failed_login_attempts}")
            db.add(activity)
            await db.commit()
        else:
            logger.info("Login attempt for non-existent email: %s", request.email)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is inactive")

    # Enforce client-type role restrictions
    STAFF_ROLES = {"support_agent", "content_manager", "data_analyst", "guide_manager", "finance_manager", "admin", "super_admin"}
    user_role = user.role.value if hasattr(user.role, "value") else str(user.role)
    is_staff = user_role in STAFF_ROLES

    if request.client_type in ("website", "mobile") and is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Staff accounts must use the admin portal to sign in.",
        )
    if request.client_type == "admin" and not is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Staff account required.",
        )

    # Check 2FA
    if user.is_2fa_enabled and user.two_factor and user.two_factor.is_enabled:
        temp_token = create_access_token(
            data={"sub": str(user.id), "type": "2fa_temp"},
            expires_delta=timedelta(minutes=5),
        )
        return {
            "requires_2fa": True,
            "temp_token": temp_token,
            "method": "totp",
        }

    # No 2FA — normal login
    user.last_login = datetime.now(timezone.utc)
    user.login_count = (user.login_count or 0) + 1
    user.failed_login_attempts = 0
    user.locked_until = None

    activity = _make_activity(user.id, "login", http_request)
    db.add(activity)
    await db.commit()

    # "Remember me" gives longer token lifetimes (14 days refresh, 24h access)
    if request.remember_me:
        access_token = create_access_token(
            data={"sub": str(user.id)},
            expires_delta=timedelta(hours=24),
        )
        refresh_token = create_refresh_token(
            data={"sub": str(user.id)},
            expires_delta=timedelta(days=14),
        )
    else:
        access_token = create_access_token(data={"sub": str(user.id)})
        refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=TokenResponse)
async def refresh_token(request: RefreshTokenRequest, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Refresh access token using a valid refresh token.

    Exchange an unexpired refresh token for a new access/refresh token pair.
    The old refresh token is rotated (a new one is issued). Returns 401 if the
    token is invalid, expired, or the associated user account is inactive.
    No authentication header required -- the refresh token is sent in the request body.
    """
    payload = decode_token(request.refresh_token)

    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type",
        )

    user_id = payload.get("sub")

    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account is inactive",
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    new_refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return TokenResponse(
        access_token=access_token,
        refresh_token=new_refresh_token,
    )


@router.post("/social", response_model=TokenResponse)
async def social_login(request: SocialLoginRequest, http_request: Request, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Authenticate or register a user via a social identity provider (Google / Apple).

    Accepts an OAuth id_token from Google or Apple. The token payload is decoded to
    extract the user's email. If a user with that email already exists they are logged
    in; otherwise a new account is created automatically. Returns JWT access and
    refresh tokens on success.

    No authentication required.
    """
    if request.provider not in ("google", "apple"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported provider. Must be 'google' or 'apple'.",
        )

    # ── Verify the id_token against provider's public keys ──────────────
    # Uses JWKS verification when provider client IDs are configured.
    # Falls back to unverified decoding in development (logs a warning).
    claims = await verify_social_id_token(request.provider, request.id_token)

    # Extract email from token claims — Google uses "email", Apple uses "email"
    token_email = claims.get("email")
    # Fall back to the email provided in the request body
    email = token_email or request.email
    if not email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not determine email from token or request.",
        )

    email = email.strip().lower()

    # ── Find or create user ────────────────────────────────────────────
    stmt = select(User).where(User.email == email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if user:
        # Existing user — check that account is active
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="User account is inactive",
            )
    else:
        # Derive name from token claims or request
        given_name = claims.get("given_name") or claims.get("name") or ""
        family_name = claims.get("family_name") or ""
        if request.name and not given_name:
            name_parts = request.name.split(" ", 1)
            given_name = name_parts[0]
            family_name = name_parts[1] if len(name_parts) > 1 else ""

        first_name = given_name or email.split("@")[0]
        last_name = family_name or ""

        # Create a new user with a random password (they authenticate via social only)
        user = User(
            email=email,
            hashed_password=hash_password(generate_social_auth_password()),
            first_name=first_name,
            last_name=last_name,
            role=UserRole.USER,
            is_active=True,
            is_verified=True,  # Social-auth users have verified email via provider
        )
        db.add(user)
        await db.flush()

        # Create profile and wallet
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        wallet = Wallet(user_id=user.id, balance=0.0, currency="KES")
        db.add(wallet)

    # Update login metadata
    user.last_login = datetime.now(timezone.utc)
    user.login_count = (user.login_count or 0) + 1
    user.failed_login_attempts = 0
    user.locked_until = None

    activity = _make_activity(user.id, f"login_social_{request.provider}", http_request)
    db.add(activity)
    await db.commit()

    # Generate tokens
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.get("/me")
async def get_current_user_info(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current authenticated user's profile.

    Returns the full user profile including wallet balance, loyalty tier, points,
    and contact information. Requires a valid JWT bearer token.
    """
    from sqlalchemy.orm import selectinload
    stmt = select(User).where(User.id == current_user.id).options(
        selectinload(User.profile),
        selectinload(User.wallet),
    )
    result = await db.execute(stmt)
    user = result.scalars().first()

    response = {
        "id": str(user.id),
        "email": user.email,
        "first_name": user.first_name,
        "last_name": user.last_name,
        "role": user.role.value if hasattr(user.role, 'value') else user.role,
        "is_active": user.is_active,
        "is_verified": user.is_verified,
        "is_2fa_enabled": user.is_2fa_enabled,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "wallet_balance": user.wallet.balance if user.wallet else 0.0,
        "wallet_currency": user.wallet.currency if user.wallet else "KES",
    }
    if user.profile:
        response["tier"] = user.profile.tier
        response["points_balance"] = user.profile.points_balance
        response["phone"] = user.profile.phone
        response["country"] = user.profile.country
        response["city"] = user.profile.city
        response["avatar_url"] = user.profile.avatar_url

    return response


@router.post("/change-password", status_code=status.HTTP_200_OK)
async def change_password(
    request: ChangePasswordRequest,
    http_request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change the authenticated user's password.

    Requires the current (old) password for verification and a new password of at
    least 8 characters. The change is logged in the activity audit trail.
    Requires authentication.
    """
    if not verify_password(request.old_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect",
        )

    try:
        current_user.hashed_password = hash_password(request.new_password)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Log password change
    activity = _make_activity(current_user.id, "change_password", http_request)
    db.add(activity)
    await db.commit()

    return {"message": "Password changed successfully"}


@router.post("/forgot-password", status_code=status.HTTP_200_OK)
async def forgot_password(
    request: ForgotPasswordRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Initiate password reset flow.

    Sends a password-reset link to the provided email address (if a matching account
    exists). For security, always returns a success message regardless of whether the
    email is registered. In DEBUG mode the reset token is included in the response.
    Rate-limited. No authentication required.
    """
    stmt = select(User).where(User.email == request.email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        # Don't reveal if email exists
        return {"message": "If the email exists, a password reset link has been sent."}

    # In production, generate a secure token and send via email
    reset_token = create_access_token(
        data={"sub": str(user.id), "type": "reset"},
        expires_delta=timedelta(hours=1),
    )

    # Log password reset request
    activity = _make_activity(user.id, "forgot_password", http_request)
    db.add(activity)
    await db.commit()

    # In DEBUG mode, log that a reset was requested (never log the token itself)
    if settings.DEBUG:
        logger.info("Password reset requested for %s", request.email)

    # Build the reset URL and email content
    reset_url = f"{settings.FRONTEND_URL}/reset-password?token={reset_token}"

    # Send reset email via NotificationService (uses the password_reset template)
    from app.services.notification_service import (
        NotificationService, SendNotificationRequest, NotificationChannel,
        NotificationPriority,
    )
    notification_svc = NotificationService(db)

    # Send email with the password_reset template
    await notification_svc.send(SendNotificationRequest(
        user_id=str(user.id),
        title="Password Reset Request",
        message=f"Use this link to reset your password: {reset_url}",
        notification_type="password_reset",
        channels=[NotificationChannel.EMAIL, NotificationChannel.IN_APP],
        priority=NotificationPriority.HIGH,
        email_subject="Reset Your TravelSaver Password",
        action_url=reset_url,
        data={
            "template": "password_reset",
            "user_name": user.first_name,
            "reset_code": reset_token[-8:].upper(),
            "reset_url": reset_url,
            "expiry_minutes": "60",
            "email": user.email,
        },
    ))
    await db.commit()

    # NOTE: Never expose tokens in API responses, even in debug mode.
    logger.debug("Password reset token generated for user %s (check logs, not response)", request.email)
    return {"message": "If the email exists, a password reset link has been sent."}


@router.post("/reset-password", status_code=status.HTTP_200_OK)
async def reset_password(
    request: ResetPasswordExecute,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Reset password using a token from the forgot-password flow.

    Accepts the reset token (received via email or the DEBUG response) and a new
    password. The token expires after 1 hour. Returns 401 if the token is invalid
    or expired. Rate-limited. No authentication required.
    """
    try:
        payload = decode_token(request.token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired reset token")

    if payload.get("type") != "reset":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    # Enforce one-time use via the JWT jti claim
    token_jti = payload.get("jti")
    user_id = payload.get("sub")
    stmt = select(User).where(User.id == uuid.UUID(user_id))
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    # Check if this token has already been used (jti stored in activity log details)
    if token_jti:
        used_stmt = select(ActivityLog).where(
            ActivityLog.user_id == user.id,
            ActivityLog.action == "reset_password",
            ActivityLog.details == f"jti:{token_jti}",
        )
        used_result = await db.execute(used_stmt)
        if used_result.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="This reset link has already been used. Please request a new one.",
            )

    try:
        user.hashed_password = hash_password(request.new_password)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Log password reset activity with jti to prevent reuse
    activity = _make_activity(
        user.id, "reset_password", http_request,
        details=f"jti:{token_jti}" if token_jti else None,
    )
    db.add(activity)
    await db.commit()

    return {"message": "Password reset successfully"}


# ── 2FA Management Endpoints ──────────────────────────────────────────────────

class TwoFactorSetupResponse(BaseModel):
    secret: str
    qr_uri: str


class TwoFactorCodeRequest(BaseModel):
    code: str


class TwoFactorValidateRequest(BaseModel):
    temp_token: str
    code: str


class TwoFactorRecoverRequest(BaseModel):
    temp_token: str
    backup_code: str


@router.post("/2fa/setup", response_model=TwoFactorSetupResponse)
async def setup_2fa(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate a TOTP secret and QR code URI to begin 2FA setup.

    Returns a base32 secret and an otpauth:// URI suitable for scanning with an
    authenticator app (Google Authenticator, Authy, etc.). The client must call
    /2fa/verify with a valid code to finalize activation. Returns 400 if 2FA is
    already enabled. Requires authentication.
    """
    if current_user.is_2fa_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is already enabled")

    secret = pyotp.random_base32()
    totp = pyotp.TOTP(secret)
    qr_uri = totp.provisioning_uri(name=current_user.email, issuer_name="TravelSaver")

    # Upsert TwoFactorAuth record
    stmt = select(TwoFactorAuth).where(TwoFactorAuth.user_id == current_user.id)
    result = await db.execute(stmt)
    tfa = result.scalars().first()

    if tfa:
        tfa.secret_key = secret
        tfa.is_enabled = False
    else:
        tfa = TwoFactorAuth(user_id=current_user.id, secret_key=secret, is_enabled=False)
        db.add(tfa)

    await db.commit()
    return TwoFactorSetupResponse(secret=secret, qr_uri=qr_uri)


@router.post("/2fa/verify")
async def verify_2fa(
    request: TwoFactorCodeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Verify a TOTP code and enable 2FA on the account.

    After calling /2fa/setup, submit a code from the authenticator app to confirm
    the secret works. On success, 2FA is activated and 10 one-time backup codes are
    returned. Store backup codes securely -- they cannot be retrieved again.
    Requires authentication.
    """
    stmt = select(TwoFactorAuth).where(TwoFactorAuth.user_id == current_user.id)
    result = await db.execute(stmt)
    tfa = result.scalars().first()

    if not tfa:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA not set up. Call /2fa/setup first.")

    totp = pyotp.TOTP(tfa.secret_key)
    if not totp.verify(request.code, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    tfa.is_enabled = True
    tfa.verified_at = datetime.now(timezone.utc)
    current_user.is_2fa_enabled = True

    # Generate backup codes
    codes = [secrets.token_hex(8) for _ in range(10)]
    tfa.backup_codes = json.dumps([hashlib.sha256(c.encode()).hexdigest() for c in codes])

    await db.commit()
    return {"message": "2FA enabled successfully", "backup_codes": codes}


@router.post("/2fa/validate")
async def validate_2fa(
    request: TwoFactorValidateRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Complete login by validating a TOTP code against a temporary token.

    Called after /login returns requires_2fa=true. Submit the temp_token from the
    login response together with a current TOTP code. On success, returns full JWT
    access and refresh tokens. The temp_token expires after 5 minutes. Rate-limited.
    No bearer token required -- auth is via temp_token in the body.
    """
    payload = decode_token(request.temp_token)
    if payload.get("type") != "2fa_temp":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid temp token")

    user_id = payload.get("sub")
    stmt = select(User).where(User.id == user_id).options(selectinload(User.two_factor))
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or not user.two_factor:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")

    totp = pyotp.TOTP(user.two_factor.secret_key)
    if not totp.verify(request.code, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    # Complete login
    user.last_login = datetime.now(timezone.utc)
    user.login_count = (user.login_count or 0) + 1
    user.failed_login_attempts = 0
    user.locked_until = None

    activity = _make_activity(user.id, "login_2fa", http_request)
    db.add(activity)
    await db.commit()

    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.post("/2fa/disable")
async def disable_2fa(
    request: TwoFactorCodeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Disable two-factor authentication on the account.

    Requires a valid current TOTP code for confirmation. All backup codes are
    invalidated. Requires authentication.
    """
    stmt = select(TwoFactorAuth).where(TwoFactorAuth.user_id == current_user.id)
    result = await db.execute(stmt)
    tfa = result.scalars().first()

    if not tfa or not tfa.is_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is not enabled")

    totp = pyotp.TOTP(tfa.secret_key)
    if not totp.verify(request.code, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    tfa.is_enabled = False
    tfa.backup_codes = None
    current_user.is_2fa_enabled = False
    await db.commit()

    return {"message": "2FA disabled successfully"}


@router.post("/2fa/backup-codes")
async def regenerate_backup_codes(
    request: TwoFactorCodeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Regenerate 2FA backup codes.

    Invalidates all existing backup codes and generates 10 new ones. Requires a
    valid TOTP code to authorize the operation. The new codes are returned in the
    response -- store them securely. Requires authentication.
    """
    stmt = select(TwoFactorAuth).where(TwoFactorAuth.user_id == current_user.id)
    result = await db.execute(stmt)
    tfa = result.scalars().first()

    if not tfa or not tfa.is_enabled:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="2FA is not enabled")

    totp = pyotp.TOTP(tfa.secret_key)
    if not totp.verify(request.code, valid_window=1):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid TOTP code")

    codes = [secrets.token_hex(8) for _ in range(10)]
    tfa.backup_codes = json.dumps([hashlib.sha256(c.encode()).hexdigest() for c in codes])
    await db.commit()

    return {"backup_codes": codes}


@router.post("/2fa/recover")
async def recover_with_backup_code(
    request: TwoFactorRecoverRequest,
    http_request: Request,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Login using a one-time backup code when the TOTP device is unavailable.

    Submit the temp_token from /login together with one of the backup codes generated
    during 2FA setup or regeneration. The used code is consumed and cannot be reused.
    On success, returns full JWT tokens. Rate-limited. No bearer token required.
    """
    payload = decode_token(request.temp_token)
    if payload.get("type") != "2fa_temp":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid temp token")

    user_id = payload.get("sub")
    stmt = select(User).where(User.id == user_id).options(selectinload(User.two_factor))
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or not user.two_factor or not user.two_factor.backup_codes:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token or no backup codes")

    code_hash = hashlib.sha256(request.backup_code.encode()).hexdigest()
    stored_codes = json.loads(user.two_factor.backup_codes)

    if code_hash not in stored_codes:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid backup code")

    # Remove used backup code
    stored_codes.remove(code_hash)
    user.two_factor.backup_codes = json.dumps(stored_codes)

    # Complete login
    user.last_login = datetime.now(timezone.utc)
    user.login_count = (user.login_count or 0) + 1
    user.failed_login_attempts = 0
    user.locked_until = None

    activity = _make_activity(user.id, "login_backup_code", http_request)
    db.add(activity)
    await db.commit()

    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


# ── Logout ────────────────────────────────────────────────────────────────


@router.post("/logout", status_code=status.HTTP_200_OK)
async def logout(
    http_request: Request,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Log out the current user.

    Records the logout event in the activity trail. Client-side token
    invalidation is expected (remove tokens from storage). In a production
    system, the refresh token JTI should be added to a server-side blacklist.
    """
    activity = _make_activity(current_user.id, "logout", http_request)
    db.add(activity)
    await db.commit()
    return {"message": "Logged out successfully"}


# ── Email Verification ───────────────────────────────────────────────────


class VerifyEmailRequest(BaseModel):
    token: str


class ResendVerificationRequest(BaseModel):
    email: EmailStr


@router.post("/verify-email")
async def verify_email(request: VerifyEmailRequest, http_request: Request, db: AsyncSession = Depends(get_db)):
    """Verify user email address using a verification token.

    The token is a short-lived JWT containing the user ID and type=email_verify.
    On success the user's is_verified flag is set to True.
    """
    try:
        payload = decode_token(request.token)
    except HTTPException:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired verification token.",
        )

    if payload.get("type") != "email_verify":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid token type.",
        )

    user_id = payload.get("sub")
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    if user.is_verified:
        return {"message": "Email already verified."}

    user.is_verified = True

    activity = _make_activity(user.id, "email_verified", http_request)
    db.add(activity)
    await db.commit()

    return {"message": "Email verified successfully."}


@router.post("/resend-verification")
async def resend_verification(
    request: ResendVerificationRequest,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(auth_limiter),
):
    """Resend email verification link.

    Always returns a success message regardless of whether the email exists,
    to prevent user enumeration.
    """
    generic_response = {"message": "If an account exists with this email, a verification link has been sent."}

    stmt = select(User).where(User.email == request.email)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or user.is_verified:
        return generic_response

    # Generate verification token (24-hour expiry)
    verify_token = create_access_token(
        data={"sub": str(user.id), "type": "email_verify"},
        expires_delta=timedelta(hours=24),
    )

    # Build verification URL
    from app.core.config import settings as app_settings
    verify_url = f"{app_settings.FRONTEND_URL}/verify-email?token={verify_token}"

    logger.info("Email verification link generated for user %s: %s", user.email, verify_url)

    # NOTE: Never expose tokens in API responses, even in debug mode.
    logger.debug("Verification token generated for user %s (check logs, not response)", user.email)
    return generic_response
