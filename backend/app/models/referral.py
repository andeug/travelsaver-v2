"""Referral tracking model for the referral reward system."""
import uuid
from datetime import datetime, timezone
from sqlalchemy import String, Float, DateTime, ForeignKey, Boolean, Integer
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID

from app.core.database import Base


class ReferralRecord(Base):
    """Tracks individual referral relationships and their reward status.

    The existing ``Referral`` model in enterprise.py tracks invite-style
    referrals by email. This model tracks the full lifecycle once a referee
    actually registers and completes qualifying actions.
    """
    __tablename__ = "referral_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    referrer_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    referee_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    referral_code: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending / completed / expired
    reward_paid: Mapped[bool] = mapped_column(Boolean, default=False)
    referrer_reward_amount: Mapped[float] = mapped_column(Float, default=0.0)
    referee_reward_amount: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
