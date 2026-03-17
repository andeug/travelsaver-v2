"""Loyalty points and achievements service.

Manages tier upgrades, points history, achievement badges, milestone
bonus awards, and booking streak tracking.
"""

import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, extract

from app.models.user import User, UserProfile
from app.models.booking import Booking, BookingStatus
from app.models.enterprise import UserBadge
from app.models.reward import Tier
from app.models.notification import Notification

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# Achievement types
# ---------------------------------------------------------------------------

class AchievementType:
    FIRST_BOOKING = "FIRST_BOOKING"
    FIRST_SAVINGS_GOAL = "FIRST_SAVINGS_GOAL"
    FIVE_STAR_REVIEWER = "FIVE_STAR_REVIEWER"
    COMMUNITY_CONTRIBUTOR = "COMMUNITY_CONTRIBUTOR"
    REFERRAL_CHAMPION = "REFERRAL_CHAMPION"
    BUDGET_MASTER = "BUDGET_MASTER"


ACHIEVEMENT_METADATA = {
    AchievementType.FIRST_BOOKING: {
        "title": "First Voyage",
        "description": "Completed your first booking on TravelSaver.",
        "icon": "airplane",
        "points": 500,
    },
    AchievementType.FIRST_SAVINGS_GOAL: {
        "title": "Goal Setter",
        "description": "Reached your first savings goal.",
        "icon": "target",
        "points": 300,
    },
    AchievementType.FIVE_STAR_REVIEWER: {
        "title": "Top Critic",
        "description": "Left a 5-star review on a destination.",
        "icon": "star",
        "points": 200,
    },
    AchievementType.COMMUNITY_CONTRIBUTOR: {
        "title": "Community Voice",
        "description": "Made your first community post.",
        "icon": "people",
        "points": 150,
    },
    AchievementType.REFERRAL_CHAMPION: {
        "title": "Referral Champion",
        "description": "Successfully referred 5 or more friends.",
        "icon": "gift",
        "points": 1000,
    },
    AchievementType.BUDGET_MASTER: {
        "title": "Budget Master",
        "description": "Stayed within budget on 3 consecutive trips.",
        "icon": "wallet",
        "points": 500,
    },
}


# ---------------------------------------------------------------------------
# Tier thresholds (cumulative points)
# ---------------------------------------------------------------------------

TIER_THRESHOLDS = {
    "bronze": 0,
    "silver": 5000,
    "gold": 15000,
    "platinum": 50000,
    "diamond": 100000,
}

# Milestone booking bonuses
BOOKING_MILESTONES = {
    1: 500,    # First booking
    5: 1000,   # 5th booking
    10: 2000,  # 10th booking
}


