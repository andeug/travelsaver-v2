"""Enterprise authentication endpoints: register, login, refresh token, password management, 2FA."""
import json
import hashlib
import logging
import secrets
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from uuid import UUID

import pyotp
from fastapi import APIRouter, Depends, HTTPException, status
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
)
from app.models.user import User, UserRole, UserProfile, ActivityLog, TwoFactorAuth
from app.models.savings import Wallet
from app.api.deps import get_current_user
from app.api.rate_limit import rate_limit, auth_limiter, sensitive_limiter
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["authentication"])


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


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class ResetPasswordExecute(BaseModel):
    token: str
    new_password: str = Field(min_length=8)


class RefreshTokenRequest(BaseModel):
    refresh_token: str


# Endpoints
@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(request: RegisterRequest, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Register a new user account."""
    # Check if email already exists
    stmt = select(User).where(User.email == request.email)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    # Create new user
    user = User(
        email=request.email,
        hashed_password=hash_password(request.password),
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

    # Generate tokens
    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
    )


@router.post("/login")
async def login(request: LoginRequest, db: AsyncSession = Depends(get_db), _rate=rate_limit(auth_limiter)):
    """Authenticate user and return JWT tokens. If 2FA enabled, returns temp_token instead."""
    stmt = select(User).where(User.email == request.email).options(selectinload(User.two_factor))
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user or not verify_password(request.password, user.hashed_password):
        if user:
            user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
            if user.failed_login_attempts >= 5:
                user.locked_until = datetime.now(timezone.utc) + timedelta(minutes=30)
            await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="User account is inactive")

    if user.locked_until and user.locked_until > datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is locked. Try again later.")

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

    activity = ActivityLog(user_id=user.id, action="login", resource_type="user", resource_id=str(user.id))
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
async def refresh_token(request: RefreshTokenRequest, db: AsyncSession = Depends(get_db)):
    """Refresh access token using refresh token."""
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


@router.get("/me")
async def get_current_user_info(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user information with wallet and profile."""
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
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Change user password."""
    if not verify_password(request.old_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Current password is incorrect",
        )

    current_user.hashed_password = hash_password(request.new_password)
    await db.commit()

    # Log password change
    activity = ActivityLog(
        user_id=current_user.id,
        action="change_password",
        resource_type="user",
        resource_id=str(current_user.id),
    )
    db.add(activity)
    await db.commit()

    return {"message": "Password changed successfully"}


@router.post("/forgot-password", status_code=status.HTTP_200_OK)
async def forgot_password(
    request: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Initiate password reset flow."""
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
    activity = ActivityLog(
        user_id=user.id,
        action="forgot_password",
        resource_type="user",
        resource_id=str(user.id),
    )
    db.add(activity)
    await db.commit()

    # In DEBUG mode, log the token so developers can test the flow
    if settings.DEBUG:
        logger.info(f"Password reset token for {request.email}: {reset_token}")

    # TODO: Send reset link via email
    response: dict = {"message": "If the email exists, a password reset link has been sent."}
    if settings.DEBUG:
        response["reset_token"] = reset_token
    return response


@router.post("/reset-password", status_code=status.HTTP_200_OK)
async def reset_password(
    request: ResetPasswordExecute,
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Reset password using the token from forgot-password."""
    try:
        payload = decode_token(request.token)
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired reset token")

    if payload.get("type") != "reset":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token type")

    user_id = payload.get("sub")
    stmt = select(User).where(User.id == uuid.UUID(user_id))
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    user.hashed_password = hash_password(request.new_password)

    # Log password reset activity
    activity = ActivityLog(
        user_id=user.id,
        action="reset_password",
        resource_type="user",
        resource_id=str(user.id),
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
    """Generate TOTP secret and QR code URI for 2FA setup."""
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
    """Verify TOTP code and enable 2FA."""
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
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Validate TOTP code during login (exchange temp_token + code for full tokens)."""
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

    activity = ActivityLog(user_id=user.id, action="login_2fa", resource_type="user", resource_id=str(user.id))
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
    """Disable 2FA (requires current TOTP code)."""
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
    """Regenerate backup codes (requires current TOTP code)."""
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
    db: AsyncSession = Depends(get_db),
    _rate=rate_limit(sensitive_limiter),
):
    """Use a backup code to login when TOTP device is unavailable."""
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

    activity = ActivityLog(user_id=user.id, action="login_backup_code", resource_type="user", resource_id=str(user.id))
    db.add(activity)
    await db.commit()

    access_token = create_access_token(data={"sub": str(user.id)})
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)
