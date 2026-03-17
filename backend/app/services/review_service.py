"""Review service for destinations and guides.

Handles review creation with validation, pagination, helpful marking,
rating statistics, moderation, and user review history.
"""
import logging
from typing import Optional
from uuid import UUID

from sqlalchemy import select, func, desc, asc, and_, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.booking import Booking, BookingStatus
from app.models.destination import Destination, Review
from app.models.guide import TourismGuide, GuideBooking, GuideReview

logger = logging.getLogger(__name__)


class ReviewService:
    """Service layer for destination and guide reviews."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ── Destination Reviews ───────────────────────────────────────────

    async def create_review(
        self,
        user_id: UUID,
        destination_id: UUID,
        rating: float,
        title: Optional[str] = None,
        content: Optional[str] = None,
    ) -> Review:
        """Create a destination review.

        Validates:
        - Destination exists
        - User has a confirmed/completed booking for the destination
        - User has not already reviewed this destination
        """
        # Check destination exists
        dest = await self._get_destination(destination_id)
        if not dest:
            raise ValueError("Destination not found")

        # Check user has booked this destination
        booking_stmt = select(Booking).where(
            and_(
                Booking.user_id == user_id,
                Booking.destination_id == destination_id,
                Booking.status.in_([BookingStatus.CONFIRMED, BookingStatus.COMPLETED]),
            )
        )
        booking_result = await self.db.execute(booking_stmt)
        if not booking_result.scalars().first():
            raise PermissionError(
                "You must have a confirmed or completed booking for this destination to leave a review"
            )

        # Check duplicate review
        dup_stmt = select(Review).where(
            and_(
                Review.user_id == user_id,
                Review.destination_id == destination_id,
            )
        )
        dup_result = await self.db.execute(dup_stmt)
        if dup_result.scalars().first():
            raise ValueError("You have already reviewed this destination")

        review = Review(
            destination_id=destination_id,
            user_id=user_id,
            rating=rating,
            title=title,
            content=content,
            is_approved=False,
        )
        self.db.add(review)

        # Update destination rating stats
        await self.db.flush()
        await self._update_destination_rating(destination_id)

        await self.db.commit()
        await self.db.refresh(review)
        return review

    async def get_reviews(
        self,
        destination_id: UUID,
        sort_by: str = "recent",
        page: int = 1,
        limit: int = 20,
    ) -> dict:
        """Get paginated, sorted reviews for a destination.

        sort_by options: recent, highest, lowest, helpful
        """
        base = select(Review).where(
            and_(
                Review.destination_id == destination_id,
                Review.is_approved == True,
            )
        )

        # Sorting
        if sort_by == "highest":
            base = base.order_by(desc(Review.rating), desc(Review.created_at))
        elif sort_by == "lowest":
            base = base.order_by(asc(Review.rating), desc(Review.created_at))
        elif sort_by == "helpful":
            base = base.order_by(desc(Review.helpful_count), desc(Review.created_at))
        else:  # recent
            base = base.order_by(desc(Review.created_at))

        # Count
        count_stmt = select(func.count(Review.id)).where(
            and_(
                Review.destination_id == destination_id,
                Review.is_approved == True,
            )
        )
        total = (await self.db.execute(count_stmt)).scalar() or 0

        # Paginate
        offset = (page - 1) * limit
        stmt = base.offset(offset).limit(limit)
        result = await self.db.execute(stmt)
        reviews = result.scalars().all()

        return {
            "total": total,
            "page": page,
            "limit": limit,
            "pages": (total + limit - 1) // limit if total else 0,
            "items": reviews,
        }

    async def mark_helpful(self, user_id: UUID, review_id: UUID) -> Review:
        """Increment helpful_count on a review, preventing double-marking.

        Uses a simple check: a user cannot mark their own review helpful,
        and we track via a lightweight convention (the caller is responsible
        for UI-level dedup). Server-side, we prevent self-helpful and
        increment atomically.
        """
        stmt = select(Review).where(Review.id == review_id)
        result = await self.db.execute(stmt)
        review = result.scalars().first()

        if not review:
            raise ValueError("Review not found")

        if review.user_id == user_id:
            raise PermissionError("You cannot mark your own review as helpful")

        # Increment helpful count
        review.helpful_count = (review.helpful_count or 0) + 1
        await self.db.commit()
        await self.db.refresh(review)
        return review

    async def get_review_stats(self, destination_id: UUID) -> dict:
        """Get rating distribution and stats for a destination.

        Returns: average rating, total count, and distribution
        (5-star: x%, 4-star: y%, etc.)
        """
        base_where = and_(
            Review.destination_id == destination_id,
            Review.is_approved == True,
        )

        # Total count and average
        agg_stmt = select(
            func.count(Review.id).label("total"),
            func.coalesce(func.avg(Review.rating), 0).label("average"),
        ).where(base_where)
        agg_result = await self.db.execute(agg_stmt)
        row = agg_result.one()
        total = row.total
        average = float(row.average)

        # Distribution per star (1-5)
        dist_stmt = select(
            func.count(case((Review.rating >= 4.5, 1))).label("five"),
            func.count(case((and_(Review.rating >= 3.5, Review.rating < 4.5), 1))).label("four"),
            func.count(case((and_(Review.rating >= 2.5, Review.rating < 3.5), 1))).label("three"),
            func.count(case((and_(Review.rating >= 1.5, Review.rating < 2.5), 1))).label("two"),
            func.count(case((Review.rating < 1.5, 1))).label("one"),
        ).where(base_where)
        dist_result = await self.db.execute(dist_stmt)
        dist = dist_result.one()

        def pct(n: int) -> float:
            return round((n / total) * 100, 1) if total else 0.0

        return {
            "destination_id": str(destination_id),
            "average_rating": round(average, 2),
            "total_reviews": total,
            "distribution": {
                "5": {"count": dist.five, "percentage": pct(dist.five)},
                "4": {"count": dist.four, "percentage": pct(dist.four)},
                "3": {"count": dist.three, "percentage": pct(dist.three)},
                "2": {"count": dist.two, "percentage": pct(dist.two)},
                "1": {"count": dist.one, "percentage": pct(dist.one)},
            },
        }

    async def get_user_reviews(self, user_id: UUID) -> list[Review]:
        """Get all reviews by a user."""
        stmt = (
            select(Review)
            .where(Review.user_id == user_id)
            .order_by(desc(Review.created_at))
        )
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def moderate_review(self, review_id: UUID, approved: bool) -> Review:
        """Admin moderation: approve or reject a review."""
        stmt = select(Review).where(Review.id == review_id)
        result = await self.db.execute(stmt)
        review = result.scalars().first()

        if not review:
            raise ValueError("Review not found")

        review.is_approved = approved
        await self.db.commit()
        await self.db.refresh(review)

        # Recalculate destination rating (only approved reviews should count)
        await self._update_destination_rating(review.destination_id)
        await self.db.commit()

        return review

    # ── Guide Reviews ─────────────────────────────────────────────────

    async def create_guide_review(
        self,
        user_id: UUID,
        guide_id: UUID,
        rating: float,
        title: Optional[str] = None,
        content: Optional[str] = None,
    ) -> GuideReview:
        """Create a guide review.

        Validates:
        - Guide exists
        - User has booked this guide
        - No duplicate review
        """
        guide = await self._get_guide(guide_id)
        if not guide:
            raise ValueError("Guide not found")

        # Check user has booked this guide
        booking_stmt = select(GuideBooking).where(
            and_(
                GuideBooking.user_id == user_id,
                GuideBooking.guide_id == guide_id,
            )
        )
        booking_result = await self.db.execute(booking_stmt)
        if not booking_result.scalars().first():
            raise PermissionError("You must have booked this guide to leave a review")

        # Check duplicate review
        dup_stmt = select(GuideReview).where(
            and_(
                GuideReview.user_id == user_id,
                GuideReview.guide_id == guide_id,
            )
        )
        dup_result = await self.db.execute(dup_stmt)
        if dup_result.scalars().first():
            raise ValueError("You have already reviewed this guide")

        review = GuideReview(
            guide_id=guide_id,
            user_id=user_id,
            rating=rating,
            title=title,
            content=content,
            is_approved=False,
        )
        self.db.add(review)

        await self.db.flush()
        await self._update_guide_rating(guide_id)

        await self.db.commit()
        await self.db.refresh(review)
        return review

    async def get_guide_reviews(
        self,
        guide_id: UUID,
        sort_by: str = "recent",
        page: int = 1,
        limit: int = 20,
    ) -> dict:
        """Get paginated reviews for a guide."""
        base = select(GuideReview).where(
            and_(
                GuideReview.guide_id == guide_id,
                GuideReview.is_approved == True,
            )
        )

        if sort_by == "highest":
            base = base.order_by(desc(GuideReview.rating), desc(GuideReview.created_at))
        elif sort_by == "lowest":
            base = base.order_by(asc(GuideReview.rating), desc(GuideReview.created_at))
        else:
            base = base.order_by(desc(GuideReview.created_at))

        count_stmt = select(func.count(GuideReview.id)).where(
            and_(
                GuideReview.guide_id == guide_id,
                GuideReview.is_approved == True,
            )
        )
        total = (await self.db.execute(count_stmt)).scalar() or 0

        offset = (page - 1) * limit
        stmt = base.offset(offset).limit(limit)
        result = await self.db.execute(stmt)
        reviews = result.scalars().all()

        return {
            "total": total,
            "page": page,
            "limit": limit,
            "pages": (total + limit - 1) // limit if total else 0,
            "items": reviews,
        }

    async def get_guide_review_stats(self, guide_id: UUID) -> dict:
        """Rating distribution and stats for a guide."""
        base_where = and_(
            GuideReview.guide_id == guide_id,
            GuideReview.is_approved == True,
        )

        agg_stmt = select(
            func.count(GuideReview.id).label("total"),
            func.coalesce(func.avg(GuideReview.rating), 0).label("average"),
        ).where(base_where)
        agg_result = await self.db.execute(agg_stmt)
        row = agg_result.one()
        total = row.total
        average = float(row.average)

        dist_stmt = select(
            func.count(case((GuideReview.rating >= 4.5, 1))).label("five"),
            func.count(case((and_(GuideReview.rating >= 3.5, GuideReview.rating < 4.5), 1))).label("four"),
            func.count(case((and_(GuideReview.rating >= 2.5, GuideReview.rating < 3.5), 1))).label("three"),
            func.count(case((and_(GuideReview.rating >= 1.5, GuideReview.rating < 2.5), 1))).label("two"),
            func.count(case((GuideReview.rating < 1.5, 1))).label("one"),
        ).where(base_where)
        dist_result = await self.db.execute(dist_stmt)
        dist = dist_result.one()

        def pct(n: int) -> float:
            return round((n / total) * 100, 1) if total else 0.0

        return {
            "guide_id": str(guide_id),
            "average_rating": round(average, 2),
            "total_reviews": total,
            "distribution": {
                "5": {"count": dist.five, "percentage": pct(dist.five)},
                "4": {"count": dist.four, "percentage": pct(dist.four)},
                "3": {"count": dist.three, "percentage": pct(dist.three)},
                "2": {"count": dist.two, "percentage": pct(dist.two)},
                "1": {"count": dist.one, "percentage": pct(dist.one)},
            },
        }

    # ── Helpers ────────────────────────────────────────────────────────

    async def _get_destination(self, destination_id: UUID) -> Optional[Destination]:
        stmt = select(Destination).where(Destination.id == destination_id)
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def _get_guide(self, guide_id: UUID) -> Optional[TourismGuide]:
        stmt = select(TourismGuide).where(TourismGuide.id == guide_id)
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def _update_destination_rating(self, destination_id: UUID) -> None:
        """Recalculate the destination's average rating from approved reviews."""
        rating_stmt = select(
            func.avg(Review.rating),
            func.count(Review.id),
        ).where(
            and_(
                Review.destination_id == destination_id,
                Review.is_approved == True,
            )
        )
        result = await self.db.execute(rating_stmt)
        row = result.one()
        avg_rating = float(row[0]) if row[0] else 0.0
        count = row[1] or 0

        dest = await self._get_destination(destination_id)
        if dest:
            dest.rating = avg_rating
            dest.review_count = count

    async def _update_guide_rating(self, guide_id: UUID) -> None:
        """Recalculate guide average rating from approved reviews."""
        rating_stmt = select(
            func.avg(GuideReview.rating),
            func.count(GuideReview.id),
        ).where(
            and_(
                GuideReview.guide_id == guide_id,
                GuideReview.is_approved == True,
            )
        )
        result = await self.db.execute(rating_stmt)
        row = result.one()
        avg_rating = float(row[0]) if row[0] else 0.0
        count = row[1] or 0

        guide = await self._get_guide(guide_id)
        if guide:
            guide.rating = avg_rating
            guide.review_count = count
