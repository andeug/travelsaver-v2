"""Gamification: badges, streaks, leaderboard, XP."""
import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc, func

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import UserBadge, SavingsStreak

router = APIRouter(prefix="/gamification", tags=["gamification"])


@router.get("/badges")
async def get_badges(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(UserBadge).where(UserBadge.user_id == current_user.id).order_by(desc(UserBadge.earned_at))
    result = await db.execute(stmt)
    badges = result.scalars().all()
    return {"badges": [{"id": str(b.id), "badge_type": b.badge_type, "earned_at": b.earned_at.isoformat() if b.earned_at else None} for b in badges]}


@router.get("/my-stats")
async def get_my_stats(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(SavingsStreak).where(SavingsStreak.user_id == current_user.id)
    result = await db.execute(stmt)
    streak = result.scalars().first()
    badge_count_stmt = select(func.count()).select_from(UserBadge).where(UserBadge.user_id == current_user.id)
    badge_result = await db.execute(badge_count_stmt)
    badge_count = badge_result.scalar() or 0
    return {
        "streak_weeks": streak.current_streak_weeks if streak else 0,
        "longest_streak": streak.longest_streak if streak else 0,
        "xp_total": streak.xp_total if streak else 0,
        "level": streak.level if streak else "Beginner Traveler",
        "badge_count": badge_count,
    }


@router.get("/leaderboard")
async def get_leaderboard(limit: int = 20, db: AsyncSession = Depends(get_db)):
    stmt = select(SavingsStreak, User.first_name, User.last_name).join(User, SavingsStreak.user_id == User.id).order_by(desc(SavingsStreak.xp_total)).limit(limit)
    result = await db.execute(stmt)
    rows = result.all()
    return {"leaderboard": [{"rank": i+1, "name": f"{r[1]} {r[2]}", "xp": r[0].xp_total, "level": r[0].level, "streak": r[0].current_streak_weeks} for i, r in enumerate(rows)]}
