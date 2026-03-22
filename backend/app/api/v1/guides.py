"""Enterprise tourism guide endpoints: CRUD, booking, reviews."""
import json
import logging
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, or_

from app.core.database import get_db
from app.core.redis import cache_get, cache_set, cache_delete, cache_delete_pattern
from app.models.guide import TourismGuide, GuideBooking, GuideReview, GuideStatus
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.api.v1.utils import to_dict

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/guides", tags=["guides"])


def _normalize_guide(guide) -> dict:
    """Convert guide model to frontend-friendly dict with proper array fields."""
    d = to_dict(guide)
    # Compose name from first_name + last_name
    d["name"] = f"{d.get('first_name', '')} {d.get('last_name', '')}".strip()
    # Compose location from city + country
    city = d.get("city", "")
    country = d.get("country", "")
    d["location"] = f"{city}, {country}" if city and country else (city or country or "")
    # Convert languages string to array
    langs = d.get("languages", "")
    d["languages"] = [l.strip() for l in langs.split(",") if l.strip()] if isinstance(langs, str) else (langs or [])
    # Convert specializations string to array and set specialty as first one
    specs = d.get("specializations", "")
    if isinstance(specs, str):
        try:
            import json
            spec_list = json.loads(specs)
        except Exception:
            spec_list = [s.strip() for s in specs.split(",") if s.strip()]
    else:
        spec_list = specs or []
    d["specializations"] = spec_list
    d["specialty"] = spec_list[0] if spec_list else ""
    return d


# Request/Response Schemas
class GuideCreate(BaseModel):
    first_name: str
    last_name: str
    email: str
    phone: Optional[str] = None
    avatar_url: Optional[str] = None
    bio: Optional[str] = None
    specializations: Optional[str] = None
    languages: str
    certifications: Optional[str] = None
    experience_years: int = 0
    country: str
    city: str
    destinations_covered: Optional[str] = None
    hourly_rate: float
    daily_rate: float
    currency: str = "USD"
    max_group_size: int = 10
    provides_transport: bool = False


class GuideUpdate(BaseModel):
    bio: Optional[str] = None
    specializations: Optional[str] = None
    languages: Optional[str] = None
    hourly_rate: Optional[float] = None
    daily_rate: Optional[float] = None
    max_group_size: Optional[int] = None
    provides_transport: Optional[bool] = None
    status: Optional[str] = None


class GuideBookingCreate(BaseModel):
    start_date: datetime
    end_date: datetime
    total_cost: float
    notes: Optional[str] = None


class GuideReviewCreate(BaseModel):
    rating: float
    title: Optional[str] = None
    content: Optional[str] = None


class GuideReviewResponse(BaseModel):
    id: UUID
    guide_id: UUID
    user_id: UUID
    rating: float
    title: Optional[str]
    content: Optional[str]
    is_approved: bool
    created_at: datetime

    class Config:
        from_attributes = True


class GuideBookingResponse(BaseModel):
    id: UUID
    guide_id: UUID
    booking_id: Optional[UUID]
    user_id: UUID
    start_date: datetime
    end_date: datetime
    total_cost: float
    notes: Optional[str]
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class GuideResponse(BaseModel):
    id: UUID
    first_name: str
    last_name: str
    email: str
    phone: Optional[str]
    avatar_url: Optional[str]
    bio: Optional[str]
    languages: str
    experience_years: int
    country: str
    city: str
    hourly_rate: float
    daily_rate: float
    currency: str
    status: str
    rating: float
    review_count: int
    total_tours: int
    is_verified: bool
    is_featured: bool
    max_group_size: int
    provides_transport: bool
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints

