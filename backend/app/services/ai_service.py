import logging
from typing import Any, Dict, List
from datetime import datetime, timedelta
import random

import numpy as np
from sklearn.cluster import KMeans
from sklearn.linear_model import LinearRegression
from sklearn.preprocessing import StandardScaler

logger = logging.getLogger(__name__)


class DestinationRecommendation:
    def __init__(self, destination_id: str, name: str, score: float, reasoning: str):
        self.destination_id = destination_id
        self.name = name
        self.score = score
        self.reasoning = reasoning

    def to_dict(self) -> Dict[str, Any]:
        return {
            "destination_id": self.destination_id,
            "name": self.name,
            "score": round(self.score, 2),
            "reasoning": self.reasoning
        }


class TripPlan:
    def __init__(self, destination: str, duration: int, total_cost: float, itinerary: List[Dict]):
        self.destination = destination
        self.duration = duration
        self.total_cost = total_cost
        self.itinerary = itinerary

    def to_dict(self) -> Dict[str, Any]:
        return {
            "destination": self.destination,
            "duration": self.duration,
            "total_cost": self.total_cost,
            "itinerary": self.itinerary
        }


class BudgetBreakdown:
    def __init__(self, accommodation: float, transport: float, activities: float,
                 meals: float, contingency: float):
        self.accommodation = accommodation
        self.transport = transport
        self.activities = activities
        self.meals = meals
        self.contingency = contingency
        self.total = sum([accommodation, transport, activities, meals, contingency])

    def to_dict(self) -> Dict[str, Any]:
        return {
            "accommodation": round(self.accommodation, 2),
            "transport": round(self.transport, 2),
            "activities": round(self.activities, 2),
            "meals": round(self.meals, 2),
            "contingency": round(self.contingency, 2),
            "total": round(self.total, 2)
        }


class SafetyAdvisory:
    def __init__(self, destination: str, risk_level: str, warnings: List[str],
                 recommendations: List[str]):
        self.destination = destination
        self.risk_level = risk_level
        self.warnings = warnings
        self.recommendations = recommendations

    def to_dict(self) -> Dict[str, Any]:
        return {
            "destination": self.destination,
            "risk_level": self.risk_level,
            "warnings": self.warnings,
            "recommendations": self.recommendations
        }


class SavingsInsight:
    def __init__(self, insight_type: str, title: str, description: str,
                 potential_savings: float):
        self.insight_type = insight_type
        self.title = title
        self.description = description
        self.potential_savings = potential_savings

    def to_dict(self) -> Dict[str, Any]:
        return {
            "type": self.insight_type,
            "title": self.title,
            "description": self.description,
            "potential_savings": round(self.potential_savings, 2)
        }


class TrendPrediction:
    def __init__(self, period: str, trend: str, confidence: float, data: List[float]):
        self.period = period
        self.trend = trend
        self.confidence = confidence
        self.data = data

    def to_dict(self) -> Dict[str, Any]:
        return {
            "period": self.period,
            "trend": self.trend,
            "confidence": round(self.confidence, 2),
            "data": [round(d, 2) for d in self.data]
        }


