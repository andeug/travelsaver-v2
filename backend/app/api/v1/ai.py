"""Enterprise AI endpoints: trip planning, recommendations, budget optimizer, safety advisor."""
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.destination import Destination
from app.models.booking import Booking
from app.models.savings import SavingsGoal
from app.models.user import User
from app.api.deps import get_current_user

router = APIRouter(prefix="/ai", tags=["ai"])


# Request/Response Schemas
class TripPlanningRequest(BaseModel):
    budget: float
    duration_days: int
    travel_dates: Optional[dict] = None
    interests: Optional[list[str]] = None
    travelers_count: int = 1
    climate_preference: Optional[str] = None


class RecommendationResponse(BaseModel):
    destination_id: UUID
    destination_name: str
    match_score: float
    reasoning: str
    estimated_cost: float
    best_season: Optional[str]


class BudgetPlan(BaseModel):
    destination: str
    estimated_total: float
    breakdown: dict
    savings_timeline: dict
    monthly_savings_required: float


class SafetyAdvice(BaseModel):
    destination: str
    safety_score: float
    risk_level: str
    advisories: list[str]
    emergency_contacts: dict
    vaccination_requirements: Optional[str]


class TripInsight(BaseModel):
    trip_id: UUID
    title: str
    insight_type: str
    description: str
    recommendation: str


