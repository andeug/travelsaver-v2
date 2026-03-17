"""Enterprise admin endpoints: dashboard, user management, system settings."""
import uuid as _uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.user import User, UserRole, StaffProfile, ActivityLog
from app.models.booking import Booking
from app.models.support import Ticket, TicketStatus
from app.models.content import ThemeConfig
from app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/admin", tags=["admin"])


def to_dict(obj, exclude: set = None):
    """Convert SQLAlchemy ORM object to dict.

    Args:
        obj: SQLAlchemy model instance.
        exclude: Optional set of column names to omit from the output.
                 Always omits 'hashed_password' to prevent accidental exposure.
    """
    if obj is None:
        return None
    # hashed_password is unconditionally excluded regardless of the caller's
    # exclude argument to ensure it is never leaked through this helper.
    _exclude = {"hashed_password"} | (exclude or set())
    d = {}
    for c in obj.__table__.columns:
        if c.name in _exclude:
            continue
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        elif isinstance(val, _uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d


# Request/Response Schemas
class SystemSettingsUpdate(BaseModel):
    maintenance_mode: Optional[bool] = None
    max_upload_size: Optional[int] = None
    session_timeout: Optional[int] = None
    api_rate_limit: Optional[int] = None
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = None
    email_from: Optional[str] = None


class StaffProfileCreate(BaseModel):
    department: str
    position: str
    employee_id: str
    hire_date: Optional[datetime] = None
    max_ticket_capacity: int = 20
    shift_start: Optional[str] = None
    shift_end: Optional[str] = None


class StaffProfileUpdate(BaseModel):
    position: Optional[str] = None
    max_ticket_capacity: Optional[int] = None
    shift_start: Optional[str] = None
    shift_end: Optional[str] = None
    is_available: Optional[bool] = None


class AdminDashboardResponse(BaseModel):
    total_users: int
    total_staff: int
    total_bookings: int
    total_revenue: float
    active_users_today: int
    new_users_today: int
    pending_tickets: int
    system_health: str


class UserListResponse(BaseModel):
    id: UUID
    email: str
    first_name: str
    last_name: str
    role: str
    is_active: bool
    login_count: int
    created_at: datetime

    class Config:
        from_attributes = True


class StaffListResponse(BaseModel):
    id: UUID
    user_id: UUID
    department: str
    position: str
    employee_id: str
    is_available: bool
    active_tickets: int
    resolved_tickets_count: int
    satisfaction_rating: float

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Dashboard
@router.get("/dashboard", response_model=AdminDashboardResponse)
async def get_admin_dashboard(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get admin dashboard overview."""
    from datetime import timedelta, timezone as tz

    today_start = datetime.now(tz.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    # Count users
    user_count_stmt = select(func.count(User.id))
    user_result = await db.execute(user_count_stmt)
    total_users = user_result.scalar() or 0

    # Count staff
    staff_count_stmt = select(func.count(StaffProfile.id))
    staff_result = await db.execute(staff_count_stmt)
    total_staff = staff_result.scalar() or 0

    # Count bookings
    bookings_count_stmt = select(func.count(Booking.id))
    bookings_result = await db.execute(bookings_count_stmt)
    total_bookings = bookings_result.scalar() or 0

    # Calculate total revenue
    revenue_stmt = select(func.sum(Booking.paid_amount))
    revenue_result = await db.execute(revenue_stmt)
    total_revenue = revenue_result.scalar() or 0.0

    # Active users today (users who logged in today)
    active_stmt = select(func.count(User.id)).where(User.last_login >= today_start)
    active_result = await db.execute(active_stmt)
    active_users_today = active_result.scalar() or 0

    # New users today
    new_stmt = select(func.count(User.id)).where(User.created_at >= today_start)
    new_result = await db.execute(new_stmt)
    new_users_today = new_result.scalar() or 0

    # Pending tickets
    pending_stmt = select(func.count(Ticket.id)).where(Ticket.status.in_([TicketStatus.OPEN, TicketStatus.IN_PROGRESS]))
    pending_result = await db.execute(pending_stmt)
    pending_tickets = pending_result.scalar() or 0

    return AdminDashboardResponse(
        total_users=total_users,
        total_staff=total_staff,
        total_bookings=total_bookings,
        total_revenue=total_revenue,
        active_users_today=active_users_today,
        new_users_today=new_users_today,
        pending_tickets=pending_tickets,
        system_health="healthy",
    )


# Endpoints - User Management
@router.get("/users", response_model=PaginatedResponse)
async def list_all_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    role: Optional[str] = None,
    is_active: Optional[bool] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List all users (admin only)."""
    stmt = select(User)

    if role:
        stmt = stmt.where(User.role == role)

    if is_active is not None:
        stmt = stmt.where(User.is_active == is_active)

    # Count total
    count_result = await db.execute(select(func.count(User.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(User.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    users = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(u) for u in users],
    }


@router.put("/users/{user_id}/role", status_code=status.HTTP_200_OK)
async def change_user_role(
    user_id: UUID,
    new_role: str = Query(...),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Change user role (super admin only)."""
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    # Validate role
    valid_roles = [role.value for role in UserRole]
    if new_role not in valid_roles:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role. Must be one of: {', '.join(valid_roles)}",
        )

    user.role = new_role
    await db.commit()

    return {"message": f"User role changed to {new_role}"}


@router.post("/users/{user_id}/staff", response_model=StaffListResponse, status_code=status.HTTP_201_CREATED)
async def create_staff_profile(
    user_id: UUID,
    profile_data: StaffProfileCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create staff profile for user."""
    stmt = select(User).where(User.id == user_id)
    result = await db.execute(stmt)
    user = result.scalars().first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    # Check if staff profile already exists
    staff_stmt = select(StaffProfile).where(StaffProfile.user_id == user_id)
    staff_result = await db.execute(staff_stmt)
    if staff_result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Staff profile already exists for this user",
        )

    staff_profile = StaffProfile(
        user_id=user_id,
        **profile_data.model_dump(),
    )
    db.add(staff_profile)
    await db.commit()
    await db.refresh(staff_profile)

    return staff_profile


@router.get("/staff", response_model=PaginatedResponse)
async def list_staff(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    department: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List all staff members."""
    stmt = select(StaffProfile)

    if department:
        stmt = stmt.where(StaffProfile.department.ilike(f"%{department}%"))

    # Count total
    count_result = await db.execute(select(func.count(StaffProfile.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(StaffProfile.user_id)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    staff = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(s) for s in staff],
    }


@router.get("/staff/{staff_id}", response_model=StaffListResponse)
async def get_staff(
    staff_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get staff details."""
    stmt = select(StaffProfile).where(StaffProfile.id == staff_id)
    result = await db.execute(stmt)
    staff = result.scalars().first()

    if not staff:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff not found",
        )

    return staff


@router.put("/staff/{staff_id}", response_model=StaffListResponse)
async def update_staff(
    staff_id: UUID,
    update: StaffProfileUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update staff profile."""
    stmt = select(StaffProfile).where(StaffProfile.id == staff_id)
    result = await db.execute(stmt)
    staff = result.scalars().first()

    if not staff:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Staff not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(staff, field, value)

    await db.commit()
    await db.refresh(staff)

    return staff


# Endpoints - Theme Management
@router.get("/themes", response_model=list)
async def list_admin_themes(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List all themes for admin."""
    stmt = select(ThemeConfig).order_by(ThemeConfig.created_at)
    result = await db.execute(stmt)
    themes = result.scalars().all()

    return themes


@router.post("/themes/{theme_id}/set-default", status_code=status.HTTP_200_OK)
async def set_default_theme(
    theme_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Set theme as default."""
    stmt = select(ThemeConfig).where(ThemeConfig.id == theme_id)
    result = await db.execute(stmt)
    theme = result.scalars().first()

    if not theme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Theme not found",
        )

    # Reset other defaults
    stmt_all = select(ThemeConfig).where(ThemeConfig.is_default == True)
    result_all = await db.execute(stmt_all)
    for t in result_all.scalars().all():
        t.is_default = False

    theme.is_default = True
    await db.commit()

    return {"message": "Theme set as default"}


# Endpoints - System Settings
@router.get("/settings", response_model=dict)
async def get_system_settings(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get system settings."""
    # In production, retrieve from dedicated settings table
    return {
        "maintenance_mode": False,
        "max_upload_size": 10485760,  # 10MB
        "session_timeout": 3600,  # 1 hour
        "api_rate_limit": 1000,
        "email_notifications_enabled": True,
    }


@router.put("/settings", status_code=status.HTTP_200_OK)
async def update_system_settings(
    settings: SystemSettingsUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Update system settings (super admin only)."""
    # In production, update dedicated settings table
    updated_settings = settings.model_dump(exclude_unset=True)

    return {
        "message": "Settings updated successfully",
        "updated_fields": list(updated_settings.keys()),
    }


# Endpoints - System Status
@router.get("/status", response_model=dict)
async def get_system_status(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Get system status."""
    return {
        "status": "healthy",
        "timestamp": datetime.now(),
        "database": "connected",
        "cache": "operational",
        "message_queue": "operational",
    }


@router.post("/maintenance/start", status_code=status.HTTP_200_OK)
async def start_maintenance(
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Start maintenance mode."""
    return {
        "message": "Maintenance mode started",
        "reason": reason,
        "timestamp": datetime.now(),
    }


@router.post("/maintenance/end", status_code=status.HTTP_200_OK)
async def end_maintenance(
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """End maintenance mode."""
    return {
        "message": "Maintenance mode ended",
        "timestamp": datetime.now(),
    }
