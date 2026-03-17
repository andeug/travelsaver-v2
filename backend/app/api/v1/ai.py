"""Enterprise AI endpoints: trip planning, recommendations, budget optimizer, safety advisor."""
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.user import User
from app.api.deps import get_current_user
from app.services.ai_service import (
    AIService,
    TripPlanningRequest as AITripPlanningRequest,
)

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
    service = AIService(db)

    ai_request = AITripPlanningRequest(
        budget=request.budget,
        duration_days=request.duration_days,
        travel_dates=request.travel_dates,
        interests=request.interests,
        travelers_count=request.travelers_count,
        climate_preference=request.climate_preference,
    )

    recommendations = await service.plan_trip(current_user.id, ai_request)

    # Map service DTOs to route response models
    return [
        RecommendationResponse(
            destination_id=r.destination_id,
            destination_name=r.destination_name,
            match_score=r.match_score,
            reasoning=r.reasoning,
            estimated_cost=r.estimated_cost,
            best_season=r.best_season,
        )
        for r in recommendations
    ]


@router.post("/recommendations", response_model=list[RecommendationResponse])
async def get_personalized_recommendations(
    interests: Optional[list[str]] = None,
    limit: int = Query(5, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-powered personalized destination recommendations."""
    service = AIService(db)
    recommendations = await service.get_personalized_recommendations(
        current_user.id,
        interests=interests,
        limit=limit,
    )

    return [
        RecommendationResponse(
            destination_id=r.destination_id,
            destination_name=r.destination_name,
            match_score=r.match_score,
            reasoning=r.reasoning,
            estimated_cost=r.estimated_cost,
            best_season=r.best_season,
        )
        for r in recommendations
    ]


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
    service = AIService(db)
    try:
        plan = await service.optimize_budget(
            destination_id, budget, timeline_months=timeline_months,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )

    return BudgetPlan(
        destination=plan.destination,
        estimated_total=plan.estimated_total,
        breakdown=plan.breakdown,
        savings_timeline=plan.savings_timeline,
        monthly_savings_required=plan.monthly_savings_required,
    )


# Endpoints - Safety Advisor
@router.get("/safety-advisor/{destination_id}", response_model=SafetyAdvice)
async def get_safety_advice(
    destination_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get AI-powered safety advice for destination."""
    service = AIService(db)
    try:
        advice = await service.get_safety_advice(destination_id)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )

    return SafetyAdvice(
        destination=advice.destination,
        safety_score=advice.safety_score,
        risk_level=advice.risk_level,
        advisories=advice.advisories,
        emergency_contacts=advice.emergency_contacts,
        vaccination_requirements=advice.vaccination_requirements,
    )


# Endpoints - Trip Insights
@router.get("/insights/{booking_id}", response_model=list[TripInsight])
async def get_trip_insights(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-generated insights for a trip/booking."""
    service = AIService(db)
    try:
        insights = await service.get_trip_insights(current_user.id, booking_id)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )

    return [
        TripInsight(
            trip_id=i.trip_id,
            title=i.title,
            insight_type=i.insight_type,
            description=i.description,
            recommendation=i.recommendation,
        )
        for i in insights
    ]


# Endpoints - Smart Alerts
@router.get("/smart-alerts", response_model=list)
async def get_smart_alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get AI-generated personalized alerts."""
    service = AIService(db)
    alerts = await service.get_smart_alerts(current_user.id)

    # Convert to dicts for backward compatibility with the untyped response_model
    return [alert.model_dump() for alert in alerts]


@router.post("/optimize-itinerary", response_model=dict)
async def optimize_itinerary(
    booking_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """AI-powered itinerary optimizer."""
    service = AIService(db)
    try:
        itinerary = await service.optimize_itinerary(current_user.id, booking_id)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(e),
        )

    return itinerary.model_dump()
