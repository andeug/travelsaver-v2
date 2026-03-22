"""Enterprise destination management endpoints: CRUD with search/filter."""
import json
import logging
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, or_, and_
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.redis import cache_get, cache_set, cache_delete, cache_delete_pattern
from app.models.destination import Destination, DestinationImage, Review
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/destinations", tags=["destinations"])


# Request/Response Schemas
class DestinationImageResponse(BaseModel):
    id: UUID
    url: str
    alt_text: Optional[str]
    is_primary: bool

    class Config:
        from_attributes = True


import re as _re

def _validate_slug(v: str) -> str:
    """Ensure slug is URL-safe: lowercase letters, digits, and hyphens only."""
    if not _re.match(r'^[a-z0-9]+(?:-[a-z0-9]+)*$', v):
        raise ValueError('Slug must contain only lowercase letters, digits, and hyphens (e.g. "mombasa-beach")')
    return v

class DestinationCreate(BaseModel):
    name: str
    slug: str
    country: str
    continent: str
    description: str
    short_description: Optional[str] = None
    price_from: float
    currency: str = "USD"
    min_tier: str = "bronze"
    climate: Optional[str] = None
    best_season: Optional[str] = None
    safety_score: float = 0.0
    visa_required: bool = False
    visa_info: Optional[str] = None
    activities: Optional[str] = None
    tags: Optional[str] = None
    is_featured: bool = False
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    timezone_name: Optional[str] = None
    local_currency: Optional[str] = None
    language: Optional[str] = None
    avg_daily_cost: Optional[float] = None
    health_advisory: Optional[str] = None
    local_emergency_number: Optional[str] = None
    airport_code: Optional[str] = None


class DestinationUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    short_description: Optional[str] = None
    price_from: Optional[float] = None
    safety_score: Optional[float] = None
    climate: Optional[str] = None
    best_season: Optional[str] = None
    is_featured: Optional[bool] = None
    is_active: Optional[bool] = None


class DestinationResponse(BaseModel):
    id: UUID
    name: str
    slug: str
    country: str
    continent: str
    description: str
    short_description: Optional[str] = None
    price_from: float
    currency: str
    min_tier: Optional[str] = None
    rating: float
    review_count: int
    safety_score: float
    is_featured: bool
    is_active: bool
    climate: Optional[str]
    best_season: Optional[str]
    activities: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    timezone_name: Optional[str] = None
    local_currency: Optional[str] = None
    language: Optional[str] = None
    avg_daily_cost: Optional[float] = None
    airport_code: Optional[str] = None
    visa_required: bool = False
    visa_info: Optional[str] = None
    images: list[DestinationImageResponse]
    created_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list[DestinationResponse]


