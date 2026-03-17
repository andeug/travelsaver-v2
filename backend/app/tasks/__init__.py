"""
TravelSaver V2 background tasks package.

Provides Celery tasks for:
- notification_tasks: Async delivery of email, SMS, and push notifications
- booking_tasks: Post-booking processing (confirmations, analytics, rewards)
- analytics_tasks: Background analytics aggregation and AI insight generation
- scheduled_tasks: Celery Beat periodic tasks (interest, cleanup, reports)
"""
