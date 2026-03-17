"""Import all models for SQLAlchemy table creation."""
from app.models.user import User, UserProfile, StaffProfile, ActivityLog, UserRole, TwoFactorAuth
from app.models.destination import Destination, DestinationImage, Review
from app.models.booking import Booking, BookingStatus, BookingType, HotelBooking, FlightBooking, CarBooking, TravelInsurance, GroupBookingStatus, GroupBookingParticipant
from app.models.booking_timeline import BookingTimeline
from app.models.savings import Wallet, WalletTransaction, SavingsGoal, Transaction, TransactionType, WalletTransactionType
from app.models.reward import Tier, Reward, UserReward
from app.models.support import FAQ, Ticket, TicketMessage, TicketStatus, TicketPriority, TicketCategory, LiveChatSession, ChatMessage
from app.models.guide import TourismGuide, GuideBooking, GuideReview
from app.models.community import Post, Comment
from app.models.content import Page, Section, ThemeConfig, MediaAsset
from app.models.analytics import AnalyticsEvent, AIInsight, DataReport, EventType, InsightType
from app.models.notification import Notification
from app.models.payment import PaymentTransaction, PaymentMethod
from app.models.communication import CommunicationLog, NotificationPreference
from app.models.enterprise import (
    TravelBuddyRequest, BuddyMatch, DestinationWeather, TravelAdvisory,
    UserBadge, SavingsStreak, GroupSavingsGoal, GroupMember,
    PriceAlert, PriceHistory, InsurancePolicy, CarbonFootprint,
    Wishlist, ExchangeRate, Referral, RecurringPayment,
)
from app.models.referral import ReferralRecord
from app.models.search_log import SearchLog

__all__ = [
    "User", "UserProfile", "StaffProfile", "ActivityLog", "UserRole", "TwoFactorAuth",
    "Destination", "DestinationImage", "Review",
    "Booking", "BookingStatus", "BookingType", "HotelBooking", "FlightBooking", "CarBooking", "TravelInsurance",
    "GroupBookingStatus", "GroupBookingParticipant", "BookingTimeline",
    "SavingsGoal", "Transaction", "Wallet", "WalletTransaction", "TransactionType", "WalletTransactionType",
    "Tier", "Reward", "UserReward",
    "FAQ", "Ticket", "TicketMessage", "TicketStatus", "TicketPriority", "TicketCategory", "LiveChatSession", "ChatMessage",
    "Page", "Section", "MediaAsset", "ThemeConfig",
    "Post", "Comment",
    "Notification",
    "TourismGuide", "GuideBooking", "GuideReview",
    "AnalyticsEvent", "AIInsight", "DataReport", "EventType", "InsightType",
    "PaymentTransaction", "PaymentMethod",
    "CommunicationLog", "NotificationPreference",
    "TravelBuddyRequest", "BuddyMatch", "DestinationWeather", "TravelAdvisory",
    "UserBadge", "SavingsStreak", "GroupSavingsGoal", "GroupMember",
    "PriceAlert", "PriceHistory", "InsurancePolicy", "CarbonFootprint",
    "Wishlist", "ExchangeRate", "Referral", "RecurringPayment",
    "ReferralRecord",
    "SearchLog",
]