# Endpoints
@router.get("", response_model=PaginatedResponse)
async def list_destinations(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    search: Optional[str] = None,
    continent: Optional[str] = None,
    country: Optional[str] = None,
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    featured_only: bool = False,
    is_featured: Optional[bool] = None,
    sort_by: str = "created_at",
    db: AsyncSession = Depends(get_db),
):
    """List destinations with filtering, search, and sorting.

    Returns a paginated list of active destinations. Supports text search across
    name, description, and country; filtering by continent, country, price range,
    and featured status; and sorting by rating, price, popularity, or creation date.
    Results are cached in Redis (5 min for general queries, 10 min for featured).
    No authentication required.
    """
    # Build cache key from query parameters
    is_featured_request = featured_only or bool(is_featured)
    cache_ttl = 600 if is_featured_request else 300  # 10 min for featured, 5 min for general
    cache_key = f"destinations:list:{skip}:{limit}:{search}:{continent}:{country}:{min_price}:{max_price}:{is_featured_request}:{sort_by}"

    # Check cache
    try:
        cached = await cache_get(cache_key)
        if cached:
            return PaginatedResponse(**json.loads(cached))
    except Exception:
        logger.debug("Redis unavailable, falling back to DB")

    # Build query
    stmt = select(Destination).where(Destination.is_active == True)

    # Apply filters
    if search:
        stmt = stmt.where(
            or_(
                Destination.name.ilike(f"%{search}%"),
                Destination.description.ilike(f"%{search}%"),
                Destination.country.ilike(f"%{search}%"),
            )
        )

    if continent:
        stmt = stmt.where(Destination.continent.ilike(f"%{continent}%"))

    if country:
        stmt = stmt.where(Destination.country.ilike(f"%{country}%"))

    if min_price is not None:
        stmt = stmt.where(Destination.price_from >= min_price)

    if max_price is not None:
        stmt = stmt.where(Destination.price_from <= max_price)

    if is_featured_request:
        stmt = stmt.where(Destination.is_featured == True)

    # Count total (apply the same filters as the main query)
    count_stmt = select(func.count(Destination.id)).where(Destination.is_active == True)
    if search:
        count_stmt = count_stmt.where(
            or_(
                Destination.name.ilike(f"%{search}%"),
                Destination.description.ilike(f"%{search}%"),
                Destination.country.ilike(f"%{search}%"),
            )
        )
    if continent:
        count_stmt = count_stmt.where(Destination.continent.ilike(f"%{continent}%"))
    if country:
        count_stmt = count_stmt.where(Destination.country.ilike(f"%{country}%"))
    if min_price is not None:
        count_stmt = count_stmt.where(Destination.price_from >= min_price)
    if max_price is not None:
        count_stmt = count_stmt.where(Destination.price_from <= max_price)
    if is_featured_request:
        count_stmt = count_stmt.where(Destination.is_featured == True)
    count_result = await db.execute(count_stmt)
    total = count_result.scalar()

    # Sort and paginate
    if sort_by == "rating":
        stmt = stmt.order_by(desc(Destination.rating))
    elif sort_by == "price":
        stmt = stmt.order_by(Destination.price_from)
    elif sort_by == "popularity":
        stmt = stmt.order_by(desc(Destination.popularity_score))
    else:
        stmt = stmt.order_by(desc(Destination.created_at))

    stmt = stmt.options(selectinload(Destination.images))
    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    destinations = result.scalars().all()

    response = PaginatedResponse(
        total=total,
        skip=skip,
        limit=limit,
        items=destinations,
    )

    # Store in cache
    try:
        await cache_set(cache_key, response.model_dump_json(), ttl=cache_ttl)
    except Exception:
        logger.debug("Redis unavailable, skipping cache write")

    return response


# ---------------------------------------------------------------------------
# Price comparison / deals (must be before /{destination_id} to avoid
# FastAPI interpreting "compare" / "deals" as UUID path params)
# ---------------------------------------------------------------------------

@router.get("/compare", response_model=None)
async def compare_destination_prices(
    ids: str = Query(..., description="Comma-separated destination UUIDs"),
    db: AsyncSession = Depends(get_db),
):
    """Compare prices across multiple destinations.

    Pass a comma-separated list of destination UUIDs. Returns current price,
    historical average, price trend, and identifies the cheapest and best-value
    options. No authentication required.
    """
    from app.services.price_service import PriceService

    try:
        dest_ids = [UUID(uid.strip()) for uid in ids.split(",") if uid.strip()]
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid UUID in ids list")

    if not dest_ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="At least one destination ID is required")

    service = PriceService(db)
    result = await service.compare_prices(dest_ids)
    return result.model_dump()


