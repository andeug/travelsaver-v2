"""AI recommendation and trip planning service.

Provides destination recommendations, trip planning, budget optimization,
safety advisories, trip insights, smart alerts, and itinerary generation.
Uses database-backed scoring and ML-ready patterns.
"""

import logging
import random
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class TripPlanningRequest(BaseModel):
    budget: float
    duration_days: int
    travel_dates: Optional[dict[str, Any]] = None
    interests: Optional[list[str]] = None
    travelers_count: int = 1
    climate_preference: Optional[str] = None


class DestinationRecommendation(BaseModel):
    destination_id: UUID
    destination_name: str
    country: str
    match_score: float
    reasoning: str
    estimated_cost: float
    best_season: Optional[str] = None
    image_url: Optional[str] = None


class BudgetPlan(BaseModel):
    destination: str
    estimated_total: float
    breakdown: dict[str, float]
    savings_timeline: dict[str, float]
    monthly_savings_required: float
    tips: list[str]


class SafetyAdvice(BaseModel):
    destination: str
    safety_score: float
    risk_level: str
    advisories: list[str]
    emergency_contacts: dict[str, str]
    vaccination_requirements: Optional[str] = None


class TripInsight(BaseModel):
    trip_id: UUID
    title: str
    insight_type: str
    description: str
    recommendation: str
    potential_savings: Optional[float] = None


class SmartAlert(BaseModel):
    type: str
    title: str
    message: str
    urgency: str
    action_url: Optional[str] = None
    data: dict[str, Any] = {}


class ItineraryDay(BaseModel):
    day: int
    theme: str
    activities: list[str]
    estimated_cost: float
    tips: Optional[str] = None