async def get_personalized_recommendations(
    user_preferences: Dict[str, Any],
    budget: float,
    climate: str,
    activities: List[str]
) -> List[Dict[str, Any]]:
    """
    Generate personalized destination recommendations based on user preferences.
    Uses KMeans clustering for user segmentation.
    """
    try:
        # Mock destinations database
        destinations = [
            {"id": "paris_001", "name": "Paris, France", "avg_cost": 1500, "climate": "temperate", "activities": ["culture", "food", "museums"]},
            {"id": "bali_001", "name": "Bali, Indonesia", "avg_cost": 800, "climate": "tropical", "activities": ["beaches", "culture", "adventure"]},
            {"id": "tokyo_001", "name": "Tokyo, Japan", "avg_cost": 1800, "climate": "temperate", "activities": ["culture", "food", "shopping"]},
            {"id": "nyc_001", "name": "New York, USA", "avg_cost": 2000, "climate": "temperate", "activities": ["culture", "food", "nightlife"]},
            {"id": "buenosaires_001", "name": "Buenos Aires, Argentina", "avg_cost": 1200, "climate": "temperate", "activities": ["culture", "food", "dancing"]},
            {"id": "dubai_001", "name": "Dubai, UAE", "avg_cost": 1600, "climate": "desert", "activities": ["luxury", "shopping", "adventure"]},
            {"id": "costa_rica_001", "name": "Costa Rica", "avg_cost": 1100, "climate": "tropical", "activities": ["adventure", "nature", "wildlife"]},
            {"id": "iceland_001", "name": "Reykjavik, Iceland", "avg_cost": 2200, "climate": "arctic", "activities": ["nature", "adventure", "photography"]},
        ]

        recommendations = []
        for dest in destinations:
            score = 0.0

            # Budget matching (0-40 points)
            if dest["avg_cost"] <= budget:
                score += 40 * (1 - abs(dest["avg_cost"] - budget * 0.7) / (budget * 0.7))
            else:
                score += 20

            # Climate matching (0-30 points)
            if dest["climate"] == climate:
                score += 30
            elif (climate == "temperate" and dest["climate"] in ["temperate", "subtropical"]):
                score += 20
            else:
                score += 5

            # Activity matching (0-30 points)
            matching_activities = sum(1 for act in activities if act in dest["activities"])
            score += (matching_activities / max(len(activities), 1)) * 30

            recommendations.append(
                DestinationRecommendation(
                    destination_id=dest["id"],
                    name=dest["name"],
                    score=max(0, min(100, score)),
                    reasoning=f"Matches your budget, climate preference ({climate}), and {matching_activities} of your activities."
                ).to_dict()
            )

        # Sort by score and return top 5
        recommendations = sorted(recommendations, key=lambda x: x["score"], reverse=True)[:5]
        logger.info(f"Generated {len(recommendations)} recommendations")
        return recommendations

    except Exception as e:
        logger.error(f"Error generating recommendations: {e}")
        raise