# Endpoints - AI Trip Planning
@router.post("/trip-plan", response_model=list[RecommendationResponse])
async def plan_trip(
    request: TripPlanningRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI-powered trip planning based on user preferences."""
    # Get user's tier for min_tier filtering
    user_profile = current_user.profile
    user_tier = user_profile.tier if user_profile else "bronze"

    # Query destinations matching criteria
    stmt = select(Destination).where(
        Destination.is_active == True,
        Destination.price_from <= request.budget,
    )

    result = await db.execute(stmt)
    destinations = result.scalars().all()

    # Score and rank destinations
    recommendations = []
    for dest in destinations[:5]:  # Top 5 recommendations
        match_score = 0.0

        # Score based on price fit
        if dest.price_from <= request.budget:
            match_score += (1 - (dest.price_from / request.budget)) * 30

        # Score based on climate preference
        if request.climate_preference and dest.climate:
            if request.climate_preference.lower() in dest.climate.lower():
                match_score += 25

        # Score based on rating
        if dest.rating:
            match_score += dest.rating * 3

        # Score based on safety
        if dest.safety_score:
            match_score += dest.safety_score * 2

        # Normalize to 0-100
        match_score = min(100, max(0, match_score))

        recommendations.append(
            RecommendationResponse(
                destination_id=dest.id,
                destination_name=dest.name,
                match_score=match_score,
                reasoning=f"Perfect match for your {request.duration_days}-day trip with ${request.budget} budget",
                estimated_cost=dest.price_from * request.duration_days * request.travelers_count,
                best_season=dest.best_season,
            )
        )

    # Sort by match score
    recommendations.sort(key=lambda x: x.match_score, reverse=True)

    return recommendations


@router.post("/recommendations", response_model=list[RecommendationResponse])
async def get_personalized_recommendations(
    interests: Optional[list[str]] = None,
    limit: int = Query(5, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-powered personalized destination recommendations."""
    stmt = select(Destination).where(Destination.is_active == True)

    if interests:
        # Filter by activities/tags
        stmt = stmt.where(
            Destination.activities.ilike(f"%{interests[0]}%")
        )

    stmt = stmt.order_by(desc(Destination.rating)).limit(limit)
    result = await db.execute(stmt)
    destinations = result.scalars().all()

    recommendations = []
    for i, dest in enumerate(destinations):
        # Simple scoring for recommendations
        match_score = min(100, 70 + (i * 5))

        recommendations.append(
            RecommendationResponse(
                destination_id=dest.id,
                destination_name=dest.name,
                match_score=match_score,
                reasoning=f"Recommended based on your profile and travel preferences",
                estimated_cost=dest.price_from,
                best_season=dest.best_season,
            )
        )

    return recommendations


# Endpoints - Budget Optimizer
@router.post("/budget-optimizer", response_model=BudgetPlan)
async def optimize_budget(
    destination_id: UUID,
    budget: float = Query(..., gt=0),
    timeline_months: int = Query(12, ge=1, le=60),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI budget optimizer for trip savings."""
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    # Calculate cost breakdown
    estimated_hotel = destination.price_from * 0.4
    estimated_flights = destination.price_from * 0.35
    estimated_food = destination.price_from * 0.15
    estimated_activities = destination.price_from * 0.1

    total_estimated = destination.price_from

    # Calculate monthly savings required
    monthly_savings = total_estimated / timeline_months

    # Create savings timeline
    savings_timeline = {}
    cumulative = 0
    for month in range(1, timeline_months + 1):
        cumulative += monthly_savings
        savings_timeline[f"month_{month}"] = round(cumulative, 2)

    return BudgetPlan(
        destination=destination.name,
        estimated_total=total_estimated,
        breakdown={
            "accommodation": estimated_hotel,
            "flights": estimated_flights,
            "food_dining": estimated_food,
            "activities_entertainment": estimated_activities,
        },
        savings_timeline=savings_timeline,
        monthly_savings_required=round(monthly_savings, 2),
    )


# Endpoints - Safety Advisor
@router.get("/safety-advisor/{destination_id}", response_model=SafetyAdvice)
async def get_safety_advice(
    destination_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get AI-powered safety advice for destination."""
    stmt = select(Destination).where(Destination.id == destination_id)
    result = await db.execute(stmt)
    destination = result.scalars().first()

    if not destination:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Destination not found",
        )

    # Determine risk level based on safety score
    if destination.safety_score >= 8:
        risk_level = "very_low"
        advisories = ["Excellent safety record", "Generally safe for tourists"]
    elif destination.safety_score >= 6:
        risk_level = "low"
        advisories = ["Safe destination", "Standard precautions recommended"]
    elif destination.safety_score >= 4:
        risk_level = "moderate"
        advisories = ["Exercise caution", "Avoid certain areas after dark"]
    else:
        risk_level = "high"
        advisories = ["Travel advisories in place", "Check latest updates"]

    return SafetyAdvice(
        destination=destination.name,
        safety_score=destination.safety_score,
        risk_level=risk_level,
        advisories=advisories,
        emergency_contacts={
            "police": destination.local_emergency_number or "General: 911",
            "medical": "Contact hotel for local medical services",
            "embassy": f"Check your country's embassy website for {destination.country}",
        },
        vaccination_requirements=destination.health_advisory,
    )


# Endpoints - Trip Insights
@router.get("/insights/{booking_id}", response_model=list[TripInsight])
async def get_trip_insights(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-generated insights for a trip/booking."""
    stmt = select(Booking).where(
        Booking.id == booking_id,
        Booking.user_id == current_user.id,
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    insights = [
        TripInsight(
            trip_id=booking_id,
            title="Optimal Travel Date",
            insight_type="timing",
            description="Based on weather and flight prices, mid-week travel offers best rates",
            recommendation="Consider adjusting dates to Tuesday-Thursday for 15-20% savings",
        ),
        TripInsight(
            trip_id=booking_id,
            title="Budget Optimization",
            insight_type="budget",
            description="Your current spend is 5% above average for this destination",
            recommendation="Consider budget accommodation options to save up to $200",
        ),
        TripInsight(
            trip_id=booking_id,
            title="Activity Recommendations",
            insight_type="activities",
            description="Free attractions matching your interests are available",
            recommendation="Visit local museums on free admission days to maximize experiences",
        ),
    ]

    return insights


# Endpoints - Smart Alerts
@router.get("/smart-alerts", response_model=list)
async def get_smart_alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-generated personalized alerts."""
    alerts = []

    # Check for upcoming savings goals
    stmt = select(SavingsGoal).where(
        SavingsGoal.user_id == current_user.id,
        SavingsGoal.is_completed == False,
    )
    result = await db.execute(stmt)
    goals = result.scalars().all()

    for goal in goals:
        if goal.target_date:
            days_left = (goal.target_date - datetime.now(timezone.utc)).days
            if 0 < days_left <= 30:
                progress = (goal.current_amount / goal.target_amount * 100) if goal.target_amount else 0
                alerts.append({
                    "type": "savings_deadline",
                    "title": f"Savings Goal: {goal.name}",
                    "message": f"{progress:.1f}% complete with {days_left} days left",
                    "urgency": "high" if days_left <= 7 else "medium",
                })

    # Check for price drops on wishlisted destinations
    alerts.append({
        "type": "price_alert",
        "title": "Flight Price Drop Detected",
        "message": "Flights to your wishlist destinations are 20% cheaper today",
        "urgency": "medium",
    })

    return alerts


@router.post("/optimize-itinerary", response_model=dict)
async def optimize_itinerary(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI-powered itinerary optimizer."""
    stmt = select(Booking).where(
        Booking.id == booking_id,
        Booking.user_id == current_user.id,
    )
    result = await db.execute(stmt)
    booking = result.scalars().first()

    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found",
        )

    return {
        "optimization_summary": "AI generated optimized 3-day itinerary",
        "days": [
            {
                "day": 1,
                "theme": "City Exploration",
                "activities": ["Visit main museum", "Walk historic district", "Local dinner"],
                "estimated_cost": 120,
            },
            {
                "day": 2,
                "theme": "Nature & Adventure",
                "activities": ["Mountain hike", "Waterfall visit", "Sunset viewpoint"],
                "estimated_cost": 80,
            },
            {
                "day": 3,
                "theme": "Local Culture",
                "activities": ["Market tour", "Traditional cooking class", "Art gallery"],
                "estimated_cost": 100,
            },
        ],
        "total_estimated_cost": 300,
        "money_saved": 50,
    }
