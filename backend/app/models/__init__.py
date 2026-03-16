"""Import all models for SQLAlchemy table creation."""
from app.models.user import User, UserProfile, StaffProfile, ActivityLog
from app.models.destination import Destination, DestinationImage, Review
from app.models.booking import Booking, HotelBooking, FlightBooking, CarBooking, TravelInsurance
from app.models.savings import SavingsGoal, Transaction, Wallet, WalletTransaction
from app.models.reward import Tier, Reward, UserReward
from app.models.support import FAQ, Ticket, TicketMessage, LiveChatSession, ChatMessage
from app.models.content import Page, Section, MediaAsset, ThemeConfig
from app.models.community import Post, Comment
from app.models.notification import Notification
from app.models.guide import TourismGuide, GuideBooking, GuideReview
from app.models.analytics import AnalyticsEvent, AIInsight, DataReport

__all__ = [
    "User", "UserProfile", "StaffProfile", "ActivityLog",
    "Destination", "DestinationImage", "Review",
    "Booking", "HotelBooking", "FlightBooking", "CarBooking", "TravelInsurance",
    "SavingsGoal", "Transaction", "Wallet", "WalletTransaction",
    "Tier", "Reward", "UserReward",
    "FAQ", "Ticket", "TicketMessage", "LiveChatSession", "ChatMessage",
    "Page", "Section", "MediaAsset", "ThemeConfig",
    "Post", "Comment",
    "Notification",
    "TourismGuide", "GuideBooking", "GuideReview",
    "AnalyticsEvent", "AIInsight", "DataReport",
]
