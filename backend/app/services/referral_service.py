"""Referral system service.

Manages referral code generation, application, reward processing,
statistics, and leaderboard functionality.
"""

import logging
import secrets
import string
import uuid
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_

from app.models.user import User, UserProfile
from app.models.referral import ReferralRecord
from app.models.notification import Notification
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType

logger = logging.getLogger(__name__)

# Reward amounts in KES
REFERRER_REWARD_KES = 500.0
REFEREE_REWARD_KES = 200.0


class ReferralService:
    """Manages the complete referral lifecycle."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Code generation
    # ------------------------------------------------------------------

    async def generate_referral_code(self, user_id: UUID) -> str:
        """Generate a unique referral code for a user if one does not already exist.

        The code is stored on the user's profile and returned.
        """
        profile = await self._get_profile(user_id)

        if profile.referral_code:
            return profile.referral_code

        # Generate a unique code: TS + 6 alphanumeric chars
        for _ in range(10):  # retry loop to avoid collisions
            code = "TS" + "".join(
                secrets.choice(string.ascii_uppercase + string.digits)
                for _ in range(6)
            )
            existing = await self.db.execute(
                select(UserProfile).where(UserProfile.referral_code == code)
            )
            if not existing.scalars().first():
                break
        else:
            # Fallback: use part of user UUID
            code = f"TS{user_id.hex[:6].upper()}"

        profile.referral_code = code
        await self.db.flush()

        logger.info("Referral code generated: user=%s code=%s", user_id, code)
        return code

    # ------------------------------------------------------------------
    # Apply referral
    # ------------------------------------------------------------------

    async def apply_referral(self, new_user_id: UUID, referral_code: str) -> dict:
        """Link a new user (referee) to a referrer via their referral code.

        Returns a summary dict. Raises ValueError on invalid input.
        """
        # Validate the referral code
        referrer_profile = (await self.db.execute(
            select(UserProfile).where(UserProfile.referral_code == referral_code)
        )).scalars().first()

        if not referrer_profile:
            raise ValueError("Invalid referral code")

        referrer_id = referrer_profile.user_id

        if referrer_id == new_user_id:
            raise ValueError("Cannot refer yourself")

        # Check if already referred
        existing = (await self.db.execute(
            select(ReferralRecord).where(ReferralRecord.referee_id == new_user_id)
        )).scalars().first()

        if existing:
            raise ValueError("User has already been referred")

        # Create referral record
        record = ReferralRecord(
            referrer_id=referrer_id,
            referee_id=new_user_id,
            referral_code=referral_code,
            status="pending",
        )
        self.db.add(record)

        # Store referred_by on the referee's profile
        referee_profile = await self._get_profile(new_user_id)
        referee_profile.referred_by = referral_code

        await self.db.flush()

        # Immediately process the reward (registration counts as completion)
        await self.process_referral_reward(referrer_id, new_user_id)

        logger.info(
            "Referral applied: referrer=%s referee=%s code=%s",
            referrer_id, new_user_id, referral_code,
        )

        return {
            "referrer_id": str(referrer_id),
            "referee_id": str(new_user_id),
            "referral_code": referral_code,
            "status": "completed",
            "referrer_reward": REFERRER_REWARD_KES,
            "referee_reward": REFEREE_REWARD_KES,
        }

    # ------------------------------------------------------------------
    # Process rewards
    # ------------------------------------------------------------------

    async def process_referral_reward(
        self, referrer_id: UUID, referee_id: UUID
    ) -> dict:
        """Credit both referrer and referee wallets and send notifications.

        Referrer gets KES 500, referee gets KES 200.
        """
        # Find the referral record
        record = (await self.db.execute(
            select(ReferralRecord).where(
                and_(
                    ReferralRecord.referrer_id == referrer_id,
                    ReferralRecord.referee_id == referee_id,
                )
            )
        )).scalars().first()

        if not record:
            raise ValueError("Referral record not found")

        if record.reward_paid:
            raise ValueError("Referral reward already paid")

        # Credit referrer wallet
        referrer_wallet = await self._get_or_create_wallet(referrer_id)
        referrer_wallet.balance += REFERRER_REWARD_KES
        referrer_wallet.total_deposited += REFERRER_REWARD_KES

        self.db.add(WalletTransaction(
            wallet_id=referrer_wallet.id,
            type=WalletTransactionType.CASHBACK,
            amount=REFERRER_REWARD_KES,
            balance_after=referrer_wallet.balance,
            currency=referrer_wallet.currency,
            description=f"Referral reward: friend signed up with your code",
            reference=f"REF-{record.id.hex[:12].upper()}",
        ))

        # Credit referee wallet
        referee_wallet = await self._get_or_create_wallet(referee_id)
        referee_wallet.balance += REFEREE_REWARD_KES
        referee_wallet.total_deposited += REFEREE_REWARD_KES

        self.db.add(WalletTransaction(
            wallet_id=referee_wallet.id,
            type=WalletTransactionType.CASHBACK,
            amount=REFEREE_REWARD_KES,
            balance_after=referee_wallet.balance,
            currency=referee_wallet.currency,
            description=f"Welcome bonus: signed up with a referral code",
            reference=f"REFB-{record.id.hex[:12].upper()}",
        ))

        # Update referral record
        record.status = "completed"
        record.reward_paid = True
        record.referrer_reward_amount = REFERRER_REWARD_KES
        record.referee_reward_amount = REFEREE_REWARD_KES
        record.completed_at = datetime.now(timezone.utc)

        # Notify referrer
        self.db.add(Notification(
            user_id=referrer_id,
            title="Referral Reward Earned!",
            message=f"Your friend joined TravelSaver! KES {REFERRER_REWARD_KES:,.0f} has been added to your wallet.",
            notification_type="referral_reward",
            action_url="/wallet",
        ))

        # Notify referee
        self.db.add(Notification(
            user_id=referee_id,
            title="Welcome Bonus!",
            message=f"Welcome to TravelSaver! KES {REFEREE_REWARD_KES:,.0f} has been added to your wallet as a signup bonus.",
            notification_type="referral_bonus",
            action_url="/wallet",
        ))

        await self.db.flush()

        logger.info(
            "Referral reward processed: referrer=%s (+%s) referee=%s (+%s)",
            referrer_id, REFERRER_REWARD_KES, referee_id, REFEREE_REWARD_KES,
        )

        return {
            "referrer_reward": REFERRER_REWARD_KES,
            "referee_reward": REFEREE_REWARD_KES,
            "status": "completed",
        }

    # ------------------------------------------------------------------
    # Statistics
    # ------------------------------------------------------------------

    async def get_referral_stats(self, user_id: UUID) -> dict:
        """Return referral statistics for a user."""
        # Total referrals
        total = (await self.db.execute(
            select(func.count(ReferralRecord.id)).where(
                ReferralRecord.referrer_id == user_id
            )
        )).scalar() or 0

        # Successful (completed) referrals
        successful = (await self.db.execute(
            select(func.count(ReferralRecord.id)).where(
                and_(
                    ReferralRecord.referrer_id == user_id,
                    ReferralRecord.status == "completed",
                )
            )
        )).scalar() or 0

        # Pending referrals
        pending = (await self.db.execute(
            select(func.count(ReferralRecord.id)).where(
                and_(
                    ReferralRecord.referrer_id == user_id,
                    ReferralRecord.status == "pending",
                )
            )
        )).scalar() or 0

        # Total earnings
        earnings = (await self.db.execute(
            select(func.coalesce(func.sum(ReferralRecord.referrer_reward_amount), 0.0)).where(
                and_(
                    ReferralRecord.referrer_id == user_id,
                    ReferralRecord.reward_paid == True,
                )
            )
        )).scalar() or 0.0

        # Get user's referral code
        profile = await self._get_profile(user_id)

        return {
            "referral_code": profile.referral_code,
            "total_referrals": total,
            "successful_referrals": successful,
            "pending_referrals": pending,
            "total_earnings": float(earnings),
            "currency": "KES",
        }

    # ------------------------------------------------------------------
    # Leaderboard
    # ------------------------------------------------------------------

    async def get_referral_leaderboard(self, limit: int = 10) -> list[dict]:
        """Return the top referrers ranked by completed referrals."""
        stmt = (
            select(
                ReferralRecord.referrer_id,
                func.count(ReferralRecord.id).label("referral_count"),
                func.coalesce(func.sum(ReferralRecord.referrer_reward_amount), 0.0).label("total_earned"),
            )
            .where(ReferralRecord.status == "completed")
            .group_by(ReferralRecord.referrer_id)
            .order_by(desc("referral_count"))
            .limit(limit)
        )
        rows = (await self.db.execute(stmt)).all()

        leaderboard = []
        for row in rows:
            referrer_id = row[0]
            # Fetch user name
            user = (await self.db.execute(
                select(User).where(User.id == referrer_id)
            )).scalars().first()

            name = user.full_name if user else "Unknown"

            leaderboard.append({
                "rank": len(leaderboard) + 1,
                "user_id": str(referrer_id),
                "name": name,
                "referral_count": row[1],
                "total_earned": float(row[2]),
                "currency": "KES",
            })

        return leaderboard

    # ------------------------------------------------------------------
    # Private helpers
    # ------------------------------------------------------------------

    async def _get_profile(self, user_id: UUID) -> UserProfile:
        stmt = select(UserProfile).where(UserProfile.user_id == user_id)
        profile = (await self.db.execute(stmt)).scalars().first()
        if not profile:
            raise ValueError("User profile not found")
        return profile

    async def _get_or_create_wallet(self, user_id: UUID) -> Wallet:
        stmt = select(Wallet).where(Wallet.user_id == user_id)
        wallet = (await self.db.execute(stmt)).scalars().first()
        if not wallet:
            wallet = Wallet(user_id=user_id)
            self.db.add(wallet)
            await self.db.flush()
        return wallet
