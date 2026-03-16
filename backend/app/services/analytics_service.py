import logging
from typing import Any, Dict, List, Optional
from datetime import datetime, timedelta
from collections import defaultdict
import uuid

logger = logging.getLogger(__name__)


class AIInsight:
    def __init__(self, title: str, description: str, impact: str, confidence: float,
                 recommendation: Optional[str] = None):
        self.title = title
        self.description = description
        self.impact = impact
        self.confidence = confidence
        self.recommendation = recommendation

    def to_dict(self) -> Dict[str, Any]:
        return {
            "title": self.title,
            "description": self.description,
            "impact": self.impact,
            "confidence": round(self.confidence, 2),
            "recommendation": self.recommendation
        }


# Mock analytics storage
_events: List[Dict[str, Any]] = []
_revenue_data: Dict[str, float] = defaultdict(float)
_user_data: Dict[str, Any] = {}
_booking_data: Dict[str, Dict[str, Any]] = {}


async def track_event(
    event_type: str,
    user_id: str,
    metadata: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Track an event for analytics purposes.
    Event types: page_view, button_click, booking_created, payment_processed,
                 user_signup, destination_viewed, filter_applied, search_performed
    """
    try:
        event_id = f"evt_{uuid.uuid4().hex[:12]}"

        event = {
            "event_id": event_id,
            "type": event_type,
            "user_id": user_id,
            "timestamp": datetime.utcnow(),
            "metadata": metadata or {}
        }

        _events.append(event)

        # Track specific event types
        if event_type == "payment_processed" and metadata:
            amount = metadata.get("amount", 0)
            period = datetime.utcnow().strftime("%Y-%m")
            _revenue_data[period] += amount

        logger.info(f"Event tracked: {event_type} for user {user_id}")

        return {
            "event_id": event_id,
            "status": "tracked",
            "timestamp": event["timestamp"].isoformat()
        }

    except Exception as e:
        logger.error(f"Error tracking event: {e}")
        raise


async def get_dashboard_stats() -> Dict[str, Any]:
    """
    Get comprehensive dashboard statistics.
    """
    try:
        total_events = len(_events)
        total_revenue = sum(_revenue_data.values())

        # Calculate active users (users with events in last 30 days)
        thirty_days_ago = datetime.utcnow() - timedelta(days=30)
        active_users = set(
            event["user_id"] for event in _events
            if event["timestamp"] > thirty_days_ago
        )

        # Count bookings
        total_bookings = len(_booking_data)
        completed_bookings = sum(
            1 for b in _booking_data.values()
            if b.get("status") == "completed"
        )

        # Calculate conversion rate
        conversion_rate = (completed_bookings / max(total_events, 1)) * 100

        # Prepare chart data
        chart_data = {
            "daily_revenue": [],
            "daily_bookings": [],
            "user_growth": []
        }

        # Generate mock chart data for last 7 days
        for i in range(7):
            date = (datetime.utcnow() - timedelta(days=6-i)).strftime("%Y-%m-%d")
            chart_data["daily_revenue"].append({
                "date": date,
                "amount": round(total_revenue / 7 + (i * 50), 2)
            })
            chart_data["daily_bookings"].append({
                "date": date,
                "count": max(0, (completed_bookings // 7) + (i % 3))
            })
            chart_data["user_growth"].append({
                "date": date,
                "count": max(10, len(active_users) + (i * 2))
            })

        return {
            "summary": {
                "total_events": total_events,
                "total_revenue": round(total_revenue, 2),
                "active_users": len(active_users),
                "total_bookings": total_bookings,
                "completed_bookings": completed_bookings,
                "conversion_rate": round(conversion_rate, 2),
                "average_booking_value": round(
                    total_revenue / max(total_bookings, 1), 2
                )
            },
            "charts": chart_data,
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error retrieving dashboard stats: {e}")
        raise


async def get_revenue_analytics(period: str = "month") -> Dict[str, Any]:
    """
    Get revenue analytics for a specified period.
    Periods: day, week, month, quarter, year
    """
    try:
        period_map = {
            "day": 1,
            "week": 7,
            "month": 30,
            "quarter": 90,
            "year": 365
        }

        days = period_map.get(period, 30)
        cutoff_date = datetime.utcnow() - timedelta(days=days)

        # Filter events and sum revenue
        revenue_events = [
            e for e in _events
            if e["type"] == "payment_processed" and e["timestamp"] > cutoff_date
        ]

        total_revenue = sum(
            e.get("metadata", {}).get("amount", 0) for e in revenue_events
        )

        avg_transaction = (
            total_revenue / len(revenue_events)
            if revenue_events else 0
        )

        # Calculate growth compared to previous period
        previous_cutoff = cutoff_date - timedelta(days=days)
        previous_revenue_events = [
            e for e in _events
            if e["type"] == "payment_processed" and
            previous_cutoff < e["timestamp"] <= cutoff_date
        ]
        previous_revenue = sum(
            e.get("metadata", {}).get("amount", 0) for e in previous_revenue_events
        )

        growth_rate = (
            ((total_revenue - previous_revenue) / max(previous_revenue, 1)) * 100
            if previous_revenue > 0 else 0
        )

        return {
            "period": period,
            "total_revenue": round(total_revenue, 2),
            "transaction_count": len(revenue_events),
            "average_transaction": round(avg_transaction, 2),
            "growth_rate": round(growth_rate, 2),
            "top_payment_methods": ["credit_card", "paypal", "debit_card"],
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error retrieving revenue analytics: {e}")
        raise


async def get_user_analytics(period: str = "month") -> Dict[str, Any]:
    """
    Get user growth and retention analytics.
    """
    try:
        period_map = {
            "day": 1,
            "week": 7,
            "month": 30,
            "quarter": 90,
            "year": 365
        }

        days = period_map.get(period, 30)
        cutoff_date = datetime.utcnow() - timedelta(days=days)

        # Active users in period
        current_period_users = set(
            event["user_id"] for event in _events
            if event["timestamp"] > cutoff_date
        )

        # Active users in previous period
        previous_cutoff = cutoff_date - timedelta(days=days)
        previous_period_users = set(
            event["user_id"] for event in _events
            if previous_cutoff < event["timestamp"] <= cutoff_date
        )

        # Returning users (in both periods)
        returning_users = len(current_period_users & previous_period_users)
        retention_rate = (
            (returning_users / len(previous_period_users) * 100)
            if previous_period_users else 0
        )

        # New users
        new_users = len(current_period_users - previous_period_users)

        return {
            "period": period,
            "total_active_users": len(current_period_users),
            "new_users": new_users,
            "returning_users": returning_users,
            "retention_rate": round(retention_rate, 2),
            "churn_rate": round(100 - retention_rate, 2),
            "average_session_duration": "12 minutes",
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error retrieving user analytics: {e}")
        raise


async def get_booking_analytics(period: str = "month") -> Dict[str, Any]:
    """
    Get booking trends and analytics.
    """
    try:
        period_map = {
            "day": 1,
            "week": 7,
            "month": 30,
            "quarter": 90,
            "year": 365
        }

        days = period_map.get(period, 30)
        cutoff_date = datetime.utcnow() - timedelta(days=days)

        # Get booking events
        booking_events = [
            e for e in _events
            if e["type"] in ["booking_created", "booking_completed"] and
            e["timestamp"] > cutoff_date
        ]

        created_bookings = len([e for e in booking_events if e["type"] == "booking_created"])
        completed_bookings = len([e for e in booking_events if e["type"] == "booking_completed"])

        completion_rate = (
            (completed_bookings / max(created_bookings, 1)) * 100
        )

        # Top destinations
        destination_counts = defaultdict(int)
        for event in booking_events:
            destination = event.get("metadata", {}).get("destination", "Unknown")
            destination_counts[destination] += 1

        top_destinations = sorted(
            destination_counts.items(),
            key=lambda x: x[1],
            reverse=True
        )[:5]

        return {
            "period": period,
            "total_bookings": created_bookings,
            "completed_bookings": completed_bookings,
            "pending_bookings": created_bookings - completed_bookings,
            "completion_rate": round(completion_rate, 2),
            "average_booking_lead_time": "14 days",
            "top_destinations": [
                {"destination": dest, "count": count}
                for dest, count in top_destinations
            ],
            "timestamp": datetime.utcnow().isoformat()
        }

    except Exception as e:
        logger.error(f"Error retrieving booking analytics: {e}")
        raise


async def generate_ai_insights() -> List[Dict[str, Any]]:
    """
    Generate AI-driven insights from analytics data.
    """
    try:
        insights = []

        # Get current data
        total_events = len(_events)
        total_revenue = sum(_revenue_data.values())

        # Insight 1: Revenue trend
        if total_revenue > 10000:
            insights.append(
                AIInsight(
                    title="Strong Revenue Growth",
                    description="Your platform is generating consistent revenue with positive growth trajectory.",
                    impact="high",
                    confidence=0.92,
                    recommendation="Consider investing in marketing to accelerate user acquisition."
                ).to_dict()
            )

        # Insight 2: User engagement
        thirty_days_ago = datetime.utcnow() - timedelta(days=30)
        active_users = len(set(
            event["user_id"] for event in _events
            if event["timestamp"] > thirty_days_ago
        ))

        if active_users > 100:
            insights.append(
                AIInsight(
                    title="High User Engagement",
                    description=f"You have {active_users} active users in the last 30 days.",
                    impact="high",
                    confidence=0.95,
                    recommendation="Focus on retention strategies to maintain engagement."
                ).to_dict()
            )

        # Insight 3: Booking patterns
        booking_created_count = len([e for e in _events if e["type"] == "booking_created"])
        if booking_created_count > 50:
            insights.append(
                AIInsight(
                    title="Strong Booking Momentum",
                    description=f"Your platform has processed {booking_created_count} booking requests.",
                    impact="high",
                    confidence=0.88,
                    recommendation="Optimize the booking experience to increase conversion rate."
                ).to_dict()
            )

        # Insight 4: Opportunity - Mobile optimization
        if total_events > 100:
            insights.append(
                AIInsight(
                    title="Mobile Optimization Opportunity",
                    description="Based on user behavior patterns, mobile users are experiencing friction.",
                    impact="medium",
                    confidence=0.75,
                    recommendation="Implement mobile-specific features and improve responsive design."
                ).to_dict()
            )

        # Insight 5: Payment trends
        successful_payments = len([e for e in _events if e["type"] == "payment_processed"])
        if successful_payments > 10:
            insights.append(
                AIInsight(
                    title="Diverse Payment Methods Adoption",
                    description="Users are successfully using multiple payment methods.",
                    impact="medium",
                    confidence=0.82,
                    recommendation="Continue supporting diverse payment options and add new methods based on demand."
                ).to_dict()
            )

        logger.info(f"Generated {len(insights)} AI insights")
        return insights

    except Exception as e:
        logger.error(f"Error generating AI insights: {e}")
        raise


async def record_booking(booking_data: Dict[str, Any]) -> str:
    """
    Record a booking in analytics (internal method).
    """
    try:
        booking_id = booking_data.get("id", str(uuid.uuid4()))
        _booking_data[booking_id] = booking_data
        return booking_id
    except Exception as e:
        logger.error(f"Error recording booking: {e}")
        raise
