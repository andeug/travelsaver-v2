"""Price comparison, history, prediction, and deals service for destinations."""

import logging
import math
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy import select, func, desc, asc
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class PricePoint(BaseModel):
    date: str
    price: float
    season_modifier: float
    demand_modifier: float


class PriceHistoryResponse(BaseModel):
    destination_id: str
    destination_name: str
    currency: str
    history: list[PricePoint]


class PricePrediction(BaseModel):
    destination_id: str
    destination_name: str
    predicted_date: str
    predicted_price: float
    confidence: float
    base_price: float
    season_modifier: float
    demand_modifier: float
    recommendation: str


class PriceComparison(BaseModel):
    destination_id: str
    name: str
    country: str
    continent: str
    current_price: float
    currency: str
    rating: float
    avg_historical_price: float
    price_trend: str  # "rising", "falling", "stable"
    best_season: Optional[str]


class PriceCompareResponse(BaseModel):
    destinations: list[PriceComparison]
    cheapest: Optional[str] = None
    best_value: Optional[str] = None


class DealDestination(BaseModel):
    destination_id: str
    name: str
    country: str
    current_price: float
    avg_price: float
    discount_pct: float
    currency: str
    rating: float
    is_featured: bool


# ---------------------------------------------------------------------------
# Seasonality helpers
# ---------------------------------------------------------------------------

# Northern hemisphere seasonality multipliers keyed by month (1-12).
# Peak summer/holiday months cost more; shoulder seasons are cheaper.
_SEASON_MODIFIERS: dict[int, float] = {
    1: 0.85,   # January – post-holiday dip
    2: 0.80,   # February – low season
    3: 0.90,   # March – shoulder
    4: 0.95,   # April – Easter bump
    5: 1.00,   # May – shoulder high
    6: 1.15,   # June – peak starts
    7: 1.25,   # July – peak
    8: 1.20,   # August – peak
    9: 1.00,   # September – shoulder
    10: 0.90,  # October – low starts
    11: 0.85,  # November – low
    12: 1.10,  # December – holiday peak
}


def _season_modifier_for_date(dt: datetime) -> float:
    return _SEASON_MODIFIERS.get(dt.month, 1.0)


