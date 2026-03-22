"""Enterprise user management endpoints: CRUD, profile, activity logs."""
import os
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.user import User, UserProfile, ActivityLog, UserRole
from app.api.deps import get_current_user, require_role
from app.api.v1.utils import to_dict

router = APIRouter(prefix="/users", tags=["users"])


# Request/Response Schemas
class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = None  # Updates User.first_name / last_name
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    country: Optional[str] = None
    city: Optional[str] = None
    address: Optional[str] = None
    date_of_birth: Optional[datetime] = None
    passport_number: Optional[str] = None
    nationality: Optional[str] = None
    travel_preferences: Optional[str] = None
    preferred_climate: Optional[str] = None
    budget_range: Optional[str] = None
    preferred_languages: Optional[str] = None
    dietary_restrictions: Optional[str] = None
    accessibility_needs: Optional[str] = None
    emergency_contact_name: Optional[str] = None
    emergency_contact_phone: Optional[str] = None


class UserProfileResponse(BaseModel):
    id: UUID
    user_id: UUID
    phone: Optional[str]
    avatar_url: Optional[str]
    country: Optional[str]
    city: Optional[str]
    tier: str
    total_savings: float
    cashback_earned: float
    points_balance: int

    class Config:
        from_attributes = True


class UserDetailResponse(BaseModel):
    id: UUID
    email: str
    first_name: str
    last_name: str
    role: str
    is_active: bool
    is_verified: bool
    login_count: int
    last_login: Optional[datetime]
    created_at: datetime
    profile: Optional[UserProfileResponse]

    class Config:
        from_attributes = True


class ActivityLogResponse(BaseModel):
    id: UUID
    user_id: UUID
    action: str
    resource_type: Optional[str]
    resource_id: Optional[str]
    details: Optional[str]
    ip_address: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class UserPreferencesUpdate(BaseModel):
    language: Optional[str] = None
    currency: Optional[str] = None
    timezone: Optional[str] = None
    notification_email: Optional[bool] = None
    notification_push: Optional[bool] = None
    notification_sms: Optional[bool] = None
    notification_marketing: Optional[bool] = None


class UserPreferencesResponse(BaseModel):
    language: str
    currency: str
    timezone: str
    notification_email: bool
    notification_push: bool
    notification_sms: bool
    notification_marketing: bool


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Default preferences (used when a user has no stored preferences yet)
_DEFAULT_PREFERENCES = {
    "language": "en",
    "currency": "KES",
    "timezone": "Africa/Nairobi",
    "notification_email": True,
    "notification_push": True,
    "notification_sms": False,
    "notification_marketing": False,
}


# Endpoints
@router.get("/me")
async def get_my_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user's profile."""
    # Ensure profile exists
    if not current_user.profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        await db.commit()
        # Re-query with eager loading
        stmt = select(User).options(selectinload(User.profile)).where(User.id == current_user.id)
        result = await db.execute(stmt)
        current_user = result.scalars().first()

    d = to_dict(current_user)
    d["profile"] = to_dict(current_user.profile) if current_user.profile else None
    return d


