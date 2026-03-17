"""Pydantic response schemas for the TravelSaver API."""

from app.schemas.responses import (
    StandardResponse,
    PaginatedResponse,
    BookingResponse,
    BookingListResponse,
    WalletResponse,
    WalletBalanceResponse,
    TransactionResponse,
    TransactionListResponse,
    DestinationResponse,
    DestinationListResponse,
    SavingsGoalResponse,
    SavingsGoalListResponse,
    UserProfileResponse,
)

__all__ = [
    "StandardResponse",
    "PaginatedResponse",
    "BookingResponse",
    "BookingListResponse",
    "WalletResponse",
    "WalletBalanceResponse",
    "TransactionResponse",
    "TransactionListResponse",
    "DestinationResponse",
    "DestinationListResponse",
    "SavingsGoalResponse",
    "SavingsGoalListResponse",
    "UserProfileResponse",
]
