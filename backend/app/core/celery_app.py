"""
Celery application configuration for TravelSaver V2 background task processing.
Uses Redis as the message broker and result backend.
"""

import os
from celery import Celery
from celery.schedules import crontab

# Load settings from environment or defaults
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
CELERY_BROKER_URL = os.getenv("CELERY_BROKER_URL", REDIS_URL)
CELERY_RESULT_BACKEND = os.getenv("CELERY_RESULT_BACKEND", REDIS_URL)

celery_app = Celery(
    "travelsaver",
    broker=CELERY_BROKER_URL,
    backend=CELERY_RESULT_BACKEND,
)

celery_app.conf.update(
    # Serialization
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="UTC",
    enable_utc=True,

    # Task execution
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,

    # Result backend
    result_expires=86400,  # 24 hours

    # Retry policy
    task_default_retry_delay=60,  # 1 minute
    task_max_retries=3,

    # Rate limiting
    worker_concurrency=4,

    # Task routing
    task_routes={
        "app.tasks.notification_tasks.*": {"queue": "notifications"},
        "app.tasks.booking_tasks.*": {"queue": "bookings"},
        "app.tasks.analytics_tasks.*": {"queue": "analytics"},
        "app.tasks.scheduled_tasks.*": {"queue": "scheduled"},
    },

    # Default queue for unrouted tasks
    task_default_queue="default",

    # Task time limits (seconds)
    task_soft_time_limit=300,   # 5 minutes soft limit
    task_time_limit=600,        # 10 minutes hard limit

    # Beat schedule for periodic tasks
    beat_schedule={
        # Calculate savings interest daily at 2:00 AM UTC
        "calculate-daily-savings-interest": {
            "task": "app.tasks.scheduled_tasks.calculate_savings_interest",
            "schedule": crontab(hour=2, minute=0),
            "options": {"queue": "scheduled"},
        },
        # Process recurring payments every hour
        "process-recurring-payments": {
            "task": "app.tasks.scheduled_tasks.process_recurring_payments",
            "schedule": crontab(minute=0),  # Top of every hour
            "options": {"queue": "scheduled"},
        },
        # Generate daily analytics report at 3:00 AM UTC
        "generate-daily-analytics-report": {
            "task": "app.tasks.scheduled_tasks.generate_daily_report",
            "schedule": crontab(hour=3, minute=0),
            "options": {"queue": "scheduled"},
        },
        # Generate weekly analytics report on Mondays at 4:00 AM UTC
        "generate-weekly-analytics-report": {
            "task": "app.tasks.scheduled_tasks.generate_weekly_report",
            "schedule": crontab(hour=4, minute=0, day_of_week=1),
            "options": {"queue": "scheduled"},
        },
        # Clean up expired sessions and tokens every 6 hours
        "cleanup-expired-sessions": {
            "task": "app.tasks.scheduled_tasks.cleanup_expired_data",
            "schedule": crontab(minute=0, hour="*/6"),
            "options": {"queue": "scheduled"},
        },
        # Update exchange rates every 4 hours
        "update-exchange-rates": {
            "task": "app.tasks.scheduled_tasks.update_exchange_rates",
            "schedule": crontab(minute=30, hour="*/4"),
            "options": {"queue": "scheduled"},
        },
        # Check and trigger price alerts every 30 minutes
        "check-price-alerts": {
            "task": "app.tasks.scheduled_tasks.check_price_alerts",
            "schedule": crontab(minute="*/30"),
            "options": {"queue": "scheduled"},
        },
        # Update destination weather data daily at 6:00 AM UTC
        "update-weather-data": {
            "task": "app.tasks.scheduled_tasks.update_weather_data",
            "schedule": crontab(hour=6, minute=0),
            "options": {"queue": "scheduled"},
        },
        # Process auto-save deposits (for users with auto-save enabled)
        "process-auto-save": {
            "task": "app.tasks.scheduled_tasks.process_auto_save_deposits",
            "schedule": crontab(hour=8, minute=0),  # Daily at 8 AM UTC
            "options": {"queue": "scheduled"},
        },
        # Send savings goal reminders weekly on Sundays
        "savings-goal-reminders": {
            "task": "app.tasks.scheduled_tasks.send_savings_goal_reminders",
            "schedule": crontab(hour=10, minute=0, day_of_week=0),
            "options": {"queue": "scheduled"},
        },
    },
)

# Explicitly import task modules so Celery registers the @celery_app.task decorators.
# autodiscover_tasks(["app.tasks"]) looks for a tasks.py inside each listed package;
# since our tasks are split into separate modules within app/tasks/, we import them
# directly here.
import app.tasks.notification_tasks  # noqa: F401, E402
import app.tasks.booking_tasks       # noqa: F401, E402
import app.tasks.analytics_tasks     # noqa: F401, E402
import app.tasks.scheduled_tasks     # noqa: F401, E402