def _demand_modifier_for_date(dt: datetime) -> float:
    """Simple demand modifier based on how far out the date is."""
    days_out = (dt - datetime.now(timezone.utc)).days
    if days_out < 14:
        return 1.15  # last-minute premium
    elif days_out < 30:
        return 1.05
    elif days_out < 90:
        return 0.95  # sweet spot
    else:
        return 1.00


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class PriceService:
    """Destination price analytics: history, predictions, comparisons, deals."""

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # 1. Price history
    # ------------------------------------------------------------------

    async def get_price_history(
        self,
        destination_id: UUID,
        *,
        days: int = 365,
    ) -> PriceHistoryResponse:
        """Return historical prices for a destination."""
        from app.models.destination import Destination
        from app.models.enterprise import PriceHistory

        # Fetch destination
        dest = (
            await self.db.execute(
                select(Destination).where(Destination.id == destination_id)
            )
        ).scalars().first()

        if not dest:
            raise ValueError("Destination not found")

        cutoff = datetime.now(timezone.utc) - timedelta(days=days)
        stmt = (
            select(PriceHistory)
            .where(PriceHistory.destination_id == destination_id)
            .where(PriceHistory.date >= cutoff)
            .order_by(asc(PriceHistory.date))
        )
        rows = (await self.db.execute(stmt)).scalars().all()

        # If no history rows exist, synthesize from current price
        if not rows:
            history = self._synthesize_history(dest.price_from, days)
        else:
            history = [
                PricePoint(
                    date=row.date.strftime("%Y-%m-%d"),
                    price=row.price,
                    season_modifier=row.season_modifier,
                    demand_modifier=row.demand_modifier,
                )
                for row in rows
            ]

        return PriceHistoryResponse(
            destination_id=str(destination_id),
            destination_name=dest.name,
            currency=dest.currency,
            history=history,
        )

    # ------------------------------------------------------------------
    # 2. Price prediction
    # ------------------------------------------------------------------

    async def get_price_prediction(
        self,
        destination_id: UUID,
        target_date: datetime,
    ) -> PricePrediction:
        """Simple prediction based on base price and seasonality."""
        from app.models.destination import Destination
        from app.models.enterprise import PriceHistory

        dest = (
            await self.db.execute(
                select(Destination).where(Destination.id == destination_id)
            )
        ).scalars().first()

        if not dest:
            raise ValueError("Destination not found")

        base_price = dest.price_from
        season_mod = _season_modifier_for_date(target_date)
        demand_mod = _demand_modifier_for_date(target_date)

        # Refine base price using historical average if available
        avg_stmt = (
            select(func.avg(PriceHistory.price))
            .where(PriceHistory.destination_id == destination_id)
        )
        avg_hist = (await self.db.execute(avg_stmt)).scalar()
        if avg_hist:
            base_price = (base_price + float(avg_hist)) / 2.0

        predicted = round(base_price * season_mod * demand_mod, 2)

        # Confidence decays with distance
        days_out = abs((target_date - datetime.now(timezone.utc)).days)
        confidence = max(0.3, round(1.0 - (days_out / 365) * 0.5, 2))

        # Recommendation
        if season_mod < 0.90:
            recommendation = "Great time to book — low season pricing expected."
        elif season_mod > 1.10:
            recommendation = "Peak season — consider booking early for better rates."
        else:
            recommendation = "Moderate pricing expected — reasonable time to book."

        return PricePrediction(
            destination_id=str(destination_id),
            destination_name=dest.name,
            predicted_date=target_date.strftime("%Y-%m-%d"),
            predicted_price=predicted,
            confidence=confidence,
            base_price=dest.price_from,
            season_modifier=season_mod,
            demand_modifier=demand_mod,
            recommendation=recommendation,
        )

    # ------------------------------------------------------------------
    # 3. Compare prices
    # ------------------------------------------------------------------

    async def compare_prices(
        self,
        destination_ids: list[UUID],
    ) -> PriceCompareResponse:
        """Compare prices across multiple destinations."""
        from app.models.destination import Destination
        from app.models.enterprise import PriceHistory

        if not destination_ids:
            return PriceCompareResponse(destinations=[])

        stmt = select(Destination).where(Destination.id.in_(destination_ids))
        dests = (await self.db.execute(stmt)).scalars().all()

        comparisons: list[PriceComparison] = []
        for dest in dests:
            # Get average historical price
            avg_stmt = (
                select(func.avg(PriceHistory.price))
                .where(PriceHistory.destination_id == dest.id)
            )
            avg_price = (await self.db.execute(avg_stmt)).scalar()
            avg_hist = float(avg_price) if avg_price else dest.price_from

            # Determine trend from recent prices
            recent_stmt = (
                select(PriceHistory.price)
                .where(PriceHistory.destination_id == dest.id)
                .order_by(desc(PriceHistory.date))
                .limit(5)
            )
            recent = [r[0] for r in (await self.db.execute(recent_stmt)).all()]

            if len(recent) >= 2:
                if recent[0] > recent[-1] * 1.05:
                    trend = "rising"
                elif recent[0] < recent[-1] * 0.95:
                    trend = "falling"
                else:
                    trend = "stable"
            else:
                trend = "stable"

            comparisons.append(PriceComparison(
                destination_id=str(dest.id),
                name=dest.name,
                country=dest.country,
                continent=dest.continent,
                current_price=dest.price_from,
                currency=dest.currency,
                rating=dest.rating,
                avg_historical_price=round(avg_hist, 2),
                price_trend=trend,
                best_season=dest.best_season,
            ))

        # Determine cheapest and best value
        cheapest = min(comparisons, key=lambda c: c.current_price) if comparisons else None
        best_value = max(
            comparisons,
            key=lambda c: (c.rating or 0) / max(c.current_price, 1),
        ) if comparisons else None

        return PriceCompareResponse(
            destinations=comparisons,
            cheapest=cheapest.name if cheapest else None,
            best_value=best_value.name if best_value else None,
        )

    # ------------------------------------------------------------------
    # 4. Best deals
    # ------------------------------------------------------------------

    async def get_best_deals(self, *, limit: int = 10) -> list[DealDestination]:
        """Destinations with biggest discounts vs. their historical average."""
        from app.models.destination import Destination
        from app.models.enterprise import PriceHistory

        # Get all active destinations
        stmt = (
            select(Destination)
            .where(Destination.is_active == True)  # noqa: E712
            .order_by(desc(Destination.popularity_score))
            .limit(100)  # pool
        )
        dests = (await self.db.execute(stmt)).scalars().all()

        deals: list[DealDestination] = []
        for dest in dests:
            avg_stmt = (
                select(func.avg(PriceHistory.price))
                .where(PriceHistory.destination_id == dest.id)
            )
            avg_price = (await self.db.execute(avg_stmt)).scalar()
            avg_hist = float(avg_price) if avg_price else dest.price_from

            # Calculate discount percentage
            if avg_hist > 0 and dest.price_from < avg_hist:
                discount = round(((avg_hist - dest.price_from) / avg_hist) * 100, 1)
            else:
                # No historical data or current price is not below average:
                # still include featured destinations with a 0% discount
                discount = 0.0

            deals.append(DealDestination(
                destination_id=str(dest.id),
                name=dest.name,
                country=dest.country,
                current_price=dest.price_from,
                avg_price=round(avg_hist, 2),
                discount_pct=discount,
                currency=dest.currency,
                rating=dest.rating,
                is_featured=dest.is_featured,
            ))

        # Sort by discount descending, then by rating
        deals.sort(key=lambda d: (-d.discount_pct, -d.rating))
        return deals[:limit]

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _synthesize_history(base_price: float, days: int) -> list[PricePoint]:
        """Generate synthetic price history when no real data exists."""
        history: list[PricePoint] = []
        now = datetime.now(timezone.utc)
        # Generate one data point per week
        weeks = days // 7
        for w in range(weeks, 0, -1):
            dt = now - timedelta(weeks=w)
            sm = _season_modifier_for_date(dt)
            dm = 1.0 + math.sin(w / 6.0) * 0.05  # gentle oscillation
            price = round(base_price * sm * dm, 2)
            history.append(PricePoint(
                date=dt.strftime("%Y-%m-%d"),
                price=price,
                season_modifier=round(sm, 3),
                demand_modifier=round(dm, 3),
            ))
        return history
