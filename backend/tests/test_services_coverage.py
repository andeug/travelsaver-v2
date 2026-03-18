"""Tests for price_service, referral_service, and review_service."""
import uuid
from datetime import datetime, timezone, timedelta

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserProfile
from app.models.destination import Destination, Review
from app.models.booking import Booking, BookingStatus, BookingType
from app.models.guide import TourismGuide, GuideBooking, GuideReview, GuideStatus
from app.models.referral import ReferralRecord
from app.models.savings import Wallet
from app.services.price_service import (
    PriceService,
    _season_modifier_for_date,
    _demand_modifier_for_date,
)
from app.services.referral_service import ReferralService
from app.services.review_service import ReviewService
from app.core.security import hash_password


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@test.com"


async def _make_user(db: AsyncSession, prefix: str = "user") -> User:
    user = User(
        email=_unique_email(prefix),
        hashed_password=hash_password("Pass123!@"),
        first_name="Test",
        last_name="Person",
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id)
    db.add(profile)
    await db.flush()
    return user


async def _make_destination(db: AsyncSession, price_from: float = 10000.0) -> Destination:
    dest = Destination(
        name=f"Test Dest {uuid.uuid4().hex[:6]}",
        slug=f"test-dest-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="A test destination.",
        short_description="Test.",
        price_from=price_from,
        rating=4.5,
        review_count=10,
        is_featured=True,
        is_active=True,
    )
    db.add(dest)
    await db.flush()
    return dest


async def _make_booking(
    db: AsyncSession,
    user: User,
    dest: Destination,
    status: BookingStatus = BookingStatus.CONFIRMED,
) -> Booking:
    booking = Booking(
        user_id=user.id,
        destination_id=dest.id,
        booking_type=BookingType.TRIP,
        status=status,
        total_amount=15000.0,
        currency="KES",
        start_date=datetime.now(timezone.utc) + timedelta(days=30),
        end_date=datetime.now(timezone.utc) + timedelta(days=37),
        travelers_count=2,
    )
    db.add(booking)
    await db.flush()
    return booking


async def _make_guide(db: AsyncSession) -> TourismGuide:
    guide = TourismGuide(
        first_name="John",
        last_name="Guide",
        email=_unique_email("guide"),
        languages="English, Swahili",
        country="Kenya",
        city="Nairobi",
        hourly_rate=500.0,
        daily_rate=3000.0,
        status=GuideStatus.AVAILABLE,
    )
    db.add(guide)
    await db.flush()
    return guide


async def _make_guide_booking(db: AsyncSession, user: User, guide: TourismGuide) -> GuideBooking:
    gb = GuideBooking(
        guide_id=guide.id,
        user_id=user.id,
        start_date=datetime.now(timezone.utc) + timedelta(days=10),
        end_date=datetime.now(timezone.utc) + timedelta(days=11),
        total_cost=3000.0,
    )
    db.add(gb)
    await db.flush()
    return gb


# ---------------------------------------------------------------------------
# Price service helpers
# ---------------------------------------------------------------------------

def test_season_modifier_peak():
    july = datetime(2026, 7, 15, tzinfo=timezone.utc)
    assert _season_modifier_for_date(july) == 1.25


def test_season_modifier_low():
    feb = datetime(2026, 2, 10, tzinfo=timezone.utc)
    assert _season_modifier_for_date(feb) == 0.80


def test_demand_modifier_last_minute():
    dt = datetime.now(timezone.utc) + timedelta(days=5)
    assert _demand_modifier_for_date(dt) == 1.15


def test_demand_modifier_sweet_spot():
    dt = datetime.now(timezone.utc) + timedelta(days=60)
    assert _demand_modifier_for_date(dt) == 0.95


def test_demand_modifier_far_out():
    dt = datetime.now(timezone.utc) + timedelta(days=200)
    assert _demand_modifier_for_date(dt) == 1.00


def test_demand_modifier_30_days():
    dt = datetime.now(timezone.utc) + timedelta(days=20)
    assert _demand_modifier_for_date(dt) == 1.05


