"""WebSocket module for real-time features: chat, notifications, booking updates."""

from app.websocket.manager import ConnectionManager

# Module-level singleton used across the application
ws_manager = ConnectionManager()

__all__ = ["ConnectionManager", "ws_manager"]
