"""Shared Pydantic response models for the TravelSaver API.

These models provide consistent, well-documented response shapes across all
endpoints and appear in the auto-generated OpenAPI schema with example values.
"""

from datetime import datetime
from typing import Any, Generic, List, Optional, TypeVar
from uuid import UUID

from pydantic import BaseModel, Field
from pydantic.generics import GenericModel


# ---------------------------------------------------------------------------
# Generic wrappers
# ---------------------------------------------------------------------------

T = TypeVar("T")


class StandardResponse(BaseModel):
    """Generic success/error wrapper returned by action endpoints."""

    success: bool = Field(True, example=True, description="Whether the operation succeeded.")
    message: str = Field(..., example="Operation completed successfully.", description="Human-readable status message.")
    data: Optional[Any] = Field(None, description="Optional payload with additional details.")


class PaginatedResponse(GenericModel, Generic[T]):
    """Generic paginated list wrapper.

    All list endpoints that support pagination return this shape so clients can
    build consistent paging controls.
    """

    items: List[T] = Field(default_factory=list, description="Page of result items.")
    total: int = Field(..., example=142, description="Total number of items matching the query.")
    page: int = Field(1, example=1, description="Current page number (1-indexed).")
    page_size: int = Field(20, example=20, description="Number of items per page.")


# ---------------------------------------------------------------------------
# Booking responses
# ---------------------------------------------------------------------------

class BookingResponse(BaseModel):
    """Full representation of a single booking."""

    id: UUID = Field(..., example="a1b2c3d4-e5f6-7890-abcd-ef1234567890", description="Unique booking identifier.")
    user_id: UUID = Field(..., example="f47ac10b-58cc-4372-a567-0e02b2c3d479", description="ID of the user who owns the booking.")
    destination_id: Optional[UUID] = Field(None, example="d290f1ee-6c54-4b01-90e6-d701748f0851", description="Associated destination ID, if applicable.")
    booking_type: str = Field(..., example="trip", description="Type of booking: trip, hotel, flight, car, or package.")
    status: str = Field(..., example="confirmed", description="Current booking status: pending, confirmed, cancelled, completed.")
    total_amount: float = Field(..., example=1250.00, description="Total cost of the booking in the booking currency.")
    paid_amount: float = Field(..., example=1250.00, description="Amount already paid toward the booking.")
    currency: str = Field("USD", example="USD", description="ISO 4217 currency code.")
    start_date: datetime = Field(..., example="2026-06-15T14:00:00Z", description="Booking start date/time.")
    end_date: datetime = Field(..., example="2026-06-22T11:00:00Z", description="Booking end date/time.")
    travelers_count: int = Field(1, example=2, description="Number of travelers on this booking.")
    booking_reference: Optional[str] = Field(None, example="TS-2026-ABC123", description="Human-readable booking reference code.")
    special_requests: Optional[str] = Field(None, example="Late check-in requested", description="Free-text special requests from the traveler.")
    cashback_earned: float = Field(0.0, example=62.50, description="Cashback earned from this booking.")
    points_earned: int = Field(0, example=125, description="Loyalty points earned from this booking.")
    created_at: datetime = Field(..., example="2026-03-10T08:30:00Z", description="Timestamp when the booking was created.")

    class Config:
        from_attributes = True


class BookingListResponse(PaginatedResponse[BookingResponse]):
    """Paginated list of bookings."""

    pass


# ---------------------------------------------------------------------------
# Wallet / Transaction responses
# ---------------------------------------------------------------------------

class WalletResponse(BaseModel):
    """Full representation of a user wallet."""

    id: UUID = Field(..., example="c3d4e5f6-a1b2-7890-cdef-1234567890ab", description="Unique wallet identifier.")
    user_id: UUID = Field(..., example="f47ac10b-58cc-4372-a567-0e02b2c3d479", description="ID of the wallet owner.")
    balance: float = Field(..., example=5420.75, description="Current available balance.")
    currency: str = Field("KES", example="KES", description="Wallet currency (ISO 4217).")
    is_active: bool = Field(True, example=True, description="Whether the wallet is active and can transact.")
    is_frozen: bool = Field(False, example=False, description="Whether the wallet has been frozen by an admin.")
    daily_limit: float = Field(..., example=100000.0, description="Maximum amount that can be transacted per day.")
    monthly_limit: float = Field(..., example=1000000.0, description="Maximum amount that can be transacted per month.")
    total_deposited: float = Field(0.0, example=50000.0, description="Lifetime total amount deposited.")
    total_withdrawn: float = Field(0.0, example=12000.0, description="Lifetime total amount withdrawn.")
    total_spent: float = Field(0.0, example=32579.25, description="Lifetime total amount spent on bookings and payments.")
    created_at: datetime = Field(..., example="2026-01-15T10:00:00Z", description="Wallet creation timestamp.")
    updated_at: datetime = Field(..., example="2026-03-17T14:22:00Z", description="Last wallet update timestamp.")

    class Config:
        from_attributes = True