@router.get("/hotels")
async def list_hotel_partners(
    destination: Optional[str] = None,
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """List hotel/accommodation partners for booking.

    Returns simplified partner data suitable for the booking flow.
    Filters by specializations containing 'hotel', 'accommodation', 'lodge', etc.
    """
    hotel_keywords = ["hotel", "accommodation", "lodge", "resort", "hospitality"]
    stmt = select(TourismGuide).where(
        or_(*[TourismGuide.specializations.ilike(f"%{kw}%") for kw in hotel_keywords])
    ).limit(limit)

    if destination:
        stmt = stmt.where(
            or_(
                TourismGuide.city.ilike(f"%{destination}%"),
                TourismGuide.country.ilike(f"%{destination}%"),
            )
        )

    result = await db.execute(stmt)
    guides = result.scalars().all()

    # If no hotel partners found, return all partners as accommodation options
    if not guides:
        stmt = select(TourismGuide).where(TourismGuide.is_available == True).limit(limit)
        result = await db.execute(stmt)
        guides = result.scalars().all()

    hotels = []
    for g in guides:
        d = _normalize_guide(g)
        hotels.append({
            "id": d["id"],
            "name": d["name"] or f"{d.get('first_name','')} {d.get('last_name','')}".strip(),
            "stars": min(5, max(3, int((g.rating or 4) + 0.5))),
            "rating": float(g.rating or 4.0),
            "reviews": g.review_count or 0,
            "price": float(g.daily_rate or g.hourly_rate or 5000),
            "image": g.avatar_url or f"https://picsum.photos/id/{hash(str(g.id)) % 200 + 100}/500/300",
            "amenities": d.get("specializations", []),
            "description": g.bio or "",
            "location": d.get("location", ""),
        })

    return {"items": hotels, "total": len(hotels)}


@router.get("")
async def list_guides(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    country: Optional[str] = None,
    city: Optional[str] = None,
    languages: Optional[str] = None,
    verified_only: bool = False,
    featured_only: bool = False,
    available_only: bool = False,
    sort_by: str = "rating",
    db: AsyncSession = Depends(get_db),
):
    """List tourism guides with filtering."""
    # Check cache
    cache_key = f"guides:list:{skip}:{limit}:{search}:{country}:{city}:{languages}:{verified_only}:{featured_only}:{available_only}:{sort_by}"
    try:
        cached = await cache_get(cache_key)
        if cached:
            return json.loads(cached)
    except Exception:
        logger.debug("Redis unavailable, falling back to DB")

    stmt = select(TourismGuide)

    if search:
        stmt = stmt.where(
            or_(
                TourismGuide.first_name.ilike(f"%{search}%"),
                TourismGuide.last_name.ilike(f"%{search}%"),
                TourismGuide.bio.ilike(f"%{search}%"),
            )
        )

    if country:
        stmt = stmt.where(TourismGuide.country.ilike(f"%{country}%"))

    if city:
        stmt = stmt.where(TourismGuide.city.ilike(f"%{city}%"))

    if languages:
        stmt = stmt.where(TourismGuide.languages.ilike(f"%{languages}%"))

    if verified_only:
        stmt = stmt.where(TourismGuide.is_verified == True)

    if featured_only:
        stmt = stmt.where(TourismGuide.is_featured == True)

    if available_only:
        stmt = stmt.where(TourismGuide.status == GuideStatus.AVAILABLE)

    # Count total (apply same filters via the built stmt's where clause)
    count_stmt = select(func.count()).select_from(stmt.subquery())
    count_result = await db.execute(count_stmt)
    total = count_result.scalar()

    # Sort
    if sort_by == "rating":
        stmt = stmt.order_by(desc(TourismGuide.rating))
    elif sort_by == "experience":
        stmt = stmt.order_by(desc(TourismGuide.experience_years))
    elif sort_by == "hourly_rate":
        stmt = stmt.order_by(TourismGuide.hourly_rate)
    else:
        stmt = stmt.order_by(desc(TourismGuide.created_at))

    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    guides = result.scalars().all()

    response = {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [_normalize_guide(g) for g in guides],
    }

    # Store in cache (5 min)
    try:
        await cache_set(cache_key, json.dumps(response), ttl=300)
    except Exception:
        logger.debug("Redis unavailable, skipping cache write")

    return response


@router.get("/{guide_id}")
async def get_guide(
    guide_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get guide details."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    return _normalize_guide(guide)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_guide(
    guide_data: GuideCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.GUIDE_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create new guide."""
    # Check if email exists
    stmt = select(TourismGuide).where(TourismGuide.email == guide_data.email)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Guide with this email already exists",
        )

    guide = TourismGuide(**guide_data.model_dump())
    db.add(guide)
    await db.commit()
    await db.refresh(guide)

    # Invalidate guides list cache
    try:
        await cache_delete_pattern("guides:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return _normalize_guide(guide)


@router.put("/{guide_id}")
async def update_guide(
    guide_id: UUID,
    update: GuideUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.GUIDE_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update guide information."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(guide, field, value)

    await db.commit()
    await db.refresh(guide)

    # Invalidate caches
    try:
        await cache_delete_pattern("guides:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return _normalize_guide(guide)


@router.delete("/{guide_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_guide(
    guide_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Delete guide."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    await db.delete(guide)
    await db.commit()

    # Invalidate caches
    try:
        await cache_delete_pattern("guides:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return None


@router.post("/{guide_id}/book", status_code=status.HTTP_201_CREATED)
async def book_guide(
    guide_id: UUID,
    booking_data: GuideBookingCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Book a guide."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    if guide.status not in (GuideStatus.AVAILABLE, GuideStatus.BOOKED):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Guide is not available for booking",
        )

    # booking_id is optional; it can be linked to a main bookings record later
    # if the caller provides one (e.g. after a package booking is confirmed).
    booking = GuideBooking(
        guide_id=guide_id,
        user_id=current_user.id,
        booking_id=None,
        start_date=booking_data.start_date,
        end_date=booking_data.end_date,
        total_cost=booking_data.total_cost,
        notes=booking_data.notes,
        status="pending",
    )
    db.add(booking)

    # Update guide stats
    guide.total_tours = (guide.total_tours or 0) + 1

    await db.commit()
    await db.refresh(booking)

    return to_dict(booking)


@router.get("/{guide_id}/reviews")
async def get_guide_reviews(
    guide_id: UUID,
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Get reviews for a guide."""
    stmt = (
        select(GuideReview)
        .where(
            and_(
                GuideReview.guide_id == guide_id,
                GuideReview.is_approved == True,
            )
        )
        .order_by(desc(GuideReview.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    reviews = result.scalars().all()

    return [to_dict(r) for r in reviews]


@router.post("/{guide_id}/reviews", status_code=status.HTTP_201_CREATED)
async def add_guide_review(
    guide_id: UUID,
    review_data: GuideReviewCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add review for a guide."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    review = GuideReview(
        guide_id=guide_id,
        user_id=current_user.id,
        rating=review_data.rating,
        title=review_data.title,
        content=review_data.content,
        is_approved=False,
    )
    db.add(review)

    # Update guide rating
    await db.flush()
    rating_stmt = select(func.avg(GuideReview.rating)).where(
        GuideReview.guide_id == guide_id
    )
    rating_result = await db.execute(rating_stmt)
    avg_rating = rating_result.scalar()
    guide.rating = float(avg_rating) if avg_rating else 0.0
    guide.review_count = (guide.review_count or 0) + 1

    await db.commit()
    await db.refresh(review)

    return to_dict(review)


@router.get("/{guide_id}/availability")
async def check_guide_availability(
    guide_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Check guide availability status."""
    stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
    result = await db.execute(stmt)
    guide = result.scalars().first()

    if not guide:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Guide not found",
        )

    return {
        "guide_id": str(guide.id),
        "status": guide.status.value if hasattr(guide.status, 'value') else guide.status,
        "is_available": guide.status == GuideStatus.AVAILABLE,
        "last_updated": guide.updated_at.isoformat() if guide.updated_at else None,
    }