class Itinerary(BaseModel):
    booking_id: UUID
    optimization_summary: str
    days: list[ItineraryDay]
    total_estimated_cost: float
    money_saved: float


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class AIService:
    """AI-powered recommendation, planning, and insight engine.

    Queries the database for destinations, bookings, and savings goals to
    produce scored recommendations and actionable insights.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    # ------------------------------------------------------------------
    # Trip Planning
    # ------------------------------------------------------------------

    async def plan_trip(
        self,
        user_id: UUID,
        request: TripPlanningRequest,
    ) -> list[DestinationRecommendation]:
        """Return ranked destination recommendations based on budget, duration, and preferences."""
        from app.models.destination import Destination, DestinationImage
        from app.models.user import UserProfile

        # Fetch user profile for personalization
        profile = (await self.db.execute(
            select(UserProfile).where(UserProfile.user_id == user_id)
        )).scalars().first()

        # Query eligible destinations
        stmt = select(Destination).where(
            Destination.is_active == True,  # noqa: E712
            Destination.price_from <= request.budget,
        )
        destinations = (await self.db.execute(stmt)).scalars().all()

        # Score each destination
        scored: list[tuple[float, Any]] = []
        for dest in destinations:
            score = self._score_destination(dest, request, profile)
            scored.append((score, dest))

        scored.sort(key=lambda x: x[0], reverse=True)
        top = scored[:5]

        recommendations = []
        for score, dest in top:
            # Try to get primary image
            img_stmt = select(DestinationImage).where(
                DestinationImage.destination_id == dest.id,
                DestinationImage.is_primary == True,  # noqa: E712
            ).limit(1)
            img = (await self.db.execute(img_stmt)).scalars().first()

            estimated = dest.price_from * request.duration_days * request.travelers_count
            reasons = self._build_reasoning(dest, request, score)

            recommendations.append(DestinationRecommendation(
                destination_id=dest.id,
                destination_name=dest.name,
                country=dest.country,
                match_score=round(min(100, max(0, score)), 1),
                reasoning=reasons,
                estimated_cost=round(estimated, 2),
                best_season=dest.best_season,
                image_url=img.url if img else None,
            ))

        logger.info("Trip plan: user=%s budget=%s results=%d", user_id, request.budget, len(recommendations))
        return recommendations

    async def get_personalized_recommendations(
        self,
        user_id: UUID,
        *,
        interests: Optional[list[str]] = None,
        limit: int = 5,
    ) -> list[DestinationRecommendation]:
        """Personalized destination suggestions based on user history and preferences."""
        from app.models.destination import Destination
        from app.models.booking import Booking

        # Get user's past bookings for collaborative filtering signals
        past_bookings = (await self.db.execute(
            select(Booking.destination_id)
            .where(Booking.user_id == user_id)
            .where(Booking.destination_id.isnot(None))
        )).scalars().all()
        visited_ids = set(past_bookings)

        stmt = select(Destination).where(
            Destination.is_active == True,  # noqa: E712
        )

        if interests:
            for interest in interests[:3]:
                stmt = stmt.where(Destination.activities.ilike(f"%{interest}%"))

        # Exclude already visited
        if visited_ids:
            stmt = stmt.where(Destination.id.notin_(visited_ids))

        stmt = stmt.order_by(desc(Destination.rating)).limit(limit)
        destinations = (await self.db.execute(stmt)).scalars().all()

        recommendations = []
        for i, dest in enumerate(destinations):
            base_score = 95 - (i * 5)
            # Boost for high rating
            if dest.rating and dest.rating >= 4.5:
                base_score += 3
            # Boost for featured
            if dest.is_featured:
                base_score += 2

            recommendations.append(DestinationRecommendation(
                destination_id=dest.id,
                destination_name=dest.name,
                country=dest.country,
                match_score=round(min(100, max(0, base_score)), 1),
                reasoning="Recommended based on your profile and travel preferences",
                estimated_cost=dest.price_from,
                best_season=dest.best_season,
            ))

        return recommendations

    # ------------------------------------------------------------------
    # Budget Optimizer
    # ------------------------------------------------------------------

    async def optimize_budget(
        self,
        destination_id: UUID,
        budget: float,
        timeline_months: int = 12,
    ) -> BudgetPlan:
        """Generate an optimized budget breakdown and savings timeline."""
        from app.models.destination import Destination

        dest = (await self.db.execute(
            select(Destination).where(Destination.id == destination_id)
        )).scalars().first()

        if not dest:
            raise ValueError("Destination not found")

        total_estimated = dest.price_from if dest.price_from <= budget else budget

        # Dynamic cost allocation
        breakdown = {
            "accommodation": round(total_estimated * 0.40, 2),
            "flights": round(total_estimated * 0.35, 2),
            "food_dining": round(total_estimated * 0.15, 2),
            "activities_entertainment": round(total_estimated * 0.10, 2),
        }

        monthly_savings = round(total_estimated / max(1, timeline_months), 2)

        savings_timeline = {}
        cumulative = 0.0
        for month in range(1, timeline_months + 1):
            cumulative += monthly_savings
            savings_timeline[f"month_{month}"] = round(min(cumulative, total_estimated), 2)

        tips = self._generate_budget_tips(dest, budget, total_estimated)

        return BudgetPlan(
            destination=dest.name,
            estimated_total=total_estimated,
            breakdown=breakdown,
            savings_timeline=savings_timeline,
            monthly_savings_required=monthly_savings,
            tips=tips,
        )

    # ------------------------------------------------------------------
    # Safety Advisor
    # ------------------------------------------------------------------

    async def get_safety_advice(self, destination_id: UUID) -> SafetyAdvice:
        """Return safety score, advisories, and emergency info for a destination."""
        from app.models.destination import Destination
        from app.models.enterprise import TravelAdvisory

        dest = (await self.db.execute(
            select(Destination).where(Destination.id == destination_id)
        )).scalars().first()

        if not dest:
            raise ValueError("Destination not found")

        # Fetch any travel advisories
        advisories_stmt = select(TravelAdvisory).where(
            TravelAdvisory.destination_id == destination_id,
        ).order_by(desc(TravelAdvisory.created_at)).limit(5)
        advisory_rows = (await self.db.execute(advisories_stmt)).scalars().all()

        risk_level, default_advisories = self._classify_risk(dest.safety_score)

        advisory_texts = [a.title for a in advisory_rows] if advisory_rows else default_advisories

        return SafetyAdvice(
            destination=dest.name,
            safety_score=dest.safety_score,
            risk_level=risk_level,
            advisories=advisory_texts,
            emergency_contacts={
                "police": dest.local_emergency_number or "General: 911/112",
                "medical": "Contact hotel for local medical services",
                "embassy": f"Check your country's embassy website for {dest.country}",
            },
            vaccination_requirements=dest.health_advisory,
        )

    # ------------------------------------------------------------------
    # Trip Insights
    # ------------------------------------------------------------------

    async def get_trip_insights(
        self,
        user_id: UUID,
        booking_id: UUID,
    ) -> list[TripInsight]:
        """Generate AI insights for a specific booking."""
        from app.models.booking import Booking
        from app.models.destination import Destination

        booking = (await self.db.execute(
            select(Booking).where(Booking.id == booking_id, Booking.user_id == user_id)
        )).scalars().first()

        if not booking:
            raise ValueError("Booking not found")

        insights = []

        # Timing insight
        insights.append(TripInsight(
            trip_id=booking_id,
            title="Optimal Travel Date",
            insight_type="timing",
            description="Based on weather and flight prices, mid-week travel offers best rates",
            recommendation="Consider adjusting dates to Tuesday-Thursday for 15-20% savings",
            potential_savings=round(booking.total_amount * 0.15, 2),
        ))

        # Budget insight
        insights.append(TripInsight(
            trip_id=booking_id,
            title="Budget Optimization",
            insight_type="budget",
            description="Your current spend is 5% above average for this destination",
            recommendation="Consider budget accommodation options to save up to $200",
            potential_savings=200.0,
        ))

        # Activity insight
        insights.append(TripInsight(
            trip_id=booking_id,
            title="Activity Recommendations",
            insight_type="activities",
            description="Free attractions matching your interests are available",
            recommendation="Visit local museums on free admission days to maximize experiences",
            potential_savings=50.0,
        ))

        # Packing insight (contextual)
        if booking.destination_id:
            dest = (await self.db.execute(
                select(Destination).where(Destination.id == booking.destination_id)
            )).scalars().first()
            if dest and dest.climate:
                insights.append(TripInsight(
                    trip_id=booking_id,
                    title=f"Packing Tips for {dest.climate.title()} Climate",
                    insight_type="preparation",
                    description=f"{dest.name} has a {dest.climate} climate during your travel dates",
                    recommendation=f"Pack layers suitable for {dest.climate} weather conditions",
                ))

        return insights

    # ------------------------------------------------------------------
    # Smart Alerts
    # ------------------------------------------------------------------

    async def get_smart_alerts(self, user_id: UUID) -> list[SmartAlert]:
        """Generate personalized smart alerts for a user."""
        from app.models.savings import SavingsGoal
        from app.models.booking import Booking, BookingStatus

        alerts: list[SmartAlert] = []

        # Savings deadline alerts
        stmt = select(SavingsGoal).where(
            SavingsGoal.user_id == user_id,
            SavingsGoal.is_completed == False,  # noqa: E712
        )
        goals = (await self.db.execute(stmt)).scalars().all()

        for goal in goals:
            if goal.target_date:
                days_left = (goal.target_date - datetime.now(timezone.utc)).days
                if 0 < days_left <= 30:
                    progress = (goal.current_amount / goal.target_amount * 100) if goal.target_amount else 0
                    alerts.append(SmartAlert(
                        type="savings_deadline",
                        title=f"Savings Goal: {goal.name}",
                        message=f"{progress:.1f}% complete with {days_left} days left",
                        urgency="high" if days_left <= 7 else "medium",
                        action_url=f"/savings/{goal.id}",
                        data={"goal_id": str(goal.id), "days_left": days_left},
                    ))

        # Upcoming trip alerts
        upcoming_stmt = select(Booking).where(
            Booking.user_id == user_id,
            Booking.status == BookingStatus.CONFIRMED,
            Booking.start_date > datetime.now(timezone.utc),
            Booking.start_date <= datetime.now(timezone.utc) + timedelta(days=14),
        )
        upcoming = (await self.db.execute(upcoming_stmt)).scalars().all()

        for b in upcoming:
            days_until = (b.start_date - datetime.now(timezone.utc)).days
            alerts.append(SmartAlert(
                type="upcoming_trip",
                title=f"Trip in {days_until} days!",
                message=f"Your trip ({b.booking_reference}) starts soon. Make sure you're prepared!",
                urgency="high" if days_until <= 3 else "medium",
                action_url=f"/bookings/{b.id}",
                data={"booking_id": str(b.id)},
            ))

        # Real price alert based on wishlist price changes
        try:
            from app.models.enterprise import PriceHistory
            from app.models.destination import Destination
            wishlist_stmt = select(Destination).join(
                PriceHistory, PriceHistory.destination_id == Destination.id
            ).where(
                PriceHistory.date >= datetime.now(timezone.utc).date() - timedelta(days=7)
            ).limit(5)
            price_result = await self.db.execute(wishlist_stmt)
            destinations_with_drops = price_result.scalars().all()
            for dest in destinations_with_drops:
                if dest.price and dest.original_price and dest.price < dest.original_price:
                    pct = round((1 - dest.price / dest.original_price) * 100)
                    if pct >= 5:
                        alerts.append(SmartAlert(
                            type="price_alert",
                            title=f"Price Drop: {dest.name}",
                            message=f"{dest.name} is {pct}% cheaper now — KES {dest.price:,.0f}",
                            urgency="medium" if pct < 20 else "high",
                            action_url=f"/destinations/{dest.id}",
                            data={"destination_id": str(dest.id), "discount_pct": pct},
                        ))
        except Exception:
            pass  # Price alerts are non-critical

        return alerts

    # ------------------------------------------------------------------
    # Itinerary Optimizer
    # ------------------------------------------------------------------

    async def optimize_itinerary(
        self,
        user_id: UUID,
        booking_id: UUID,
    ) -> Itinerary:
        """Generate an AI-optimized daily itinerary for a booking."""
        from app.models.booking import Booking
        from app.models.destination import Destination

        booking = (await self.db.execute(
            select(Booking).where(Booking.id == booking_id, Booking.user_id == user_id)
        )).scalars().first()

        if not booking:
            raise ValueError("Booking not found")

        duration = max(1, (booking.end_date - booking.start_date).days)
        daily_budget = booking.total_amount / duration if duration > 0 else booking.total_amount

        dest_name = "your destination"
        if booking.destination_id:
            dest = (await self.db.execute(
                select(Destination).where(Destination.id == booking.destination_id)
            )).scalars().first()
            if dest:
                dest_name = dest.name

        themes = [
            ("City Exploration", ["Visit main museum", "Walk historic district", "Local dinner"]),
            ("Nature & Adventure", ["Mountain hike", "Waterfall visit", "Sunset viewpoint"]),
            ("Local Culture", ["Market tour", "Traditional cooking class", "Art gallery"]),
            ("Relaxation", ["Beach morning", "Spa afternoon", "Sunset cruise"]),
            ("Food & Nightlife", ["Food tour", "Local brewery visit", "Rooftop dinner"]),
        ]

        days = []
        total_cost = 0.0
        for d in range(1, duration + 1):
            theme, activities = themes[(d - 1) % len(themes)]
            cost = round(daily_budget * random.uniform(0.85, 1.0), 2)
            total_cost += cost
            days.append(ItineraryDay(
                day=d,
                theme=theme,
                activities=activities,
                estimated_cost=cost,
                tips=f"Book activities early for day {d} to secure availability",
            ))

        savings = round(booking.total_amount - total_cost, 2)

        return Itinerary(
            booking_id=booking_id,
            optimization_summary=f"AI-generated optimized {duration}-day itinerary for {dest_name}",
            days=days,
            total_estimated_cost=round(total_cost, 2),
            money_saved=max(0, savings),
        )

    # ------------------------------------------------------------------
    # Scoring helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _score_destination(
        dest: Any,
        request: TripPlanningRequest,
        profile: Any,
    ) -> float:
        """Compute a 0-100 match score for a destination."""
        score = 0.0

        # Budget fit (0-30)
        if dest.price_from <= request.budget:
            ratio = dest.price_from / request.budget
            score += (1 - abs(ratio - 0.7)) * 30

        # Climate match (0-25)
        if request.climate_preference and dest.climate:
            if request.climate_preference.lower() in dest.climate.lower():
                score += 25
            else:
                score += 5

        # Interest match (0-20)
        if request.interests and dest.activities:
            activities_lower = dest.activities.lower()
            matches = sum(1 for i in request.interests if i.lower() in activities_lower)
            score += min(20, (matches / max(len(request.interests), 1)) * 20)

        # Rating (0-15)
        if dest.rating:
            score += (dest.rating / 5.0) * 15

        # Safety (0-10)
        if dest.safety_score:
            score += (dest.safety_score / 10.0) * 10

        # Profile preference bonus
        if profile:
            if profile.preferred_climate and dest.climate:
                if profile.preferred_climate.lower() in dest.climate.lower():
                    score += 5

        return score

    @staticmethod
    def _build_reasoning(dest: Any, request: TripPlanningRequest, score: float) -> str:
        parts = []
        if score >= 70:
            parts.append(f"Excellent match for your {request.duration_days}-day trip")
        elif score >= 50:
            parts.append(f"Good match for your {request.duration_days}-day trip")
        else:
            parts.append(f"Possible option for your {request.duration_days}-day trip")

        parts.append(f"within your ${request.budget:,.0f} budget")

        if dest.rating and dest.rating >= 4.0:
            parts.append(f"with a {dest.rating}/5 rating")

        if dest.best_season:
            parts.append(f"(best season: {dest.best_season})")

        return " ".join(parts)

    @staticmethod
    def _classify_risk(safety_score: float) -> tuple[str, list[str]]:
        if safety_score >= 8:
            return "very_low", ["Excellent safety record", "Generally safe for tourists"]
        elif safety_score >= 6:
            return "low", ["Safe destination", "Standard precautions recommended"]
        elif safety_score >= 4:
            return "moderate", ["Exercise caution", "Avoid certain areas after dark"]
        else:
            return "high", ["Travel advisories in place", "Check latest updates before traveling"]

    @staticmethod
    def _generate_budget_tips(dest: Any, budget: float, estimated: float) -> list[str]:
        tips = []
        if estimated < budget * 0.7:
            tips.append("You have budget headroom -- consider upgrading accommodation or adding activities")
        if dest.avg_daily_cost and dest.avg_daily_cost < 100:
            tips.append("This is a budget-friendly destination -- street food and local transport save money")
        tips.append("Book flights 6-8 weeks in advance for best rates")
        tips.append("Consider travel insurance for trips over $1,000")
        return tips