@router.get("/me/dashboard")
async def get_my_dashboard(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Unified dashboard — returns everything the logged-in user needs in one call.

    Returns profile, wallet, savings, recent bookings, tickets, notifications,
    and activity in a single response for consistent data across all platforms.
    """
    from app.models.savings import Wallet, WalletTransaction, SavingsGoal
    from app.models.booking import Booking
    from app.models.support import Ticket
    from app.models.notification import Notification
    from app.models.reward import UserReward

    user_d = to_dict(current_user, exclude={"hashed_password"})
    profile = to_dict(current_user.profile) if current_user.profile else {}

    # Wallet
    wallet_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    wallet = (await db.execute(wallet_stmt)).scalars().first()
    wallet_d = to_dict(wallet) if wallet else {"balance": 0, "currency": "KES", "total_deposited": 0, "total_spent": 0}

    # Recent transactions (last 10)
    recent_txns = []
    if wallet:
        txn_stmt = select(WalletTransaction).where(
            WalletTransaction.wallet_id == wallet.id
        ).order_by(desc(WalletTransaction.created_at)).limit(10)
        txns = (await db.execute(txn_stmt)).scalars().all()
        recent_txns = [to_dict(t) for t in txns]

    # Savings goals
    savings_stmt = select(SavingsGoal).where(SavingsGoal.user_id == current_user.id).order_by(desc(SavingsGoal.created_at)).limit(10)
    savings = (await db.execute(savings_stmt)).scalars().all()

    # Bookings (recent 10)
    bookings_stmt = select(Booking).where(Booking.user_id == current_user.id).order_by(desc(Booking.created_at)).limit(10)
    bookings = (await db.execute(bookings_stmt)).scalars().all()
    total_bookings = (await db.execute(select(func.count(Booking.id)).where(Booking.user_id == current_user.id))).scalar() or 0

    # Support tickets
    tickets_stmt = select(Ticket).where(Ticket.user_id == current_user.id).order_by(desc(Ticket.created_at)).limit(10)
    tickets = (await db.execute(tickets_stmt)).scalars().all()
    open_tickets = (await db.execute(select(func.count(Ticket.id)).where(Ticket.user_id == current_user.id, Ticket.status.in_(["open", "in_progress"])))).scalar() or 0

    # Unread notifications
    unread_notifs = (await db.execute(select(func.count(Notification.id)).where(Notification.user_id == current_user.id, Notification.is_read == False))).scalar() or 0

    # Recent activity (last 10)
    activity_stmt = select(ActivityLog).where(ActivityLog.user_id == current_user.id).order_by(desc(ActivityLog.created_at)).limit(10)
    activities = (await db.execute(activity_stmt)).scalars().all()

    # Rewards
    rewards_stmt = select(UserReward).where(UserReward.user_id == current_user.id, UserReward.is_used == False).limit(5)
    rewards = (await db.execute(rewards_stmt)).scalars().all()

    return {
        "user": {
            **user_d,
            "profile": profile,
            "full_name": f"{current_user.first_name} {current_user.last_name}".strip(),
        },
        "wallet": wallet_d,
        "recent_transactions": recent_txns,
        "savings": {
            "goals": [to_dict(s) for s in savings],
            "total_saved": sum(s.current_amount or 0 for s in savings),
            "active_goals": len(savings),
        },
        "bookings": {
            "recent": [to_dict(b) for b in bookings],
            "total_count": total_bookings,
        },
        "support": {
            "recent_tickets": [to_dict(t) for t in tickets],
            "open_count": open_tickets,
        },
        "notifications": {
            "unread_count": unread_notifs,
        },
        "activity": [to_dict(a) for a in activities],
        "rewards": {
            "items": [to_dict(r) for r in rewards],
            "points_balance": profile.get("points_balance", 0),
            "tier": profile.get("tier", "bronze"),
            "cashback_earned": profile.get("cashback_earned", 0),
        },
    }


@router.put("/me")
async def update_my_profile(
    update: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user's profile."""
    update_data = update.model_dump(exclude_unset=True)

    # Handle full_name: validate and update User model's first_name / last_name
    full_name = update_data.pop("full_name", None)
    if full_name is not None:
        stripped = full_name.strip()
        if not stripped:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="full_name must not be empty or whitespace only",
            )
        parts = stripped.split(" ", 1)
        current_user.first_name = parts[0]
        current_user.last_name = parts[1] if len(parts) > 1 else ""

    # Update user profile — create if it doesn't exist
    profile = current_user.profile
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)

    for field, value in update_data.items():
        if hasattr(profile, field):
            setattr(profile, field, value)

    # Log the profile update activity
    updated_fields = list(update.model_dump(exclude_unset=True).keys())
    activity = ActivityLog(
        user_id=current_user.id,
        action="profile_update",
        resource_type="user",
        resource_id=str(current_user.id),
        details=f"Updated fields: {', '.join(updated_fields)}",
    )
    db.add(activity)

    await db.commit()

    # Re-query with eager loading to avoid MissingGreenlet on profile access
    stmt = select(User).options(selectinload(User.profile)).where(User.id == current_user.id)
    result = await db.execute(stmt)
    refreshed_user = result.scalars().first()

    d = to_dict(refreshed_user)
    d["profile"] = to_dict(refreshed_user.profile) if refreshed_user.profile else None
    return d