class WalletBalanceResponse(BaseModel):
    """Lightweight balance snapshot."""

    balance: float = Field(..., example=5420.75, description="Current available balance.")
    currency: str = Field("KES", example="KES", description="Wallet currency (ISO 4217).")
    is_active: bool = Field(True, example=True, description="Whether the wallet is active.")
    daily_remaining: Optional[float] = Field(None, example=95000.0, description="Remaining daily transaction allowance.")
    monthly_remaining: Optional[float] = Field(None, example=968000.0, description="Remaining monthly transaction allowance.")


class TransactionResponse(BaseModel):
    """Single wallet transaction record."""

    id: UUID = Field(..., example="b2c3d4e5-f6a1-7890-bcde-234567890abc", description="Unique transaction identifier.")
    wallet_id: UUID = Field(..., example="c3d4e5f6-a1b2-7890-cdef-1234567890ab", description="Wallet this transaction belongs to.")
    type: str = Field(..., example="top_up", description="Transaction type: top_up, payment, transfer_in, transfer_out, refund.")
    amount: float = Field(..., example=1000.0, description="Transaction amount (always positive).")
    balance_after: float = Field(..., example=6420.75, description="Wallet balance after this transaction.")
    currency: str = Field("KES", example="KES", description="Transaction currency.")
    description: Optional[str] = Field(None, example="M-Pesa top-up", description="Human-readable transaction description.")
    reference: Optional[str] = Field(None, example="MPESA-ABC123XYZ", description="External payment reference.")
    created_at: datetime = Field(..., example="2026-03-17T09:15:00Z", description="Transaction timestamp.")

    class Config:
        from_attributes = True


class TransactionListResponse(PaginatedResponse[TransactionResponse]):
    """Paginated list of wallet transactions."""

    pass


# ---------------------------------------------------------------------------
# Destination responses
# ---------------------------------------------------------------------------

class DestinationImageSchema(BaseModel):
    """Image associated with a destination."""

    id: UUID = Field(..., description="Image identifier.")
    url: str = Field(..., example="https://cdn.travelsaver.com/destinations/bali-beach.jpg", description="Image URL.")
    alt_text: Optional[str] = Field(None, example="Sunset over Bali beach", description="Accessible alt text.")
    is_primary: bool = Field(False, example=True, description="Whether this is the primary/hero image.")

    class Config:
        from_attributes = True


class DestinationResponse(BaseModel):
    """Full representation of a travel destination."""

    id: UUID = Field(..., example="d290f1ee-6c54-4b01-90e6-d701748f0851", description="Unique destination identifier.")
    name: str = Field(..., example="Bali", description="Destination name.")
    slug: str = Field(..., example="bali", description="URL-safe slug.")
    country: str = Field(..., example="Indonesia", description="Country where the destination is located.")
    continent: str = Field(..., example="Asia", description="Continent.")
    description: str = Field(..., example="A tropical paradise known for its beaches and temples.", description="Full description.")
    short_description: Optional[str] = Field(None, example="Tropical paradise in Indonesia", description="Short tagline.")
    price_from: float = Field(..., example=450.0, description="Starting price in the destination currency.")
    currency: str = Field("USD", example="USD", description="Price currency.")
    rating: float = Field(0.0, example=4.7, description="Average user rating (1-5).")
    review_count: int = Field(0, example=328, description="Total number of approved reviews.")
    safety_score: float = Field(0.0, example=8.5, description="Safety score out of 10.")
    climate: Optional[str] = Field(None, example="Tropical", description="Climate type.")
    best_season: Optional[str] = Field(None, example="April - October", description="Best time to visit.")
    is_featured: bool = Field(False, example=True, description="Whether this destination is currently featured.")
    is_active: bool = Field(True, example=True, description="Whether the destination is publicly visible.")
    images: List[DestinationImageSchema] = Field(default_factory=list, description="Associated images.")
    created_at: datetime = Field(..., example="2025-12-01T00:00:00Z", description="When the destination was added.")

    class Config:
        from_attributes = True