class LoyaltyService:
    """Manages loyalty points, tier upgrades, and achievement badges."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Tier management
    # ------------------------------------------------------------------

    async def check_tier_upgrade(self, user_id: UUID) -> dict:
        """Check if the user qualifies for a tier upgrade based on points.

        Automatically upgrades the tier and sends a notification if eligible.
        Returns the current tier info.
        """
        profile = await self._get_profile(user_id)
        points = profile.points_balance
        current_tier = profile.tier or "bronze"

        # Determine the highest tier the user qualifies for
        new_tier = "bronze"
        for tier_name, threshold in sorted(
            TIER_THRESHOLDS.items(), key=lambda x: x[1], reverse=True
        ):
            if points >= threshold:
                new_tier = tier_name
                break

        upgraded = False
        if new_tier != current_tier:
            old_tier = current_tier
            profile.tier = new_tier
            upgraded = True
            await self.db.flush()

            # Send notification
            self.db.add(Notification(
                user_id=user_id,
                title="Tier Upgrade!",
                message=(
                    f"Congratulations! You have been upgraded from "
                    f"{old_tier.title()} to {new_tier.title()} tier. "
                    f"Enjoy your new benefits!"
                ),
                notification_type="tier_upgrade",
                action_url="/rewards",
            ))
            await self.db.flush()

            logger.info(
                "Tier upgrade: user=%s %s -> %s (points=%d)",
                user_id, old_tier, new_tier, points,
            )

        return {
            "user_id": str(user_id),
            "current_tier": new_tier,
            "points_balance": points,
            "upgraded": upgraded,
            "next_tier": self._get_next_tier(new_tier),
            "points_to_next_tier": self._points_to_next_tier(new_tier, points),
        }

    # ------------------------------------------------------------------
    # Points history
    # ------------------------------------------------------------------

    async def get_points_history(
        self, user_id: UUID, *, skip: int = 0, limit: int = 20
    ) -> dict:
        """Return a list of points earned/spent with reasons.

        Points events are derived from:
        - Booking completions (points_earned on Booking)
        - Achievement badges (points stored in metadata)
        - Tier upgrades (informational)
        """
        entries: list[dict] = []

        # Booking points
        booking_stmt = (
            select(Booking)
            .where(
                and_(
                    Booking.user_id == user_id,
                    Booking.points_earned > 0,
                )
            )
            .order_by(desc(Booking.created_at))
        )
        bookings = (await self.db.execute(booking_stmt)).scalars().all()
        for b in bookings:
            entries.append({
                "type": "earned",
                "points": b.points_earned,
                "reason": f"Booking {b.booking_reference or 'N/A'}",
                "source": "booking",
                "date": (b.confirmed_at or b.created_at).isoformat()
                if (b.confirmed_at or b.created_at)
                else None,
            })

        # Badge points
        badge_stmt = (
            select(UserBadge)
            .where(UserBadge.user_id == user_id)
            .order_by(desc(UserBadge.earned_at))
        )
        badges = (await self.db.execute(badge_stmt)).scalars().all()
        for badge in badges:
            meta = ACHIEVEMENT_METADATA.get(badge.badge_type, {})
            entries.append({
                "type": "earned",
                "points": meta.get("points", 0),
                "reason": f"Achievement: {meta.get('title', badge.badge_type)}",
                "source": "achievement",
                "date": badge.earned_at.isoformat() if badge.earned_at else None,
            })

        # Sort by date descending
        entries.sort(key=lambda e: e.get("date") or "", reverse=True)

        total = len(entries)
        paginated = entries[skip: skip + limit]

        profile = await self._get_profile(user_id)

        return {
            "user_id": str(user_id),
            "points_balance": profile.points_balance,
            "tier": profile.tier,
            "total": total,
            "skip": skip,
            "limit": limit,
            "items": paginated,
        }

    # ------------------------------------------------------------------
    # Achievements
    # ------------------------------------------------------------------

    async def award_achievement(
        self, user_id: UUID, achievement_type: str
    ) -> Optional[dict]:
        """Award a badge to the user if they have not already earned it.

        Also credits the associated bonus points and checks for tier upgrade.
        Returns the badge info or None if already earned.
        """
        if achievement_type not in ACHIEVEMENT_METADATA:
            raise ValueError(f"Unknown achievement type: {achievement_type}")

        # Check if already earned
        existing = (await self.db.execute(
            select(UserBadge).where(
                and_(
                    UserBadge.user_id == user_id,
                    UserBadge.badge_type == achievement_type,
                )
            )
        )).scalars().first()

        if existing:
            return None  # Already earned

        meta = ACHIEVEMENT_METADATA[achievement_type]

        # Create badge
        badge = UserBadge(
            user_id=user_id,
            badge_type=achievement_type,
            metadata_json=f'{{"title": "{meta["title"]}", "points": {meta["points"]}}}',
        )
        self.db.add(badge)

        # Credit bonus points
        profile = await self._get_profile(user_id)
        profile.points_balance += meta["points"]

        # Notification
        self.db.add(Notification(
            user_id=user_id,
            title=f"Achievement Unlocked: {meta['title']}!",
            message=f"{meta['description']} You earned {meta['points']} bonus points!",
            notification_type="achievement",
            action_url="/rewards/achievements",
        ))

        await self.db.flush()

        # Check if this triggers a tier upgrade
        await self.check_tier_upgrade(user_id)

        logger.info(
            "Achievement awarded: user=%s type=%s points=%d",
            user_id, achievement_type, meta["points"],
        )

        return {
            "badge_type": achievement_type,
            "title": meta["title"],
            "description": meta["description"],
            "points_awarded": meta["points"],
            "icon": meta["icon"],
        }

    # ------------------------------------------------------------------
    # Booking milestone & streak bonuses
    # ------------------------------------------------------------------

    async def award_booking_bonus(self, user_id: UUID) -> dict:
        """Check and award milestone bonuses after a booking is confirmed.

        Milestones: 1st booking (500 pts), 5th (1000 pts), 10th (2000 pts).
        Streak: consecutive monthly bookings get 2x points on the booking.

        Returns a dict describing any bonuses awarded.
        """
        bonuses: list[dict] = []

        # Count completed/confirmed bookings
        count = (await self.db.execute(
            select(func.count(Booking.id)).where(
                and_(
                    Booking.user_id == user_id,
                    Booking.status.in_([
                        BookingStatus.CONFIRMED,
                        BookingStatus.COMPLETED,
                    ]),
                )
            )
        )).scalar() or 0

        profile = await self._get_profile(user_id)

        # Milestone bonuses
        if count in BOOKING_MILESTONES:
            bonus_pts = BOOKING_MILESTONES[count]
            profile.points_balance += bonus_pts
            bonuses.append({
                "type": "milestone",
                "booking_number": count,
                "points": bonus_pts,
                "message": f"Milestone bonus for booking #{count}!",
            })

            # Award FIRST_BOOKING achievement if applicable
            if count == 1:
                await self.award_achievement(user_id, AchievementType.FIRST_BOOKING)

            self.db.add(Notification(
                user_id=user_id,
                title=f"Booking Milestone: #{count}!",
                message=f"You earned {bonus_pts} bonus points for your {self._ordinal(count)} booking!",
                notification_type="milestone_bonus",
                action_url="/rewards",
            ))

        # Streak bonus: check if user has bookings in consecutive months
        streak_multiplier = await self._calculate_streak_multiplier(user_id)
        if streak_multiplier > 1:
            bonuses.append({
                "type": "streak",
                "multiplier": streak_multiplier,
                "message": f"Streak bonus! {streak_multiplier}x points multiplier active.",
            })

        await self.db.flush()

        # Check tier upgrade
        await self.check_tier_upgrade(user_id)

        return {
            "user_id": str(user_id),
            "booking_count": count,
            "bonuses": bonuses,
            "points_balance": profile.points_balance,
            "tier": profile.tier,
        }

    async def get_streak_info(self, user_id: UUID) -> dict:
        """Return the user's current booking streak information."""
        streak_months = await self._get_consecutive_booking_months(user_id)
        multiplier = 2 if streak_months >= 2 else 1

        return {
            "user_id": str(user_id),
            "consecutive_months": streak_months,
            "points_multiplier": multiplier,
            "is_streak_active": streak_months >= 2,
        }

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    async def _get_profile(self, user_id: UUID) -> UserProfile:
        stmt = select(UserProfile).where(UserProfile.user_id == user_id)
        profile = (await self.db.execute(stmt)).scalars().first()
        if not profile:
            raise ValueError("User profile not found")
        return profile

    def _get_next_tier(self, current_tier: str) -> Optional[str]:
        tiers = list(TIER_THRESHOLDS.keys())
        try:
            idx = tiers.index(current_tier)
            if idx + 1 < len(tiers):
                return tiers[idx + 1]
        except ValueError:
            pass
        return None

    def _points_to_next_tier(self, current_tier: str, current_points: int) -> Optional[int]:
        next_tier = self._get_next_tier(current_tier)
        if next_tier is None:
            return None
        return max(0, TIER_THRESHOLDS[next_tier] - current_points)

    async def _calculate_streak_multiplier(self, user_id: UUID) -> int:
        """Return 2 if the user has bookings in at least 2 consecutive months, else 1."""
        months = await self._get_consecutive_booking_months(user_id)
        return 2 if months >= 2 else 1

    async def _get_consecutive_booking_months(self, user_id: UUID) -> int:
        """Count how many consecutive months (ending with the current month)
        the user has had at least one confirmed/completed booking."""
        now = datetime.now(timezone.utc)
        streak = 0

        for months_ago in range(12):  # Look back up to 12 months
            year = now.year
            month = now.month - months_ago
            while month <= 0:
                month += 12
                year -= 1

            count = (await self.db.execute(
                select(func.count(Booking.id)).where(
                    and_(
                        Booking.user_id == user_id,
                        Booking.status.in_([
                            BookingStatus.CONFIRMED,
                            BookingStatus.COMPLETED,
                        ]),
                        extract("year", Booking.created_at) == year,
                        extract("month", Booking.created_at) == month,
                    )
                )
            )).scalar() or 0

            if count > 0:
                streak += 1
            else:
                break

        return streak

    @staticmethod
    def _ordinal(n: int) -> str:
        if 11 <= (n % 100) <= 13:
            suffix = "th"
        else:
            suffix = {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th")
        return f"{n}{suffix}"