@router.post("/me/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Upload avatar image for the current user."""
    # Validate file type
    allowed_types = {"image/jpeg", "image/png", "image/webp", "image/gif"}
    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type {file.content_type} not allowed. Allowed: {', '.join(allowed_types)}",
        )

    # Validate file size (max 5MB)
    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File size exceeds 5MB limit",
        )

    # Save file to uploads directory
    upload_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(__file__)))), "uploads", "avatars")
    os.makedirs(upload_dir, exist_ok=True)

    ext = file.filename.rsplit(".", 1)[-1] if file.filename and "." in file.filename else "jpg"
    filename = f"{current_user.id}_{uuid.uuid4().hex[:8]}.{ext}"
    filepath = os.path.join(upload_dir, filename)

    with open(filepath, "wb") as f:
        f.write(contents)

    avatar_url = f"/uploads/avatars/{filename}"

    # Update profile
    profile = current_user.profile
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)

    profile.avatar_url = avatar_url
    await db.commit()

    return {"avatar_url": avatar_url}


@router.get("/preferences", response_model=UserPreferencesResponse)
async def get_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Get current user's preferences (language, currency, timezone, notifications)."""
    stmt = select(User).options(selectinload(User.profile)).where(User.id == current_user.id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if user and user.profile and user.profile.preferences:
        # Merge defaults with stored preferences so new keys are always present
        prefs = {**_DEFAULT_PREFERENCES, **user.profile.preferences}
    else:
        prefs = dict(_DEFAULT_PREFERENCES)
    return prefs


@router.put("/preferences", response_model=UserPreferencesResponse)
async def update_preferences(
    update: UserPreferencesUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Update current user's preferences.

    Only the fields provided in the request body will be changed; omitted fields
    retain their current values.  Preferences are persisted as a JSON column on
    the user profile.
    """
    update_data = update.model_dump(exclude_unset=True)

    # Validate language if provided
    if "language" in update_data:
        from app.core.i18n import SUPPORTED_LANGUAGES
        if update_data["language"] not in SUPPORTED_LANGUAGES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported language. Supported: {', '.join(SUPPORTED_LANGUAGES)}",
            )

    # Load user with profile
    stmt = select(User).options(selectinload(User.profile)).where(User.id == current_user.id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    # Ensure a profile exists
    profile = user.profile
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        await db.flush()

    # Merge existing preferences with incoming updates
    existing = profile.preferences or {}
    prefs = {**_DEFAULT_PREFERENCES, **existing, **update_data}
    profile.preferences = prefs

    await db.commit()

    return prefs


@router.get("/{user_id}")
async def get_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get user details (admin only)."""
    stmt = select(User).options(selectinload(User.profile)).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    d = to_dict(user)
    d["profile"] = to_dict(user.profile) if hasattr(user, 'profile') and user.profile else None
    return d


@router.get("")
async def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List all users (admin only)."""
    # Count total users
    count_stmt = select(func.count(User.id))
    count_result = await db.execute(count_stmt)
    total = count_result.scalar()

    # Get paginated users
    stmt = select(User).offset(skip).limit(limit).order_by(desc(User.created_at))
    result = await db.execute(stmt)
    users = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(u) for u in users],
    }


@router.put("/{user_id}/activate", status_code=status.HTTP_200_OK)
async def activate_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Activate a user account."""
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    user.is_active = True
    await db.commit()

    return {"message": "User activated successfully"}


@router.put("/{user_id}/deactivate", status_code=status.HTTP_200_OK)
async def deactivate_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Deactivate a user account."""
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    user.is_active = False
    await db.commit()

    return {"message": "User deactivated successfully"}


@router.get("/{user_id}/activity")
async def get_user_activity(
    user_id: UUID,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get user activity logs (users can only see their own)."""
    # Users can only view their own activity or admins can view anyone
    if current_user.id != user_id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot view other user's activity logs",
        )

    stmt = (
        select(ActivityLog)
        .where(ActivityLog.user_id == user_id)
        .order_by(desc(ActivityLog.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    logs = result.scalars().all()

    return [to_dict(log) for log in logs]


@router.get("/{user_id}/profile")
async def get_user_profile(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get user profile. Returns full profile for own user, limited public fields for others."""
    stmt = select(User).options(selectinload(User.profile)).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    if not user.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found",
        )

    if user_id == current_user.id:
        return to_dict(user.profile)

    # For other users, return only public fields
    return {
        "user_id": str(user.id),
        "first_name": user.first_name,
        "last_name": user.last_name,
        "country": user.profile.country,
        "city": user.profile.city,
    }


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Delete user account (super admin only)."""
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    await db.delete(user)
    await db.commit()

    return None
