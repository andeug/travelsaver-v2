"""Event handlers for TravelSaver platform events."""

from app.events.handlers.booking_handlers import register_booking_handlers
from app.events.handlers.payment_handlers import register_payment_handlers
from app.events.handlers.user_handlers import register_user_handlers
from app.events.handlers.wallet_handlers import register_wallet_handlers


def register_all_handlers(bus) -> None:
    """Register every handler group with the given event bus."""
    register_booking_handlers(bus)
    register_payment_handlers(bus)
    register_user_handlers(bus)
    register_wallet_handlers(bus)