class DestinationListResponse(PaginatedResponse[DestinationResponse]):
    """Paginated list of destinations."""

    pass


# ---------------------------------------------------------------------------
# Savings goal responses
# ---------------------------------------------------------------------------

class SavingsGoalResponse(BaseModel):
    """Representation of a user savings goal."""

    id: UUID = Field(..., example="e5f6a1b2-c3d4-7890-efab-567890abcdef", description="Unique savings goal identifier.")
    user_id: UUID = Field(..., example="f47ac10b-58cc-4372-a567-0e02b2c3d479", description="Owner of the savings goal.")
    name: str = Field(..., example="Bali Trip Fund", description="Goal name chosen by the user.")
    target_amount: float = Field(..., example=3000.0, description="Target savings amount.")
    current_amount: float = Field(0.0, example=1250.0, description="Amount saved so far.")
    currency: str = Field("KES", example="KES", description="Savings currency.")
    target_date: Optional[datetime] = Field(None, example="2026-12-01T00:00:00Z", description="Target date to reach the goal.")
    destination_id: Optional[UUID] = Field(None, example="d290f1ee-6c54-4b01-90e6-d701748f0851", description="Linked destination, if any.")
    is_completed: bool = Field(False, example=False, description="Whether the goal has been fully funded.")
    auto_save_enabled: bool = Field(False, example=True, description="Whether automatic contributions are enabled.")
    auto_save_amount: Optional[float] = Field(None, example=500.0, description="Automatic contribution amount per period.")
    auto_save_frequency: Optional[str] = Field(None, example="weekly", description="Auto-save frequency: daily, weekly, monthly.")
    created_at: datetime = Field(..., example="2026-02-01T12:00:00Z", description="When the goal was created.")
    updated_at: datetime = Field(..., example="2026-03-15T08:00:00Z", description="Last update timestamp.")

    class Config:
        from_attributes = True


class SavingsGoalListResponse(PaginatedResponse[SavingsGoalResponse]):
    """Paginated list of savings goals."""

    pass


# ---------------------------------------------------------------------------
# User profile response
# ---------------------------------------------------------------------------

class UserProfileResponse(BaseModel):
    """Public user profile information."""

    id: UUID = Field(..., example="f47ac10b-58cc-4372-a567-0e02b2c3d479", description="User identifier.")
    email: str = Field(..., example="jane.doe@example.com", description="User email address.")
    first_name: str = Field(..., example="Jane", description="First name.")
    last_name: str = Field(..., example="Doe", description="Last name.")
    role: str = Field(..., example="user", description="User role: user, guide, admin, super_admin.")
    is_active: bool = Field(True, example=True, description="Whether the account is active.")
    is_verified: bool = Field(False, example=True, description="Whether the email has been verified.")
    is_2fa_enabled: bool = Field(False, example=False, description="Whether two-factor authentication is enabled.")
    tier: Optional[str] = Field(None, example="gold", description="Loyalty tier: bronze, silver, gold, platinum.")
    points_balance: int = Field(0, example=4200, description="Current loyalty points balance.")
    phone: Optional[str] = Field(None, example="+254712345678", description="Phone number.")
    country: Optional[str] = Field(None, example="Kenya", description="Country of residence.")
    city: Optional[str] = Field(None, example="Nairobi", description="City of residence.")
    avatar_url: Optional[str] = Field(None, example="https://cdn.travelsaver.com/avatars/jane.jpg", description="Profile picture URL.")
    wallet_balance: Optional[float] = Field(None, example=5420.75, description="Current wallet balance (when included).")
    wallet_currency: str = Field("KES", example="KES", description="Wallet currency.")
    created_at: Optional[datetime] = Field(None, example="2025-08-20T10:00:00Z", description="Account creation timestamp.")

    class Config:
        from_attributes = True