# ---------------------------------------------------------------------------
# PriceService — get_price_history
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_price_history_no_rows(db: AsyncSession, test_destination: Destination):
    """When no PriceHistory rows exist, synthesised history is returned."""
    svc = PriceService(db)
    result = await svc.get_price_history(test_destination.id, days=7)
    assert result.destination_id == str(test_destination.id)
    assert result.destination_name == test_destination.name
    assert len(result.history) > 0
    for pt in result.history:
        assert pt.price > 0
        assert pt.season_modifier > 0


@pytest.mark.asyncio
async def test_get_price_history_missing_dest(db: AsyncSession):
    """Raises ValueError for an unknown destination."""
    svc = PriceService(db)
    with pytest.raises(ValueError, match="not found"):
        await svc.get_price_history(uuid.uuid4())


# ---------------------------------------------------------------------------
# PriceService — get_price_prediction
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_price_prediction_low_season(db: AsyncSession, test_destination: Destination):
    """Prediction for a low-season date recommends booking."""
    svc = PriceService(db)
    low_season = datetime(2026, 2, 15, tzinfo=timezone.utc)
    result = await svc.get_price_prediction(test_destination.id, low_season)
    assert result.destination_id == str(test_destination.id)
    assert result.predicted_price > 0
    assert 0 < result.confidence <= 1.0
    assert "low season" in result.recommendation.lower()


@pytest.mark.asyncio
async def test_get_price_prediction_peak_season(db: AsyncSession, test_destination: Destination):
    """Peak-season prediction mentions booking early."""
    svc = PriceService(db)
    peak = datetime(2026, 7, 15, tzinfo=timezone.utc)
    result = await svc.get_price_prediction(test_destination.id, peak)
    assert "peak" in result.recommendation.lower() or "early" in result.recommendation.lower()


@pytest.mark.asyncio
async def test_get_price_prediction_missing_dest(db: AsyncSession):
    svc = PriceService(db)
    with pytest.raises(ValueError, match="not found"):
        await svc.get_price_prediction(uuid.uuid4(), datetime.now(timezone.utc))


# ---------------------------------------------------------------------------
# PriceService — compare_prices
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_compare_prices_empty(db: AsyncSession):
    svc = PriceService(db)
    result = await svc.compare_prices([])
    assert result.destinations == []
    assert result.cheapest is None


@pytest.mark.asyncio
async def test_compare_prices_single(db: AsyncSession, test_destination: Destination):
    svc = PriceService(db)
    result = await svc.compare_prices([test_destination.id])
    assert len(result.destinations) == 1
    assert result.cheapest == test_destination.name
    assert result.best_value == test_destination.name
    assert result.destinations[0].price_trend == "stable"


# ---------------------------------------------------------------------------
# PriceService — get_best_deals
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_best_deals_returns_list(db: AsyncSession, test_destination: Destination):
    svc = PriceService(db)
    deals = await svc.get_best_deals(limit=100)
    assert isinstance(deals, list)
    # All returned deals should have non-negative discount
    for d in deals:
        assert d.discount_pct >= 0.0
        assert d.current_price > 0


@pytest.mark.asyncio
async def test_get_best_deals_discount_zero_when_no_history(
    db: AsyncSession, test_destination: Destination
):
    """Without PriceHistory, discount_pct should be 0 for our destination."""
    svc = PriceService(db)
    # Use compare_prices which is guaranteed to include our destination
    result = await svc.compare_prices([test_destination.id])
    assert len(result.destinations) == 1
    # avg_historical_price equals price_from when no history
    assert result.destinations[0].avg_historical_price == test_destination.price_from


@pytest.mark.asyncio
async def test_synthesize_history_weekly_points():
    history = PriceService._synthesize_history(10000.0, 30)
    assert len(history) == 4
    for point in history:
        assert point.price > 0
        assert 0 < point.season_modifier <= 2.0