@router.get("/deals")
async def get_best_deals(
    limit: int = Query(10, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
):
    """Get destinations with the best deals.

    Returns destinations sorted by discount percentage vs. their historical
    average price. No authentication required.
    """
    from app.services.price_service import PriceService

    service = PriceService(db)
    deals = await service.get_best_deals(limit=limit)
    return {"deals": [d.model_dump() for d in deals]}


@router.get("/{destination_id}", response_model=DestinationResponse)
async def get_destination(
    destination_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get detailed information for a specific destination.

    Returns the full destination record including images, rating, review count, and
    travel metadata (climate, best season, safety score). Results are cached in Redis
    for 5 minutes. Returns 404 if the destination does not exist.
    No authentication required.
    """
    cache_key = f"destinations:detail:{destination_id}"

    # Check cache
    try:
        cached = await cache_get(cache_key)
        if cached:
            return DestinationResponse(**json.loads(cached))
    except Exception:
        logger.debug("Redis unavailable, falling back to DB")

    stmt = select(Destination).where(Destination.id == destination_id).options(selectinload(Destination.images))
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    # Store in cache (5 min)
    try:
        response = DestinationResponse.model_validate(destination)
        await cache_set(cache_key, response.model_dump_json(), ttl=300)
    except Exception:
        logger.debug("Redis unavailable, skipping cache write")

    return destination


@router.post("", response_model=DestinationResponse, status_code=status.HTTP_201_CREATED)
async def create_destination(
    destination: DestinationCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create a new destination (admin only).

    Add a new travel destination to the platform. The slug must be unique. All
    destination list caches are invalidated on success. Returns 409 if the slug
    is already taken. Requires admin or super_admin role.
    """
    # Validate slug format
    try:
        _validate_slug(destination.slug)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    # Check if slug already exists
    stmt = select(Destination).where(Destination.slug == destination.slug)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Destination with this slug already exists",
        )

    new_destination = Destination(**destination.model_dump())
    db.add(new_destination)
    await db.commit()

    # Re-query with images eagerly loaded to avoid MissingGreenlet on serialization
    stmt = select(Destination).where(Destination.id == new_destination.id).options(
        selectinload(Destination.images)
    )
    result = await db.execute(stmt)
    new_destination = result.scalars().first()

    # Invalidate destination list caches
    try:
        await cache_delete_pattern("destinations:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return new_destination


@router.put("/{destination_id}", response_model=DestinationResponse)
async def update_destination(
    destination_id: UUID,
    update: DestinationUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update an existing destination (admin only).

    Partially update destination fields. Only the fields included in the request
    body are modified; omitted fields remain unchanged. Caches for the destination
    detail and list views are invalidated. Returns 404 if the destination does not
    exist. Requires admin or super_admin role.
    """
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(destination, field, value)

    await db.commit()
    await db.refresh(destination)

    # Invalidate caches for this destination and list views
    try:
        await cache_delete(f"destinations:detail:{destination_id}")
        await cache_delete_pattern("destinations:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return destination


@router.delete("/{destination_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_destination(
    destination_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Permanently delete a destination (super admin only).

    Removes the destination and all associated images. This action cannot be undone.
    Returns 404 if the destination does not exist. Requires super_admin role.
    """
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    await db.delete(destination)
    await db.commit()

    # Invalidate caches
    try:
        await cache_delete(f"destinations:detail:{destination_id}")
        await cache_delete_pattern("destinations:list:*")
    except Exception:
        logger.debug("Redis unavailable, skipping cache invalidation")

    return None


@router.post("/{destination_id}/images", status_code=status.HTTP_201_CREATED)
async def add_destination_image(
    destination_id: UUID,
    url: str = Query(...),
    alt_text: Optional[str] = None,
    is_primary: bool = False,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Add an image to a destination (admin only).

    Attach an image URL to the destination. Set is_primary=true to make it the hero
    image. Returns 404 if the destination does not exist. Requires admin or
    super_admin role.
    """
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    image = DestinationImage(
        destination_id=destination_id,
        url=url,
        alt_text=alt_text,
        is_primary=is_primary,
    )
    db.add(image)
    await db.commit()
    await db.refresh(image)

    return image


class ReviewResponse(BaseModel):
    id: UUID
    destination_id: UUID
    user_id: UUID
    rating: float
    title: Optional[str]
    content: Optional[str]
    is_approved: bool
    created_at: datetime

    class Config:
        from_attributes = True


@router.get("/{destination_id}/reviews", response_model=list[ReviewResponse])
async def get_destination_reviews(
    destination_id: UUID,
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Get approved reviews for a destination.

    Returns a list of approved user reviews for the specified destination, ordered
    by most recent first. Only reviews that have passed moderation are included.
    No authentication required.
    """
    stmt = (
        select(Review)
        .where(
            and_(
                Review.destination_id == destination_id,
                Review.is_approved == True,
            )
        )
        .order_by(desc(Review.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    reviews = result.scalars().all()

    return reviews


@router.post("/{destination_id}/reviews", status_code=status.HTTP_201_CREATED)
async def add_review(
    destination_id: UUID,
    rating: float = Query(..., ge=1, le=5),
    title: Optional[str] = None,
    content: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Submit a review for a destination.

    Post a rating (1-5) and optional title/content for the destination. New reviews
    require moderation approval before they appear publicly. The destination's average
    rating is recalculated after submission. Returns 404 if the destination does not
    exist. Requires authentication.
    """
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    review = Review(
        destination_id=destination_id,
        user_id=current_user.id,
        rating=rating,
        title=title,
        content=content,
        is_approved=False,  # Require moderation
    )
    db.add(review)

    # Update destination rating
    await db.flush()
    rating_stmt = select(func.avg(Review.rating)).where(
        Review.destination_id == destination_id,
        Review.is_approved == True,
    )
    rating_result = await db.execute(rating_stmt)
    avg_rating = rating_result.scalar()
    destination.rating = float(avg_rating) if avg_rating else 0.0
    destination.review_count = (destination.review_count or 0) + 1

    await db.commit()
    await db.refresh(review)

    return review


# ---------------------------------------------------------------------------
# Price endpoints
# ---------------------------------------------------------------------------

@router.get("/{destination_id}/reviews/stats")
async def get_destination_review_stats(
    destination_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get rating distribution and statistics for a destination.

    Returns average rating, total review count, and per-star distribution
    (count and percentage for 5-star through 1-star). Only approved reviews
    are counted. No authentication required.
    """
    from app.services.review_service import ReviewService

    service = ReviewService(db)
    return await service.get_review_stats(destination_id)


@router.post("/{destination_id}/reviews/{review_id}/helpful")
async def mark_review_helpful(
    destination_id: UUID,
    review_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Mark a destination review as helpful.

    Increments the helpful count on the review. A user cannot mark their own
    review as helpful. Returns the updated review. Requires authentication.
    """
    from app.services.review_service import ReviewService

    service = ReviewService(db)
    try:
        review = await service.mark_helpful(current_user.id, review_id)
        return ReviewResponse.model_validate(review)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(e))
    except PermissionError as e:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e))


# ---------------------------------------------------------------------------
# User's own reviews (placed before /{destination_id} dynamic routes)
# ---------------------------------------------------------------------------

# NOTE: This endpoint is registered on a separate mini-router so its path
# (/reviews/my) does not collide with the /destinations/{destination_id} path.
# It is included by main.py via the same prefix.

reviews_router = APIRouter(prefix="/reviews", tags=["reviews"])


@reviews_router.get("/my", response_model=list[ReviewResponse])
async def get_my_reviews(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all reviews written by the current user.

    Returns the user's destination reviews ordered by most recent first.
    Requires authentication.
    """
    from app.services.review_service import ReviewService

    service = ReviewService(db)
    reviews = await service.get_user_reviews(current_user.id)
    return reviews


# ---------------------------------------------------------------------------
# Price endpoints
# ---------------------------------------------------------------------------

@router.get("/{destination_id}/price-history")
async def get_price_history(
    destination_id: UUID,
    days: int = Query(365, ge=1, le=1095),
    db: AsyncSession = Depends(get_db),
):
    """Get historical prices for a destination.

    Returns price data points over the requested number of days. If no real
    price-history rows exist, a synthetic history based on seasonality is
    returned. No authentication required.
    """
    from app.services.price_service import PriceService

    service = PriceService(db)
    try:
        result = await service.get_price_history(destination_id, days=days)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found")
    return result.model_dump()


@router.get("/{destination_id}/price-prediction")
async def get_price_prediction(
    destination_id: UUID,
    date: str = Query(..., description="Target date in YYYY-MM-DD format"),
    db: AsyncSession = Depends(get_db),
):
    """Get a simple price prediction based on seasonality and demand.

    Returns the predicted price, confidence level, and a booking
    recommendation. No authentication required.
    """
    from datetime import datetime as dt, timezone as tz
    from app.services.price_service import PriceService

    try:
        target = dt.fromisoformat(date).replace(tzinfo=tz.utc)
    except (ValueError, TypeError):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid date format. Use YYYY-MM-DD.")

    service = PriceService(db)
    try:
        result = await service.get_price_prediction(destination_id, target)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Destination not found")
    return result.model_dump()


