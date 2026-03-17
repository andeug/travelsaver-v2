"""
Post-booking background tasks: confirmation emails, reward processing, analytics tracking.
"""

import logging
import json
from datetime import datetime, timezone
from uuid import uuid4, UUID as PyUUID

from app.core.celery_app import celery_app

logger = logging.getLogger(__name__)


def _get_sync_session():
    """Create a synchronous database session for Celery workers."""
    import os
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session

    database_url = os.getenv("DATABASE_URL", "sqlite:///travelsaver.db")
    sync_url = database_url.replace("postgresql+asyncpg://", "postgresql://")
    sync_url = sync_url.replace("sqlite+aiosqlite://", "sqlite://")

    engine = create_engine(sync_url)
    return engine, Session(engine)


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.process_booking_confirmation",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def process_booking_confirmation(self, booking_id: str, user_id: str):
    """
    Orchestrate all post-booking tasks after a booking is confirmed.
    This is the main entry point called when a booking status changes to confirmed.

    Dispatches sub-tasks for:
    - Sending confirmation email
    - Calculating and awarding cashback/points
    - Tracking analytics event
    - Estimating carbon footprint

    Args:
        booking_id: UUID of the confirmed booking.
        user_id: UUID of the booking owner.
    """
    logger.info(f"Processing booking confirmation: booking={booking_id}, user={user_id}")

    # Fan out to individual tasks
    send_booking_confirmation_email.delay(booking_id, user_id)
    calculate_booking_rewards.delay(booking_id, user_id)
    track_booking_analytics.delay(booking_id, user_id, "booking_complete")
    estimate_carbon_footprint.delay(booking_id, user_id)

    return {"status": "dispatched", "booking_id": booking_id}


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.send_booking_confirmation_email",
    max_retries=3,
    default_retry_delay=60,
    acks_late=True,
)
def send_booking_confirmation_email(self, booking_id: str, user_id: str):
    """
    Send a booking confirmation email with booking details.

    Args:
        booking_id: UUID of the booking.
        user_id: UUID of the user.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.booking import Booking
        from app.models.user import User

        booking = session.get(Booking, PyUUID(booking_id))
        user = session.get(User, PyUUID(user_id))

        if not booking or not user:
            logger.error(f"Booking {booking_id} or user {user_id} not found")
            return {"status": "error", "reason": "not_found"}

        from app.tasks.notification_tasks import send_email

        subject = f"Booking Confirmed - {booking.booking_reference or booking_id[:8]}"
        html_body = f"""
        <html><body style="font-family: Arial, sans-serif;">
        <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background-color: #2563eb; color: white; padding: 20px; text-align: center;">
                <h1>Booking Confirmed!</h1>
            </div>
            <div style="padding: 20px; background: white;">
                <p>Hi {user.first_name},</p>
                <p>Your booking has been confirmed. Here are the details:</p>
                <table style="width: 100%; border-collapse: collapse; margin: 15px 0;">
                    <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Reference:</strong></td>
                        <td style="padding: 8px; border-bottom: 1px solid #eee;">{booking.booking_reference or 'N/A'}</td></tr>
                    <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Type:</strong></td>
                        <td style="padding: 8px; border-bottom: 1px solid #eee;">{booking.booking_type.value if booking.booking_type else 'Trip'}</td></tr>
                    <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Amount:</strong></td>
                        <td style="padding: 8px; border-bottom: 1px solid #eee;">{booking.currency} {booking.total_amount:,.2f}</td></tr>
                    <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Dates:</strong></td>
                        <td style="padding: 8px; border-bottom: 1px solid #eee;">{booking.start_date.strftime('%b %d, %Y')} - {booking.end_date.strftime('%b %d, %Y')}</td></tr>
                    <tr><td style="padding: 8px; border-bottom: 1px solid #eee;"><strong>Travelers:</strong></td>
                        <td style="padding: 8px; border-bottom: 1px solid #eee;">{booking.travelers_count}</td></tr>
                </table>
                <p>Thank you for choosing TravelSaver!</p>
            </div>
        </div>
        </body></html>
        """

        send_email.delay(
            to_email=user.email,
            subject=subject,
            html_body=html_body,
            text_body=f"Hi {user.first_name}, your booking {booking.booking_reference} has been confirmed. Amount: {booking.currency} {booking.total_amount:,.2f}",
        )

        logger.info(f"Booking confirmation email queued for {user.email}")
        return {"status": "queued", "booking_id": booking_id, "email": user.email}

    except Exception as exc:
        logger.error(f"Error sending booking confirmation for {booking_id}: {exc}")
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.calculate_booking_rewards",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def calculate_booking_rewards(self, booking_id: str, user_id: str):
    """
    Calculate and award cashback and loyalty points for a completed booking.

    Reward calculation:
    - Cashback is based on the user's tier cashback rate applied to booking amount.
    - Points are based on base rate * tier multiplier.

    Args:
        booking_id: UUID of the booking.
        user_id: UUID of the user.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.booking import Booking
        from app.models.user import UserProfile

        booking = session.get(Booking, PyUUID(booking_id))
        if not booking:
            logger.error(f"Booking {booking_id} not found for reward calculation")
            return {"status": "error", "reason": "booking_not_found"}

        profile = session.query(UserProfile).filter(
            UserProfile.user_id == PyUUID(user_id)
        ).first()

        if not profile:
            logger.error(f"User profile not found for user {user_id}")
            return {"status": "error", "reason": "profile_not_found"}

        # Tier-based cashback rates
        tier_rates = {
            "bronze": {"cashback": 0.02, "points_multiplier": 1.0},
            "silver": {"cashback": 0.03, "points_multiplier": 1.5},
            "gold": {"cashback": 0.05, "points_multiplier": 2.0},
            "platinum": {"cashback": 0.07, "points_multiplier": 3.0},
            "diamond": {"cashback": 0.10, "points_multiplier": 5.0},
        }

        tier = profile.tier or "bronze"
        rates = tier_rates.get(tier, tier_rates["bronze"])

        # Calculate rewards
        cashback = round(booking.total_amount * rates["cashback"], 2)
        base_points = int(booking.total_amount / 10)  # 1 point per 10 currency units
        points = int(base_points * rates["points_multiplier"])

        # Update booking with earned rewards
        booking.cashback_earned = cashback
        booking.points_earned = points

        # Update user profile totals
        profile.cashback_earned = (profile.cashback_earned or 0) + cashback
        profile.points_balance = (profile.points_balance or 0) + points

        session.commit()

        logger.info(
            f"Rewards awarded for booking {booking_id}: "
            f"cashback={cashback}, points={points}, tier={tier}"
        )

        # Notify user about earned rewards
        from app.tasks.notification_tasks import send_push_notification
        send_push_notification.delay(
            user_id=user_id,
            title="Rewards Earned!",
            body=f"You earned {booking.currency} {cashback:,.2f} cashback and {points} points from your booking!",
            data={"booking_id": booking_id, "cashback": str(cashback), "points": str(points)},
        )

        return {
            "status": "awarded",
            "booking_id": booking_id,
            "cashback": cashback,
            "points": points,
            "tier": tier,
        }

    except Exception as exc:
        logger.error(f"Error calculating rewards for booking {booking_id}: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.track_booking_analytics",
    max_retries=2,
    default_retry_delay=30,
    acks_late=True,
)
def track_booking_analytics(self, booking_id: str, user_id: str, event_name: str):
    """
    Track a booking-related analytics event.

    Args:
        booking_id: UUID of the booking.
        user_id: UUID of the user.
        event_name: Analytics event name (booking_start, booking_complete, etc.).
    """
    engine, session = _get_sync_session()
    try:
        from app.models.analytics import AnalyticsEvent

        event = AnalyticsEvent(
            id=uuid4(),
            event_type=event_name,
            user_id=user_id,
            metadata_json=json.dumps({
                "booking_id": booking_id,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            }),
        )
        session.add(event)
        session.commit()

        logger.info(f"Analytics event tracked: {event_name} for booking {booking_id}")
        return {"status": "tracked", "event": event_name, "booking_id": booking_id}

    except Exception as exc:
        logger.error(f"Error tracking analytics for booking {booking_id}: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.estimate_carbon_footprint",
    max_retries=2,
    default_retry_delay=30,
    acks_late=True,
)
def estimate_carbon_footprint(self, booking_id: str, user_id: str):
    """
    Estimate the carbon footprint for a booking based on type and distance.

    Estimates are rough averages:
    - Flights: ~0.255 kg CO2/km per passenger
    - Hotels: ~31 kg CO2 per night
    - Cars: ~0.21 kg CO2/km

    Args:
        booking_id: UUID of the booking.
        user_id: UUID of the user.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.booking import Booking, FlightBooking, HotelBooking, CarBooking
        from app.models.enterprise import CarbonFootprint

        booking = session.get(Booking, PyUUID(booking_id))
        if not booking:
            return {"status": "error", "reason": "booking_not_found"}

        flight_co2 = 0.0
        hotel_co2 = 0.0
        car_co2 = 0.0

        # Estimate flight CO2
        flight = session.query(FlightBooking).filter(
            FlightBooking.booking_id == PyUUID(booking_id)
        ).first()
        if flight:
            # Rough estimate: average flight = 1500km, 0.255 kg/km
            estimated_distance_km = 1500
            flight_co2 = round(estimated_distance_km * 0.255, 2)
            if flight.is_round_trip:
                flight_co2 *= 2

        # Estimate hotel CO2
        hotel = session.query(HotelBooking).filter(
            HotelBooking.booking_id == PyUUID(booking_id)
        ).first()
        if hotel:
            hotel_co2 = round(hotel.nights * 31.0, 2)

        # Estimate car CO2
        car = session.query(CarBooking).filter(
            CarBooking.booking_id == PyUUID(booking_id)
        ).first()
        if car:
            # Rough estimate: 100km/day average
            estimated_km = car.total_days * 100
            car_co2 = round(estimated_km * 0.21, 2)

        total_co2 = round(flight_co2 + hotel_co2 + car_co2, 2)

        footprint = CarbonFootprint(
            id=uuid4(),
            booking_id=PyUUID(booking_id),
            user_id=PyUUID(user_id),
            flight_co2=flight_co2,
            hotel_co2=hotel_co2,
            car_co2=car_co2,
            total_co2=total_co2,
        )
        session.add(footprint)
        session.commit()

        logger.info(f"Carbon footprint estimated for booking {booking_id}: {total_co2} kg CO2")
        return {
            "status": "estimated",
            "booking_id": booking_id,
            "total_co2_kg": total_co2,
            "flight_co2": flight_co2,
            "hotel_co2": hotel_co2,
            "car_co2": car_co2,
        }

    except Exception as exc:
        logger.error(f"Error estimating carbon footprint for booking {booking_id}: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()


@celery_app.task(
    bind=True,
    name="app.tasks.booking_tasks.process_booking_cancellation",
    max_retries=3,
    default_retry_delay=30,
    acks_late=True,
)
def process_booking_cancellation(self, booking_id: str, user_id: str, reason: str = ""):
    """
    Handle post-cancellation tasks: send cancellation email, reverse rewards, log analytics.

    Args:
        booking_id: UUID of the cancelled booking.
        user_id: UUID of the booking owner.
        reason: Cancellation reason text.
    """
    engine, session = _get_sync_session()
    try:
        from app.models.booking import Booking
        from app.models.user import User, UserProfile

        booking = session.get(Booking, PyUUID(booking_id))
        user = session.get(User, PyUUID(user_id))

        if not booking or not user:
            return {"status": "error", "reason": "not_found"}

        # Reverse rewards if any were awarded
        if booking.cashback_earned > 0 or booking.points_earned > 0:
            profile = session.query(UserProfile).filter(
                UserProfile.user_id == PyUUID(user_id)
            ).first()
            if profile:
                profile.cashback_earned = max(0, (profile.cashback_earned or 0) - booking.cashback_earned)
                profile.points_balance = max(0, (profile.points_balance or 0) - booking.points_earned)
                logger.info(
                    f"Reversed rewards for booking {booking_id}: "
                    f"cashback=-{booking.cashback_earned}, points=-{booking.points_earned}"
                )

            booking.cashback_earned = 0
            booking.points_earned = 0
            session.commit()

        # Send cancellation email
        from app.tasks.notification_tasks import send_multi_channel_notification
        send_multi_channel_notification.delay(
            user_id=user_id,
            title="Booking Cancelled",
            message=f"Your booking {booking.booking_reference or booking_id[:8]} has been cancelled. "
                    f"{'Reason: ' + reason if reason else 'If you did not request this, please contact support.'}",
            channels=["email", "push"],
            email=user.email,
            notification_type="booking",
        )

        # Track analytics
        track_booking_analytics.delay(booking_id, user_id, "booking_cancelled")

        return {"status": "processed", "booking_id": booking_id}

    except Exception as exc:
        logger.error(f"Error processing cancellation for booking {booking_id}: {exc}")
        session.rollback()
        raise self.retry(exc=exc)
    finally:
        session.close()
        engine.dispose()