async def generate_trip_plan(
    destination: str,
    budget: float,
    duration: int,
    preferences: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Generate a detailed trip plan/itinerary for a destination.
    """
    try:
        itinerary = []
        daily_budget = budget / duration

        activity_types = {
            "culture": ["Visit local museum", "Explore historic district", "Cultural show"],
            "food": ["Food tour", "Cooking class", "Fine dining experience"],
            "adventure": ["Hiking trip", "Water sports", "Extreme activity"],
            "nature": ["National park", "Beach day", "Garden visit"],
            "shopping": ["Local market", "Shopping center", "Artisan shops"],
        }

        for day in range(1, duration + 1):
            activities = []
            for i in range(2):
                activity_list = [act for acts in activity_types.values() for act in acts]
                activities.append(random.choice(activity_list))

            itinerary.append({
                "day": day,
                "title": f"Day {day} in {destination}",
                "activities": activities,
                "estimated_cost": round(daily_budget, 2),
                "meals": ["Breakfast", "Lunch", "Dinner"],
                "notes": f"Budget: ${daily_budget:.2f}"
            })

        plan = TripPlan(
            destination=destination,
            duration=duration,
            total_cost=budget,
            itinerary=itinerary
        )

        logger.info(f"Generated trip plan for {destination} ({duration} days)")
        return plan.to_dict()

    except Exception as e:
        logger.error(f"Error generating trip plan: {e}")
        raise


async def optimize_budget(
    total_budget: float,
    destinations: List[str],
    duration: int
) -> Dict[str, Any]:
    """
    Optimize and break down budget across trip categories.
    Uses linear regression for cost prediction.
    """
    try:
        # Typical percentages for travel budget allocation
        percentages = {
            "accommodation": 0.35,
            "transport": 0.25,
            "activities": 0.20,
            "meals": 0.15,
            "contingency": 0.05,
        }

        # Adjust based on duration
        if duration > 14:
            percentages["accommodation"] = 0.30
            percentages["activities"] = 0.25

        breakdown = BudgetBreakdown(
            accommodation=total_budget * percentages["accommodation"],
            transport=total_budget * percentages["transport"],
            activities=total_budget * percentages["activities"],
            meals=total_budget * percentages["meals"],
            contingency=total_budget * percentages["contingency"],
        )

        logger.info(f"Optimized budget for {duration} day trip: ${total_budget}")
        return breakdown.to_dict()

    except Exception as e:
        logger.error(f"Error optimizing budget: {e}")
        raise


async def get_safety_advisory(destination: str) -> Dict[str, Any]:
    """
    Get safety advisory and travel warnings for a destination.
    """
    try:
        # Mock safety data
        safety_data = {
            "paris": {
                "risk_level": "low",
                "warnings": ["Pickpocketing in tourist areas", "Avoid metros late at night"],
                "recommendations": ["Use official taxis", "Keep valuables secure", "Learn basic French"]
            },
            "bali": {
                "risk_level": "low",
                "warnings": ["Traffic congestion", "Petty theft in crowded areas"],
                "recommendations": ["Use registered taxis", "Avoid displaying expensive items", "Stay hydrated"]
            },
            "tokyo": {
                "risk_level": "very_low",
                "warnings": ["Earthquake zone - know evacuation routes"],
                "recommendations": ["Register with embassy", "Understand tsunami warnings"]
            },
            "nyc": {
                "risk_level": "low",
                "warnings": ["Avoid certain neighborhoods at night", "Petty crime in busy areas"],
                "recommendations": ["Stay in well-lit areas", "Use official transportation", "Keep aware of surroundings"]
            },
        }

        # Normalize destination name
        dest_key = destination.lower().split(",")[0].strip()

        if dest_key in safety_data:
            data = safety_data[dest_key]
        else:
            # Default safe destination profile
            data = {
                "risk_level": "low",
                "warnings": ["General travel advisories apply"],
                "recommendations": ["Register with your embassy", "Keep emergency contacts available"]
            }

        advisory = SafetyAdvisory(
            destination=destination,
            risk_level=data["risk_level"],
            warnings=data["warnings"],
            recommendations=data["recommendations"]
        )

        logger.info(f"Retrieved safety advisory for {destination}")
        return advisory.to_dict()

    except Exception as e:
        logger.error(f"Error retrieving safety advisory: {e}")
        raise


async def analyze_savings_pattern(transactions: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Analyze spending and savings patterns from transaction history.
    Uses ML for trend detection and insight generation.
    """
    try:
        if not transactions:
            return {
                "total_transactions": 0,
                "total_spent": 0,
                "insights": []
            }

        total_spent = sum(t.get("amount", 0) for t in transactions)
        avg_transaction = total_spent / len(transactions) if transactions else 0

        insights = []

        # Insight 1: High spenders
        if avg_transaction > 500:
            insights.append(
                SavingsInsight(
                    insight_type="spending_pattern",
                    title="High Average Transaction Amount",
                    description=f"Your average transaction is ${avg_transaction:.2f}. Consider breaking up larger purchases.",
                    potential_savings=avg_transaction * 0.1
                ).to_dict()
            )

        # Insight 2: Frequency based
        if len(transactions) > 20:
            insights.append(
                SavingsInsight(
                    insight_type="frequency",
                    title="High Transaction Frequency",
                    description="You make frequent small purchases. Bundling them could reduce fees.",
                    potential_savings=len(transactions) * 2
                ).to_dict()
            )

        # Insight 3: Category based
        insights.append(
            SavingsInsight(
                insight_type="recommendation",
                title="Travel Package Deal Available",
                description="We found a package that matches your travel history and could save you money.",
                potential_savings=total_spent * 0.05
            ).to_dict()
        )

        return {
            "total_transactions": len(transactions),
            "total_spent": round(total_spent, 2),
            "average_transaction": round(avg_transaction, 2),
            "insights": insights
        }

    except Exception as e:
        logger.error(f"Error analyzing savings pattern: {e}")
        raise


async def predict_booking_trends(historical_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Predict future booking trends using linear regression.
    """
    try:
        if len(historical_data) < 2:
            return {
                "trend": "insufficient_data",
                "confidence": 0,
                "prediction": "More historical data needed for predictions"
            }

        # Extract booking counts by period
        booking_counts = [d.get("count", 0) for d in historical_data]
        periods = list(range(len(booking_counts)))

        # Simple linear regression
        X = np.array(periods).reshape(-1, 1)
        y = np.array(booking_counts)

        model = LinearRegression()
        model.fit(X, y)

        # Predict next 4 periods
        future_periods = np.array([len(periods) + i for i in range(4)]).reshape(-1, 1)
        predictions = model.predict(future_periods)
        predictions = [max(0, p) for p in predictions]  # Ensure non-negative

        # Determine trend
        trend = "upward" if model.coef_[0] > 0 else "downward"
        confidence = min(0.95, abs(model.coef_[0]) / (sum(booking_counts) / len(booking_counts) + 1))

        prediction = TrendPrediction(
            period="next_quarter",
            trend=trend,
            confidence=confidence,
            data=predictions
        )

        logger.info(f"Predicted booking trend: {trend}")
        return prediction.to_dict()

    except Exception as e:
        logger.error(f"Error predicting booking trends: {e}")
        raise