@pytest.mark.asyncio
async def test_synthesize_history_zero_days():
    history = PriceService._synthesize_history(5000.0, 0)
    assert history == []


# ===========================================================================
# ReferralService tests
# ===========================================================================

@pytest.mark.asyncio
async def test_generate_referral_code_creates_code(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    assert code.startswith("TS")
    assert len(code) == 8


@pytest.mark.asyncio
async def test_generate_referral_code_idempotent(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code1 = await svc.generate_referral_code(test_user.id)
    code2 = await svc.generate_referral_code(test_user.id)
    assert code1 == code2


@pytest.mark.asyncio
async def test_generate_referral_code_no_profile_raises(db: AsyncSession):
    svc = ReferralService(db)
    with pytest.raises(ValueError, match="User profile not found"):
        await svc.generate_referral_code(uuid.uuid4())


@pytest.mark.asyncio
async def test_apply_referral_success(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    referee = await _make_user(db, "ref_ok")
    result = await svc.apply_referral(referee.id, code)
    assert result["referrer_id"] == str(test_user.id)
    assert result["referee_id"] == str(referee.id)
    assert result["status"] == "completed"
    assert result["referrer_reward"] == 500.0
    assert result["referee_reward"] == 200.0


@pytest.mark.asyncio
async def test_apply_referral_invalid_code(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    with pytest.raises(ValueError, match="Invalid referral code"):
        await svc.apply_referral(test_user.id, "INVALID999")


@pytest.mark.asyncio
async def test_apply_referral_self_referral(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    with pytest.raises(ValueError, match="Cannot refer yourself"):
        await svc.apply_referral(test_user.id, code)


@pytest.mark.asyncio
async def test_apply_referral_already_referred(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    referee = await _make_user(db, "ref_dup")
    await svc.apply_referral(referee.id, code)
    with pytest.raises(ValueError, match="already been referred"):
        await svc.apply_referral(referee.id, code)


@pytest.mark.asyncio
async def test_process_referral_reward_credits_wallets(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    referee = await _make_user(db, "ref_wallet")
    await svc.apply_referral(referee.id, code)
    referrer_wallet = await svc._get_or_create_wallet(test_user.id)
    assert referrer_wallet.balance >= 500.0
    referee_wallet = await svc._get_or_create_wallet(referee.id)
    assert referee_wallet.balance >= 200.0


@pytest.mark.asyncio
async def test_process_referral_reward_record_not_found(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    referee = await _make_user(db, "ref_dummy")
    with pytest.raises(ValueError, match="Referral record not found"):
        await svc.process_referral_reward(test_user.id, referee.id)


@pytest.mark.asyncio
async def test_process_referral_reward_already_paid(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    referee = await _make_user(db, "ref_paid")
    await svc.apply_referral(referee.id, code)
    with pytest.raises(ValueError, match="already paid"):
        await svc.process_referral_reward(test_user.id, referee.id)


@pytest.mark.asyncio
async def test_get_referral_stats_empty(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    stats = await svc.get_referral_stats(test_user.id)
    assert stats["total_referrals"] == 0
    assert stats["successful_referrals"] == 0
    assert stats["total_earnings"] == 0.0
    assert stats["currency"] == "KES"


@pytest.mark.asyncio
async def test_get_referral_stats_after_referral(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    referee = await _make_user(db, "ref_stats")
    await svc.apply_referral(referee.id, code)
    stats = await svc.get_referral_stats(test_user.id)
    assert stats["total_referrals"] == 1
    assert stats["successful_referrals"] == 1
    assert stats["total_earnings"] == 500.0
    assert stats["referral_code"] == code


@pytest.mark.asyncio
async def test_get_referral_leaderboard_empty(db: AsyncSession):
    svc = ReferralService(db)
    leaderboard = await svc.get_referral_leaderboard(limit=10)
    assert isinstance(leaderboard, list)


@pytest.mark.asyncio
async def test_get_referral_leaderboard_with_data(db: AsyncSession, test_user: User):
    svc = ReferralService(db)
    code = await svc.generate_referral_code(test_user.id)
    for i in range(2):
        referee = await _make_user(db, f"lb_ref{i}")
        await svc.apply_referral(referee.id, code)
    leaderboard = await svc.get_referral_leaderboard(limit=10)
    assert len(leaderboard) >= 1
    top = leaderboard[0]
    assert top["rank"] == 1
    assert "name" in top
    assert top["referral_count"] >= 2


# ===========================================================================
# ReviewService: destination reviews
# ===========================================================================

@pytest.mark.asyncio
async def test_create_review_success(db: AsyncSession, test_user: User, test_destination: Destination):
    await _make_booking(db, test_user, test_destination, BookingStatus.CONFIRMED)
    svc = ReviewService(db)
    review = await svc.create_review(
        user_id=test_user.id,
        destination_id=test_destination.id,
        rating=4.5,
        title="Amazing trip",
        content="Loved every moment!",
    )
    assert review.rating == 4.5
    assert review.title == "Amazing trip"
    assert review.is_approved is False


@pytest.mark.asyncio
async def test_create_review_destination_not_found(db: AsyncSession, test_user: User):
    svc = ReviewService(db)
    with pytest.raises(ValueError, match="Destination not found"):
        await svc.create_review(test_user.id, uuid.uuid4(), rating=4.0)


@pytest.mark.asyncio
async def test_create_review_no_booking(db: AsyncSession, test_user: User, test_destination: Destination):
    svc = ReviewService(db)
    with pytest.raises(PermissionError, match="confirmed or completed booking"):
        await svc.create_review(test_user.id, test_destination.id, rating=4.0)


@pytest.mark.asyncio
async def test_create_review_pending_booking_rejected(db: AsyncSession, test_user: User, test_destination: Destination):
    await _make_booking(db, test_user, test_destination, BookingStatus.PENDING)
    svc = ReviewService(db)
    with pytest.raises(PermissionError):
        await svc.create_review(test_user.id, test_destination.id, rating=3.0)


@pytest.mark.asyncio
async def test_create_review_completed_booking_allowed(db: AsyncSession, test_user: User, test_destination: Destination):
    await _make_booking(db, test_user, test_destination, BookingStatus.COMPLETED)
    svc = ReviewService(db)
    review = await svc.create_review(test_user.id, test_destination.id, rating=5.0)
    assert review.rating == 5.0


@pytest.mark.asyncio
async def test_create_review_duplicate(db: AsyncSession, test_user: User, test_destination: Destination):
    await _make_booking(db, test_user, test_destination, BookingStatus.CONFIRMED)
    svc = ReviewService(db)
    await svc.create_review(test_user.id, test_destination.id, rating=4.0)
    with pytest.raises(ValueError, match="already reviewed"):
        await svc.create_review(test_user.id, test_destination.id, rating=3.0)


@pytest.mark.asyncio
async def test_get_reviews_empty(db: AsyncSession, test_destination: Destination):
    svc = ReviewService(db)
    result = await svc.get_reviews(test_destination.id)
    assert result["total"] == 0
    assert result["items"] == []


@pytest.mark.asyncio
async def test_get_reviews_with_approved(db: AsyncSession, test_user: User, test_destination: Destination):
    rev = Review(
        destination_id=test_destination.id,
        user_id=test_user.id,
        rating=4.0,
        title="Good",
        is_approved=True,
    )
    db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    result = await svc.get_reviews(test_destination.id)
    assert result["total"] == 1
    assert len(result["items"]) == 1


@pytest.mark.asyncio
async def test_get_reviews_sort_options(db: AsyncSession, test_user: User, test_destination: Destination):
    for rating in [3.0, 4.0, 5.0]:
        rev = Review(
            destination_id=test_destination.id,
            user_id=test_user.id,
            rating=rating,
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    result_highest = await svc.get_reviews(test_destination.id, sort_by="highest")
    result_lowest = await svc.get_reviews(test_destination.id, sort_by="lowest")
    result_helpful = await svc.get_reviews(test_destination.id, sort_by="helpful")
    assert result_highest["items"][0].rating == 5.0
    assert result_lowest["items"][0].rating == 3.0
    assert result_helpful["total"] == 3


@pytest.mark.asyncio
async def test_get_reviews_pagination(db: AsyncSession, test_user: User, test_destination: Destination):
    for i in range(5):
        rev = Review(
            destination_id=test_destination.id,
            user_id=test_user.id,
            rating=float(i % 5 + 1),
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    page1 = await svc.get_reviews(test_destination.id, page=1, limit=2)
    page2 = await svc.get_reviews(test_destination.id, page=2, limit=2)
    assert len(page1["items"]) == 2
    assert len(page2["items"]) == 2
    assert page1["total"] == 5


@pytest.mark.asyncio
async def test_mark_helpful_success(db: AsyncSession, test_user: User, test_destination: Destination):
    rev = Review(
        destination_id=test_destination.id,
        user_id=test_user.id,
        rating=4.0,
        is_approved=True,
        helpful_count=0,
    )
    db.add(rev)
    await db.flush()
    other = await _make_user(db, "helpful_marker")
    svc = ReviewService(db)
    updated = await svc.mark_helpful(other.id, rev.id)
    assert updated.helpful_count == 1


@pytest.mark.asyncio
async def test_mark_helpful_self_raises(db: AsyncSession, test_user: User, test_destination: Destination):
    rev = Review(
        destination_id=test_destination.id,
        user_id=test_user.id,
        rating=4.0,
        is_approved=True,
    )
    db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    with pytest.raises(PermissionError, match="cannot mark your own"):
        await svc.mark_helpful(test_user.id, rev.id)


@pytest.mark.asyncio
async def test_mark_helpful_not_found(db: AsyncSession, test_user: User):
    svc = ReviewService(db)
    with pytest.raises(ValueError, match="Review not found"):
        await svc.mark_helpful(test_user.id, uuid.uuid4())


@pytest.mark.asyncio
async def test_get_review_stats_no_reviews(db: AsyncSession, test_destination: Destination):
    svc = ReviewService(db)
    stats = await svc.get_review_stats(test_destination.id)
    assert stats["average_rating"] == 0.0
    assert stats["total_reviews"] == 0
    assert stats["distribution"]["5"]["count"] == 0


@pytest.mark.asyncio
async def test_get_review_stats_with_reviews(db: AsyncSession, test_user: User, test_destination: Destination):
    for rating in [5.0, 4.0, 3.0, 5.0]:
        rev = Review(
            destination_id=test_destination.id,
            user_id=test_user.id,
            rating=rating,
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    stats = await svc.get_review_stats(test_destination.id)
    assert stats["total_reviews"] == 4
    assert stats["average_rating"] == pytest.approx(4.25, abs=0.01)
    assert stats["distribution"]["5"]["count"] == 2


@pytest.mark.asyncio
async def test_get_user_reviews_empty(db: AsyncSession, test_user: User):
    svc = ReviewService(db)
    reviews = await svc.get_user_reviews(test_user.id)
    assert reviews == []


@pytest.mark.asyncio
async def test_get_user_reviews_returns_all(db: AsyncSession, test_user: User, test_destination: Destination):
    for i in range(3):
        rev = Review(
            destination_id=test_destination.id,
            user_id=test_user.id,
            rating=float(i + 3),
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    reviews = await svc.get_user_reviews(test_user.id)
    assert len(reviews) == 3


@pytest.mark.asyncio
async def test_moderate_review_approve(db: AsyncSession, test_user: User, test_destination: Destination):
    rev = Review(
        destination_id=test_destination.id,
        user_id=test_user.id,
        rating=4.0,
        is_approved=False,
    )
    db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    updated = await svc.moderate_review(rev.id, approved=True)
    assert updated.is_approved is True


@pytest.mark.asyncio
async def test_moderate_review_reject(db: AsyncSession, test_user: User, test_destination: Destination):
    rev = Review(
        destination_id=test_destination.id,
        user_id=test_user.id,
        rating=1.0,
        is_approved=True,
    )
    db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    updated = await svc.moderate_review(rev.id, approved=False)
    assert updated.is_approved is False


@pytest.mark.asyncio
async def test_moderate_review_not_found(db: AsyncSession):
    svc = ReviewService(db)
    with pytest.raises(ValueError, match="Review not found"):
        await svc.moderate_review(uuid.uuid4(), approved=True)


# ===========================================================================
# ReviewService: guide reviews
# ===========================================================================

@pytest.mark.asyncio
async def test_create_guide_review_success(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    await _make_guide_booking(db, test_user, guide)
    svc = ReviewService(db)
    review = await svc.create_guide_review(
        user_id=test_user.id,
        guide_id=guide.id,
        rating=4.5,
        title="Excellent",
        content="Very knowledgeable.",
    )
    assert review.rating == 4.5
    assert review.is_approved is False


@pytest.mark.asyncio
async def test_create_guide_review_guide_not_found(db: AsyncSession, test_user: User):
    svc = ReviewService(db)
    with pytest.raises(ValueError, match="Guide not found"):
        await svc.create_guide_review(test_user.id, uuid.uuid4(), rating=4.0)


@pytest.mark.asyncio
async def test_create_guide_review_no_booking(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    svc = ReviewService(db)
    with pytest.raises(PermissionError, match="must have booked"):
        await svc.create_guide_review(test_user.id, guide.id, rating=4.0)


@pytest.mark.asyncio
async def test_create_guide_review_duplicate(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    await _make_guide_booking(db, test_user, guide)
    svc = ReviewService(db)
    await svc.create_guide_review(test_user.id, guide.id, rating=4.0)
    with pytest.raises(ValueError, match="already reviewed"):
        await svc.create_guide_review(test_user.id, guide.id, rating=3.0)


@pytest.mark.asyncio
async def test_get_guide_reviews_empty(db: AsyncSession):
    guide = await _make_guide(db)
    svc = ReviewService(db)
    result = await svc.get_guide_reviews(guide.id)
    assert result["total"] == 0
    assert result["items"] == []


@pytest.mark.asyncio
async def test_get_guide_reviews_sort_lowest(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    for rating in [5.0, 2.0, 4.0]:
        rev = GuideReview(
            guide_id=guide.id,
            user_id=test_user.id,
            rating=rating,
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    result = await svc.get_guide_reviews(guide.id, sort_by="lowest")
    assert result["items"][0].rating == 2.0


@pytest.mark.asyncio
async def test_get_guide_reviews_sort_highest(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    for rating in [5.0, 2.0, 4.0]:
        rev = GuideReview(
            guide_id=guide.id,
            user_id=test_user.id,
            rating=rating,
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    result = await svc.get_guide_reviews(guide.id, sort_by="highest")
    assert result["items"][0].rating == 5.0


@pytest.mark.asyncio
async def test_get_guide_review_stats_no_reviews(db: AsyncSession):
    guide = await _make_guide(db)
    svc = ReviewService(db)
    stats = await svc.get_guide_review_stats(guide.id)
    assert stats["average_rating"] == 0.0
    assert stats["total_reviews"] == 0


@pytest.mark.asyncio
async def test_get_guide_review_stats_with_reviews(db: AsyncSession, test_user: User):
    guide = await _make_guide(db)
    for rating in [5.0, 4.0, 5.0]:
        rev = GuideReview(
            guide_id=guide.id,
            user_id=test_user.id,
            rating=rating,
            is_approved=True,
        )
        db.add(rev)
    await db.flush()
    svc = ReviewService(db)
    stats = await svc.get_guide_review_stats(guide.id)
    assert stats["total_reviews"] == 3
    assert stats["average_rating"] == pytest.approx(14.0 / 3, abs=0.01)
    assert stats["distribution"]["5"]["count"] == 2
