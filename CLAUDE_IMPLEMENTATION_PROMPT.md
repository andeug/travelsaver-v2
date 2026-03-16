# TravelSaver V2 — Enterprise Implementation Prompt for Claude Code

> **Run this prompt in Claude Code from the `/travelsaver-v2` directory.**
> This is a multi-phase, autonomous implementation. Execute all phases sequentially.
> Work autonomously — no need to ask for confirmation between steps.

---

## CONTEXT

TravelSaver V2 is an enterprise travel savings, booking, and tourism platform.
The project has 4 apps: **Backend** (FastAPI), **Admin Portal** (React), **Customer Website** (React), **Mobile App** (React Native Expo).

The codebase currently has UI shells, database models, and API endpoint files — but they are **not fully wired end-to-end**. There are critical architectural issues that must be fixed first.

**Target Market:** Kenya and East/Southern Africa first, then pan-African expansion.
**Brand:** TravelSaver — "Save Smart. Travel Far."
**Primary Color:** Teal (#0F766E) | Accent: Amber (#F59E0B)

---

## PHASE 0: CRITICAL FIXES (Do This First)

### 0.1 — Remove Duplicate Router Layer
The backend has TWO sets of route handlers:
- `/backend/app/api/v1/*.py` — **KEEP these** (fully implemented with DB queries)
- `/backend/app/routers/v1/*.py` — **DELETE this entire directory**

Then in `/backend/app/main.py`:
- Remove all imports from `app.routers.v1.*`
- Keep only imports from `app.api.v1.*`
- Ensure ALL 15 routers from `app.api.v1` are registered with prefix `/api/v1`

### 0.2 — Fix Database Dependency Consistency
In `/backend/app/core/database.py`, ensure there is ONE async session dependency:
```python
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker

engine = create_async_engine(settings.DATABASE_URL, echo=settings.DEBUG, pool_size=20, max_overflow=10)
async_session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
```

Then do a **global find-and-replace** across ALL `/backend/app/api/v1/*.py` files:
- Replace `get_async_session` → `get_db`
- Replace `from app.core.database import get_async_session` → `from app.core.database import get_db`
- Ensure every endpoint uses `db: AsyncSession = Depends(get_db)`

### 0.3 — Fix Model Imports
In `/backend/app/models/__init__.py`, ensure ALL models are imported so SQLAlchemy metadata picks them up:
```python
from app.models.user import User, UserProfile, StaffProfile, ActivityLog, UserRole
from app.models.destination import Destination, DestinationImage, Review
from app.models.booking import Booking, BookingStatus, BookingType, HotelBooking, FlightBooking, CarBooking, TravelInsurance
from app.models.savings import Wallet, WalletTransaction, SavingsGoal, Transaction, TransactionType
from app.models.reward import Tier, Reward, UserReward
from app.models.support import Ticket, TicketMessage, TicketStatus, TicketPriority, TicketCategory, FAQ, LiveChatSession, ChatMessage
from app.models.guide import TourismGuide, GuideBooking, GuideReview
from app.models.community import Post, Comment
from app.models.content import Page, Section, ThemeConfig, MediaAsset
from app.models.analytics import AnalyticsEvent, AIInsight, DataReport, EventType, InsightType
from app.models.notification import Notification
```

### 0.4 — Fix Wallet Model (Critical)
Ensure `/backend/app/models/savings.py` has a `Wallet` model if it doesn't already exist:
```python
class Wallet(Base):
    __tablename__ = "wallets"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), unique=True)
    balance = mapped_column(Float, default=0.0)
    currency = mapped_column(String(10), default="KES")
    is_frozen = mapped_column(Boolean, default=False)
    daily_limit = mapped_column(Float, default=500000.0)
    monthly_limit = mapped_column(Float, default=5000000.0)
    total_deposited = mapped_column(Float, default=0.0)
    total_withdrawn = mapped_column(Float, default=0.0)
    total_spent = mapped_column(Float, default=0.0)
    created_at = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    updated_at = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))
    user = relationship("User", back_populates="wallet")
    transactions = relationship("WalletTransaction", back_populates="wallet", order_by="WalletTransaction.created_at.desc()")

class WalletTransaction(Base):
    __tablename__ = "wallet_transactions"
    id = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    wallet_id = mapped_column(UUID(as_uuid=True), ForeignKey("wallets.id"))
    transaction_type = mapped_column(String(30))  # top_up, payment, transfer_in, transfer_out, cashback, refund
    amount = mapped_column(Float, nullable=False)
    balance_after = mapped_column(Float, nullable=False)
    description = mapped_column(String(500))
    reference = mapped_column(String(100), unique=True)
    status = mapped_column(String(20), default="completed")  # pending, completed, failed
    payment_method = mapped_column(String(50))  # mpesa, card, bank_transfer
    metadata_json = mapped_column(Text)
    created_at = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    wallet = relationship("Wallet", back_populates="transactions")
```

Add `wallet = relationship("Wallet", back_populates="user", uselist=False)` to the User model.

---

## PHASE 1: BACKEND — FULL API WIRING

### 1.1 — Auth API (`/backend/app/api/v1/auth.py`)
Ensure these endpoints work with real DB:
```
POST /api/v1/auth/register     — Create user + profile + wallet, return JWT tokens
POST /api/v1/auth/login        — Validate credentials, update last_login, return tokens
POST /api/v1/auth/refresh      — Refresh access token using refresh token
POST /api/v1/auth/logout       — Blacklist token in Redis
GET  /api/v1/auth/me           — Return full user profile with wallet balance
POST /api/v1/auth/change-password — Verify old password, update
POST /api/v1/auth/forgot-password — Generate reset token (log to console for demo)
POST /api/v1/auth/reset-password  — Validate token, set new password
```
- On register, auto-create UserProfile and Wallet with 0 balance and currency="KES"
- Log ActivityLog entry for login/register/password-change

### 1.2 — Users API (`/backend/app/api/v1/users.py`)
```
GET    /api/v1/users           — List users with pagination, search, filter by role/status/tier (staff only)
GET    /api/v1/users/{id}      — Full user detail with profile, wallet balance, booking count, savings total
PUT    /api/v1/users/{id}      — Update user profile (own profile or staff)
PATCH  /api/v1/users/{id}/role — Change user role (admin only)
PATCH  /api/v1/users/{id}/status — Activate/deactivate user (staff only)
GET    /api/v1/users/{id}/activity — Activity log with pagination
DELETE /api/v1/users/{id}      — Soft delete (super_admin only)
GET    /api/v1/users/me/dashboard — User dashboard summary (bookings, savings, wallet, rewards)
```

### 1.3 — Destinations API (`/backend/app/api/v1/destinations.py`)
```
GET    /api/v1/destinations           — List with search, filter by country/continent/price_range/climate/safety_score, sort by popularity/price/rating, pagination
GET    /api/v1/destinations/featured  — Top 8 featured destinations
GET    /api/v1/destinations/search    — Full-text search with autocomplete
GET    /api/v1/destinations/{id}      — Full detail with images, reviews, related destinations, available guides
POST   /api/v1/destinations           — Create destination (staff only)
PUT    /api/v1/destinations/{id}      — Update destination (staff only)
DELETE /api/v1/destinations/{id}      — Soft delete (admin only)
POST   /api/v1/destinations/{id}/reviews — Add review (must have completed booking there)
GET    /api/v1/destinations/{id}/reviews — List reviews with pagination
GET    /api/v1/destinations/countries  — List all countries with destination counts
GET    /api/v1/destinations/continents — List continents with counts
```

### 1.4 — Bookings API (`/backend/app/api/v1/bookings.py`)
```
POST   /api/v1/bookings              — Create booking (trip/hotel/flight/car/package/guide), deduct from wallet
GET    /api/v1/bookings              — List user bookings with status filter, date range, pagination
GET    /api/v1/bookings/my           — Alias for current user's bookings
GET    /api/v1/bookings/{id}         — Full booking detail with hotel/flight/car/insurance nested
PUT    /api/v1/bookings/{id}         — Update booking dates/details (if pending)
PATCH  /api/v1/bookings/{id}/cancel  — Cancel booking, initiate refund to wallet
PATCH  /api/v1/bookings/{id}/confirm — Confirm booking (staff)
PATCH  /api/v1/bookings/{id}/status  — Update status (staff)
GET    /api/v1/bookings/stats        — Booking statistics for admin dashboard
POST   /api/v1/bookings/{id}/insurance — Add travel insurance to booking
```
- On booking creation: User can pay via wallet balance OR direct payment (M-Pesa, Card, PayPal). If wallet: validate balance, deduct, create WalletTransaction. If direct: process through PaymentService, then create WalletTransaction record. Award reward points (1 point per 100 KES). Log activity.
- On cancellation: refund 90% to original payment method. If paid via wallet → refund to wallet. If paid via M-Pesa → create pending refund (staff processes). If paid via Card → auto-refund to card. If paid via PayPal → auto-refund to PayPal. Create refund WalletTransaction in all cases.

### 1.5 — Wallet & Payments API (`/backend/app/api/v1/wallet.py`)
```
GET    /api/v1/wallet                          — Get wallet balance, limits, frozen status
GET    /api/v1/wallet/balance                  — Quick balance check
POST   /api/v1/wallet/top-up                   — Add funds (multi-gateway: M-Pesa, Card, PayPal, Bank Transfer)
POST   /api/v1/wallet/pay                      — Make payment (for bookings, guide fees)
POST   /api/v1/wallet/transfer                 — Transfer to another user's wallet by email
GET    /api/v1/wallet/transactions             — Transaction history with filters (type, date range, payment_method), pagination
GET    /api/v1/wallet/transactions/{id}        — Transaction detail
GET    /api/v1/wallet/stats                    — Monthly spending breakdown, top categories, by payment method
PATCH  /api/v1/wallet/freeze                   — Freeze wallet (staff/self)
PATCH  /api/v1/wallet/unfreeze                 — Unfreeze wallet (staff only)
GET    /api/v1/wallet/payment-methods           — List saved payment methods for user
POST   /api/v1/wallet/payment-methods           — Save a new payment method (card details tokenized, PayPal email)
DELETE /api/v1/wallet/payment-methods/{id}      — Remove saved payment method
POST   /api/v1/wallet/admin/initiate-top-up     — Staff initiates top-up for a customer (staff only)
POST   /api/v1/wallet/admin/initiate-refund     — Staff initiates refund to customer wallet (staff only)
POST   /api/v1/wallet/admin/adjust-balance       — Staff manual balance adjustment with reason (admin only)
```

**Payment Gateway Integration (create `/backend/app/services/payment_service.py`):**

The payment service must support ALL of the following gateways with a unified interface:

```python
class PaymentGateway(str, Enum):
    MPESA = "mpesa"
    VISA = "visa"
    MASTERCARD = "mastercard"
    PAYPAL = "paypal"
    BANK_TRANSFER = "bank_transfer"

class PaymentStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    REFUNDED = "refunded"

class PaymentService:
    async def initiate_payment(self, user_id, amount, currency, gateway, metadata) -> PaymentResult
    async def verify_payment(self, reference) -> PaymentResult
    async def process_refund(self, transaction_id, amount, reason) -> PaymentResult
    async def get_payment_status(self, reference) -> PaymentStatus
```

**1. M-Pesa (Safaricom) — Primary for Kenya:**
- Model: STK Push simulation
- Endpoint: `POST /api/v1/payments/mpesa/stk-push` — Initiates STK push to user's phone
- Endpoint: `POST /api/v1/payments/mpesa/callback` — Webhook receives M-Pesa callback (simulated)
- Endpoint: `GET /api/v1/payments/mpesa/status/{checkout_request_id}` — Check STK push status
- Flow: User enters phone number (format: 254XXXXXXXXX) → STK push initiated → 3-second simulated delay → callback confirms → wallet credited
- Seed data: Paybill Number 174379, Account: user email, Till: 5893302
- Transaction codes format: "QKJ7H2DLMN" (10-char alphanumeric like real M-Pesa)
- For demo mode: Auto-complete after 3 seconds without real Safaricom API

**2. Card Payments (Visa/Mastercard):**
- Model: Stripe-style tokenized card processing simulation
- Endpoint: `POST /api/v1/payments/card/charge` — Process card payment
- Endpoint: `POST /api/v1/payments/card/tokenize` — Save card as token (last 4 digits + brand stored, not full number)
- Endpoint: `GET /api/v1/payments/card/saved` — List saved cards for user
- Endpoint: `DELETE /api/v1/payments/card/{token_id}` — Remove saved card
- Flow: User enters card details → tokenized → charged → wallet credited
- Support: Visa, Mastercard, Amex, Discover
- For demo: Accept test cards (4242424242424242 = Visa success, 5555555555554444 = MC success, 4000000000000002 = decline)
- 3D Secure simulation: return `requires_action` for amounts > 50,000 KES, then auto-confirm
- Fees: 2.9% + 30 KES processing fee (shown to user before confirming)
- Transaction references format: "TS-CARD-{uuid[:8].upper()}"

**3. PayPal:**
- Model: PayPal checkout simulation
- Endpoint: `POST /api/v1/payments/paypal/create-order` — Create PayPal order, return approval URL
- Endpoint: `POST /api/v1/payments/paypal/capture` — Capture approved PayPal payment
- Endpoint: `GET /api/v1/payments/paypal/status/{order_id}` — Check order status
- Flow: User clicks "Pay with PayPal" → redirect to PayPal approval page (simulated) → return to app → capture payment → wallet credited
- For demo: Auto-approve after redirect simulation, use sandbox PayPal emails
- Currency conversion: PayPal processes in USD, auto-convert to KES at rate ~153 KES/USD (configurable)
- Fees: 3.49% + 49 KES for cross-border
- Transaction references format: "TS-PP-{uuid[:8].upper()}"

**4. Bank Transfer:**
- Model: Manual bank transfer with verification
- Endpoint: `POST /api/v1/payments/bank/initiate` — Generate bank transfer instructions
- Endpoint: `POST /api/v1/payments/bank/confirm` — Staff confirms receipt (staff only)
- Flow: User gets bank details (Account: TravelSaver Ltd, Bank: KCB Kenya, Acc: 1234567890, Branch: Nairobi) → transfers manually → staff verifies and confirms
- For demo: Auto-confirm after 5 seconds in demo mode
- Transaction references format: "TS-BNK-{uuid[:8].upper()}"

**Payment Methods Database Model (add to models):**
```python
class PaymentMethod(Base):
    __tablename__ = "payment_methods"
    id = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID, ForeignKey("users.id"))
    method_type = mapped_column(String(20))  # mpesa, visa, mastercard, paypal, bank
    label = mapped_column(String(100))  # "Visa ending 4242", "M-Pesa 0712***890", "PayPal john@..."
    details_json = mapped_column(Text)  # Encrypted/tokenized: {"last4": "4242", "brand": "visa", "exp": "12/28"} or {"phone": "254712345890"} or {"paypal_email": "..."}
    is_default = mapped_column(Boolean, default=False)
    is_active = mapped_column(Boolean, default=True)
    created_at = mapped_column(DateTime(timezone=True), default=now)
```

**Admin Staff Payment Actions:**
- Staff can view all user payment methods (masked)
- Staff can initiate top-ups on behalf of users (for walk-in customers or phone support)
- Staff can process manual refunds with reason logging
- Staff can adjust wallet balance with admin audit trail
- All staff-initiated actions log to ActivityLog with staff user_id and reason

**Validation & Security Rules:**
- Validate daily/monthly limits on ALL top-up methods
- Rate limit: max 10 payment attempts per hour per user
- Generate unique reference per gateway: "TS-{GATEWAY}-{uuid[:8].upper()}"
- All transactions update balance_after field
- Card numbers NEVER stored — only tokenized last 4 digits + brand
- PayPal emails stored but display masked in UI
- M-Pesa phone numbers stored but display masked (0712***890)
- All payment events logged to AnalyticsEvent with gateway info

### 1.16 — Payment Gateway Service (`/backend/app/services/payment_service.py`)

This is the **core payment orchestration layer** — a standalone service that ALL payment flows route through. Every wallet top-up, booking payment, guide booking, and refund uses this service. It must be fully implemented, not a stub.

```python
# /backend/app/services/payment_service.py

from enum import Enum
from pydantic import BaseModel
from typing import Optional
import uuid, json, asyncio
from datetime import datetime, timezone
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

class PaymentGateway(str, Enum):
    MPESA = "mpesa"
    VISA = "visa"
    MASTERCARD = "mastercard"
    PAYPAL = "paypal"
    BANK_TRANSFER = "bank_transfer"
    WALLET = "wallet"  # Internal wallet-to-wallet

class PaymentStatus(str, Enum):
    INITIATED = "initiated"
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    REFUNDED = "refunded"
    REQUIRES_ACTION = "requires_action"  # 3D Secure, M-Pesa STK confirm

class PaymentRequest(BaseModel):
    user_id: str
    amount: float
    currency: str = "KES"
    gateway: PaymentGateway
    description: str
    metadata: dict = {}
    # Gateway-specific fields:
    phone_number: Optional[str] = None      # M-Pesa
    card_token: Optional[str] = None        # Saved card
    card_number: Optional[str] = None       # New card (only for tokenization)
    card_expiry: Optional[str] = None
    card_cvv: Optional[str] = None
    card_holder: Optional[str] = None
    paypal_email: Optional[str] = None      # PayPal
    save_method: bool = False               # Save payment method for future use

class PaymentResult(BaseModel):
    success: bool
    reference: str
    gateway: PaymentGateway
    status: PaymentStatus
    amount: float
    currency: str
    fee: float = 0.0
    net_amount: float  # amount - fee
    gateway_reference: Optional[str] = None  # M-Pesa code, Stripe charge ID, PayPal order ID
    requires_action: bool = False
    action_url: Optional[str] = None  # 3D Secure URL, PayPal approval URL
    message: str = ""
    created_at: datetime

class PaymentService:
    """
    Unified payment orchestration service.
    Routes to appropriate gateway handler based on payment method.
    In DEMO MODE: simulates all gateways without real API calls.
    """

    def __init__(self, db: AsyncSession):
        self.db = db
        self.demo_mode = True  # Toggle for real vs simulated payments

    async def initiate_payment(self, request: PaymentRequest) -> PaymentResult:
        """Route payment to appropriate gateway and process."""
        reference = f"TS-{request.gateway.value.upper()[:3]}-{uuid.uuid4().hex[:8].upper()}"

        if request.gateway == PaymentGateway.MPESA:
            return await self._process_mpesa(request, reference)
        elif request.gateway in (PaymentGateway.VISA, PaymentGateway.MASTERCARD):
            return await self._process_card(request, reference)
        elif request.gateway == PaymentGateway.PAYPAL:
            return await self._process_paypal(request, reference)
        elif request.gateway == PaymentGateway.BANK_TRANSFER:
            return await self._process_bank_transfer(request, reference)
        elif request.gateway == PaymentGateway.WALLET:
            return await self._process_wallet(request, reference)
        else:
            raise ValueError(f"Unsupported gateway: {request.gateway}")

    async def verify_payment(self, reference: str) -> PaymentResult:
        """Check status of a pending payment."""
        # Look up PaymentTransaction by reference
        # Return current status
        pass

    async def process_refund(self, transaction_id: str, amount: float, reason: str, staff_id: str = None) -> PaymentResult:
        """Process refund back to original payment method."""
        # Look up original transaction
        # Route refund to appropriate gateway
        # If M-Pesa: create reversal request (simulated)
        # If Card: process card refund (simulated)
        # If PayPal: create PayPal refund (simulated)
        # If Bank: flag for manual processing
        # Credit user's wallet
        # Log to ActivityLog
        pass

    async def _process_mpesa(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """
        M-Pesa STK Push simulation.
        In demo mode: auto-completes after creating the record.
        In production: would call Safaricom Daraja API.
        """
        fee = 0.0  # M-Pesa has no fee for paybill
        gateway_ref = ''.join(random.choices('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', k=10))
        # Simulate: create pending transaction, then auto-complete
        # In production: call Daraja API STK push, await callback
        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.MPESA,
            status=PaymentStatus.COMPLETED, amount=request.amount, currency=request.currency,
            fee=fee, net_amount=request.amount - fee, gateway_reference=gateway_ref,
            message=f"M-Pesa payment confirmed. Code: {gateway_ref}", created_at=datetime.now(timezone.utc)
        )

    async def _process_card(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """
        Card payment simulation (Visa/Mastercard/Amex).
        Demo test cards: 4242424242424242 (success), 4000000000000002 (decline)
        Applies 2.9% + 30 KES processing fee.
        3D Secure required for amounts > 50,000 KES.
        """
        fee = round(request.amount * 0.029 + 30, 2)
        requires_3ds = request.amount > 50000

        if request.card_number and request.card_number.replace(' ', '') == '4000000000000002':
            return PaymentResult(
                success=False, reference=reference, gateway=request.gateway,
                status=PaymentStatus.FAILED, amount=request.amount, currency=request.currency,
                fee=0, net_amount=0, message="Card declined. Insufficient funds.", created_at=datetime.now(timezone.utc)
            )

        if request.save_method and request.card_number:
            # Save tokenized card (store only last 4 + brand)
            pass

        return PaymentResult(
            success=True, reference=reference, gateway=request.gateway,
            status=PaymentStatus.COMPLETED, amount=request.amount, currency=request.currency,
            fee=fee, net_amount=request.amount - fee,
            gateway_reference=f"ch_{uuid.uuid4().hex[:24]}",
            requires_action=requires_3ds, message="Card payment successful.", created_at=datetime.now(timezone.utc)
        )

    async def _process_paypal(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """
        PayPal checkout simulation.
        Converts KES to USD at configurable rate (default 153 KES/USD).
        Fee: 3.49% + 49 KES.
        """
        exchange_rate = 153.0
        usd_amount = round(request.amount / exchange_rate, 2)
        fee = round(request.amount * 0.0349 + 49, 2)

        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.PAYPAL,
            status=PaymentStatus.COMPLETED, amount=request.amount, currency=request.currency,
            fee=fee, net_amount=request.amount - fee,
            gateway_reference=f"PAYPAL-{uuid.uuid4().hex[:12].upper()}",
            message=f"PayPal payment of USD {usd_amount} (KES {request.amount}) confirmed.", created_at=datetime.now(timezone.utc)
        )

    async def _process_bank_transfer(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """
        Bank transfer — generates instructions, marks as pending.
        Staff manually confirms receipt, or auto-confirms in demo mode after 5 seconds.
        """
        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.BANK_TRANSFER,
            status=PaymentStatus.PENDING, amount=request.amount, currency=request.currency,
            fee=0, net_amount=request.amount,
            message="Bank transfer instructions generated. Transfer will be confirmed upon receipt.",
            created_at=datetime.now(timezone.utc),
            metadata={"bank": "KCB Bank Kenya", "account": "1234567890", "name": "TravelSaver Ltd", "branch": "Nairobi Main"}
        )

    async def _process_wallet(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """Internal wallet balance payment. Deduct from wallet."""
        # Check balance, deduct, create transaction
        pass
```

**Payment Transaction Model (add to models):**
```python
class PaymentTransaction(Base):
    __tablename__ = "payment_transactions"
    id = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID, ForeignKey("users.id"))
    reference = mapped_column(String(50), unique=True, index=True)
    gateway = mapped_column(String(20))  # mpesa, visa, mastercard, paypal, bank_transfer, wallet
    gateway_reference = mapped_column(String(100))  # External ref (M-Pesa code, Stripe ID, PayPal order)
    transaction_type = mapped_column(String(20))  # top_up, payment, refund, transfer
    amount = mapped_column(Float)
    fee = mapped_column(Float, default=0.0)
    net_amount = mapped_column(Float)
    currency = mapped_column(String(10), default="KES")
    status = mapped_column(String(20), default="pending")
    description = mapped_column(String(500))
    metadata_json = mapped_column(Text)
    initiated_by = mapped_column(UUID, nullable=True)  # staff ID if staff-initiated
    refund_of = mapped_column(UUID, nullable=True)  # original transaction if this is a refund
    created_at = mapped_column(DateTime(timezone=True), default=now)
    completed_at = mapped_column(DateTime(timezone=True), nullable=True)
```

**Payment API Routes (`/backend/app/api/v1/payments.py` — NEW FILE):**
```
POST   /api/v1/payments/mpesa/stk-push              — Initiate M-Pesa STK push
POST   /api/v1/payments/mpesa/callback               — M-Pesa callback webhook (no auth)
GET    /api/v1/payments/mpesa/status/{checkout_id}    — Check STK push status

POST   /api/v1/payments/card/charge                   — Process card payment
POST   /api/v1/payments/card/tokenize                 — Save card token
GET    /api/v1/payments/card/saved                    — List saved cards
DELETE /api/v1/payments/card/{token_id}               — Remove saved card

POST   /api/v1/payments/paypal/create-order           — Create PayPal order
POST   /api/v1/payments/paypal/capture                — Capture PayPal payment
GET    /api/v1/payments/paypal/status/{order_id}      — Check PayPal order status

POST   /api/v1/payments/bank/initiate                 — Generate bank transfer instructions
POST   /api/v1/payments/bank/confirm                  — Staff confirms bank transfer receipt (staff only)

GET    /api/v1/payments/methods                       — List user's saved payment methods
POST   /api/v1/payments/methods                       — Save payment method
DELETE /api/v1/payments/methods/{id}                  — Remove payment method
PATCH  /api/v1/payments/methods/{id}/default          — Set as default payment method

POST   /api/v1/payments/admin/initiate                — Staff initiates payment on behalf of user (staff only)
POST   /api/v1/payments/admin/refund                  — Staff processes refund (staff only)
POST   /api/v1/payments/admin/adjust                  — Admin manual balance adjustment (admin only)
GET    /api/v1/payments/admin/transactions             — All transactions across all users (staff only)
GET    /api/v1/payments/admin/reconciliation           — Payment reconciliation report (finance_manager only)
```

Register this new router in main.py: `app.include_router(payments_router, prefix="/api/v1/payments", tags=["Payments"])`

---

### 1.17 — Communication Service (`/backend/app/services/communication_service.py`)

This is the **unified communication orchestration layer** for ALL user notifications across channels. Every booking confirmation, payment receipt, savings milestone, support reply, and promotional message routes through this service.

```python
# /backend/app/services/communication_service.py

from enum import Enum
from typing import Optional, List
from pydantic import BaseModel

class Channel(str, Enum):
    EMAIL = "email"
    SMS = "sms"
    PUSH_NOTIFICATION = "push"
    IN_APP = "in_app"
    WHATSAPP = "whatsapp"

class MessagePriority(str, Enum):
    LOW = "low"          # Marketing, tips
    MEDIUM = "medium"    # Savings milestones, community
    HIGH = "high"        # Booking confirmations, payments
    CRITICAL = "critical"  # Security alerts, refunds

class MessageTemplate(str, Enum):
    # Transactional
    WELCOME = "welcome"
    EMAIL_VERIFICATION = "email_verification"
    PASSWORD_RESET = "password_reset"
    BOOKING_CONFIRMED = "booking_confirmed"
    BOOKING_CANCELLED = "booking_cancelled"
    BOOKING_REMINDER = "booking_reminder"  # 3 days before travel
    PAYMENT_RECEIVED = "payment_received"
    PAYMENT_FAILED = "payment_failed"
    REFUND_PROCESSED = "refund_processed"
    WALLET_TOP_UP = "wallet_top_up"
    WALLET_LOW_BALANCE = "wallet_low_balance"  # Below 1000 KES
    SAVINGS_DEPOSIT = "savings_deposit"
    SAVINGS_MILESTONE = "savings_milestone"  # 25%, 50%, 75%, 100%
    SAVINGS_GOAL_COMPLETE = "savings_goal_complete"
    GUIDE_BOOKED = "guide_booked"
    TICKET_CREATED = "ticket_created"
    TICKET_REPLY = "ticket_reply"
    TICKET_RESOLVED = "ticket_resolved"
    TIER_UPGRADE = "tier_upgrade"
    REWARD_REDEEMED = "reward_redeemed"
    # Promotional
    NEW_DESTINATION = "new_destination"
    PRICE_DROP = "price_drop"
    TRAVEL_TIPS = "travel_tips"
    SAVINGS_STREAK = "savings_streak"
    TRAVEL_BUDDY_MATCH = "travel_buddy_match"

class SendMessageRequest(BaseModel):
    user_id: str
    template: MessageTemplate
    channels: List[Channel]
    priority: MessagePriority = MessagePriority.MEDIUM
    data: dict = {}  # Template variables: {name, amount, destination, booking_ref, etc.}
    scheduled_at: Optional[str] = None  # ISO datetime for scheduled messages

class CommunicationService:
    """
    Unified communication service. Routes messages to appropriate channels.
    In DEMO MODE: logs all messages to DB and console instead of sending.
    """

    def __init__(self, db):
        self.db = db
        self.demo_mode = True

    async def send(self, request: SendMessageRequest) -> dict:
        """Send message across all specified channels."""
        results = {}
        for channel in request.channels:
            if channel == Channel.EMAIL:
                results["email"] = await self._send_email(request)
            elif channel == Channel.SMS:
                results["sms"] = await self._send_sms(request)
            elif channel == Channel.PUSH_NOTIFICATION:
                results["push"] = await self._send_push(request)
            elif channel == Channel.IN_APP:
                results["in_app"] = await self._send_in_app(request)
            elif channel == Channel.WHATSAPP:
                results["whatsapp"] = await self._send_whatsapp(request)

        # Log to communication_logs table
        await self._log_message(request, results)
        return results

    async def send_transactional(self, user_id: str, template: MessageTemplate, data: dict):
        """Convenience: send transactional message to ALL user's enabled channels."""
        # Look up user's notification preferences
        # Default: email + in_app for all, SMS for payments, push for bookings
        channels = await self._get_user_channels(user_id, template)
        return await self.send(SendMessageRequest(
            user_id=user_id, template=template, channels=channels,
            priority=MessagePriority.HIGH, data=data
        ))

    async def broadcast(self, template: MessageTemplate, data: dict, user_filter: dict = None):
        """Send to multiple users (promotions, new destinations, announcements)."""
        # Query users matching filter (or all active users)
        # Queue messages for batch sending
        pass

    async def _send_email(self, request: SendMessageRequest) -> dict:
        """
        Email sending via SMTP or API (SendGrid/Mailgun simulation).
        Uses HTML templates with TravelSaver branding.
        """
        template_content = self._render_template(request.template, request.data, "email")
        # In demo mode: log to CommunicationLog table, print to console
        # In production: send via SMTP/SendGrid
        return {"sent": True, "message_id": f"email-{uuid.uuid4().hex[:8]}"}

    async def _send_sms(self, request: SendMessageRequest) -> dict:
        """
        SMS sending via Africa's Talking / Twilio simulation.
        Short messages, max 160 chars.
        For Kenya: use Africa's Talking sandbox.
        """
        template_content = self._render_template(request.template, request.data, "sms")
        # In demo mode: log to CommunicationLog table
        return {"sent": True, "message_id": f"sms-{uuid.uuid4().hex[:8]}"}

    async def _send_push(self, request: SendMessageRequest) -> dict:
        """
        Push notification via Expo Push / Firebase FCM simulation.
        Title + body + optional action URL.
        """
        template_content = self._render_template(request.template, request.data, "push")
        # In demo mode: log to CommunicationLog table
        return {"sent": True, "message_id": f"push-{uuid.uuid4().hex[:8]}"}

    async def _send_in_app(self, request: SendMessageRequest) -> dict:
        """Create Notification record in DB for in-app notification center."""
        template_content = self._render_template(request.template, request.data, "in_app")
        # Create Notification model instance
        notification = Notification(
            user_id=request.user_id,
            title=template_content["title"],
            message=template_content["body"],
            notification_type=request.template.value,
            action_url=template_content.get("action_url"),
        )
        self.db.add(notification)
        return {"sent": True, "notification_id": str(notification.id)}

    async def _send_whatsapp(self, request: SendMessageRequest) -> dict:
        """
        WhatsApp Business API simulation.
        Uses approved message templates for transactional messages.
        """
        template_content = self._render_template(request.template, request.data, "whatsapp")
        return {"sent": True, "message_id": f"wa-{uuid.uuid4().hex[:8]}"}

    def _render_template(self, template: MessageTemplate, data: dict, channel: str) -> dict:
        """Render message template with data for specific channel."""
        templates = {
            MessageTemplate.BOOKING_CONFIRMED: {
                "email": {
                    "subject": "Booking Confirmed! 🎉 Ref: {booking_ref}",
                    "body": "Hi {name},\n\nYour booking to {destination} has been confirmed!\n\nRef: {booking_ref}\nDates: {start_date} - {end_date}\nAmount: KES {amount:,.0f}\n\nHappy travels!\nTravelSaver Team",
                    "action_url": "/bookings/{booking_id}"
                },
                "sms": {
                    "body": "TravelSaver: Booking {booking_ref} to {destination} confirmed! KES {amount:,.0f}. View: travelsaver.com/bookings/{booking_id}"
                },
                "push": {
                    "title": "Booking Confirmed! ✈️",
                    "body": "Your trip to {destination} is booked! Ref: {booking_ref}",
                    "action_url": "/bookings/{booking_id}"
                },
                "in_app": {
                    "title": "Booking Confirmed",
                    "body": "Your booking to {destination} (Ref: {booking_ref}) is confirmed for {start_date}.",
                    "action_url": "/bookings/{booking_id}"
                },
                "whatsapp": {
                    "body": "✈️ *TravelSaver Booking Confirmed*\n\nHi {name}! Your trip to *{destination}* is booked.\n\n📋 Ref: {booking_ref}\n📅 {start_date} - {end_date}\n💰 KES {amount:,.0f}\n\nManage: travelsaver.com/bookings/{booking_id}"
                }
            },
            MessageTemplate.PAYMENT_RECEIVED: {
                "email": {
                    "subject": "Payment Received - KES {amount:,.0f}",
                    "body": "Hi {name},\n\nWe received your payment of KES {amount:,.0f} via {payment_method}.\n\nRef: {reference}\nNew Balance: KES {balance:,.0f}\n\nTravelSaver Team",
                    "action_url": "/wallet"
                },
                "sms": {
                    "body": "TravelSaver: KES {amount:,.0f} received via {payment_method}. Ref: {reference}. Balance: KES {balance:,.0f}"
                },
                "push": {
                    "title": "Payment Received 💰",
                    "body": "KES {amount:,.0f} added to your wallet via {payment_method}",
                    "action_url": "/wallet"
                },
                "in_app": {
                    "title": "Payment Received",
                    "body": "KES {amount:,.0f} received via {payment_method}. Balance: KES {balance:,.0f}",
                    "action_url": "/wallet"
                },
                "whatsapp": {
                    "body": "💰 *TravelSaver Payment Received*\n\nKES {amount:,.0f} via {payment_method}\nRef: {reference}\nBalance: KES {balance:,.0f}"
                }
            },
            MessageTemplate.SAVINGS_MILESTONE: {
                "email": {
                    "subject": "🎯 Savings Milestone: {milestone}% of your {goal_name} goal!",
                    "body": "Congratulations {name}!\n\nYou've reached {milestone}% of your {goal_name} savings goal!\n\nSaved: KES {saved:,.0f} / KES {target:,.0f}\n\nKeep going, {destination} awaits!\n\nTravelSaver Team",
                    "action_url": "/savings/{goal_id}"
                },
                "sms": {
                    "body": "TravelSaver: 🎯 {milestone}% of {goal_name}! KES {saved:,.0f}/{target:,.0f}. Keep saving!"
                },
                "push": {
                    "title": "Savings Milestone! 🎯",
                    "body": "You're {milestone}% toward {goal_name}! KES {saved:,.0f} saved.",
                    "action_url": "/savings/{goal_id}"
                },
                "in_app": {
                    "title": "Savings Milestone Reached!",
                    "body": "You've reached {milestone}% of your {goal_name} goal (KES {saved:,.0f}/{target:,.0f})",
                    "action_url": "/savings/{goal_id}"
                },
                "whatsapp": {
                    "body": "🎯 *Savings Milestone!*\n\n{milestone}% of *{goal_name}*!\n💰 KES {saved:,.0f} / KES {target:,.0f}\n\n{destination} is getting closer! 🌍"
                }
            },
            # Add ALL other templates with all channel variants...
            # WELCOME, EMAIL_VERIFICATION, PASSWORD_RESET, BOOKING_CANCELLED,
            # BOOKING_REMINDER, PAYMENT_FAILED, REFUND_PROCESSED, WALLET_TOP_UP,
            # WALLET_LOW_BALANCE, SAVINGS_DEPOSIT, SAVINGS_GOAL_COMPLETE,
            # GUIDE_BOOKED, TICKET_CREATED, TICKET_REPLY, TICKET_RESOLVED,
            # TIER_UPGRADE, REWARD_REDEEMED, NEW_DESTINATION, PRICE_DROP,
            # TRAVEL_TIPS, SAVINGS_STREAK, TRAVEL_BUDDY_MATCH
        }
        channel_template = templates.get(template, {}).get(channel, {"title": str(template), "body": str(data)})
        # Format with data
        rendered = {}
        for key, val in channel_template.items():
            try:
                rendered[key] = val.format(**data)
            except (KeyError, IndexError):
                rendered[key] = val
        return rendered

    async def _get_user_channels(self, user_id: str, template: MessageTemplate) -> List[Channel]:
        """Get user's preferred notification channels based on preferences and message type."""
        # Look up user notification preferences from UserProfile
        # Default channel mapping:
        transactional_channels = {
            MessageTemplate.BOOKING_CONFIRMED: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
            MessageTemplate.PAYMENT_RECEIVED: [Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
            MessageTemplate.PAYMENT_FAILED: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
            MessageTemplate.REFUND_PROCESSED: [Channel.EMAIL, Channel.SMS, Channel.IN_APP],
            MessageTemplate.WALLET_TOP_UP: [Channel.SMS, Channel.IN_APP],
            MessageTemplate.SAVINGS_MILESTONE: [Channel.PUSH_NOTIFICATION, Channel.IN_APP],
            MessageTemplate.SAVINGS_GOAL_COMPLETE: [Channel.EMAIL, Channel.PUSH_NOTIFICATION, Channel.IN_APP],
            MessageTemplate.TICKET_REPLY: [Channel.EMAIL, Channel.IN_APP],
            MessageTemplate.BOOKING_REMINDER: [Channel.EMAIL, Channel.SMS, Channel.PUSH_NOTIFICATION],
            MessageTemplate.PASSWORD_RESET: [Channel.EMAIL],
        }
        return transactional_channels.get(template, [Channel.IN_APP])

    async def _log_message(self, request: SendMessageRequest, results: dict):
        """Log all communication to CommunicationLog table."""
        log = CommunicationLog(
            user_id=request.user_id,
            template=request.template.value,
            channels=json.dumps(request.channels),
            priority=request.priority.value,
            data_json=json.dumps(request.data),
            results_json=json.dumps(results),
        )
        self.db.add(log)
```

**Communication Log Model (add to models):**
```python
class CommunicationLog(Base):
    __tablename__ = "communication_logs"
    id = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID, ForeignKey("users.id"))
    template = mapped_column(String(50))
    channels = mapped_column(Text)  # JSON list: ["email", "sms", "push"]
    priority = mapped_column(String(20))
    data_json = mapped_column(Text)
    results_json = mapped_column(Text)
    status = mapped_column(String(20), default="sent")  # sent, failed, scheduled
    scheduled_at = mapped_column(DateTime(timezone=True), nullable=True)
    created_at = mapped_column(DateTime(timezone=True), default=now)

class NotificationPreference(Base):
    __tablename__ = "notification_preferences"
    id = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID, ForeignKey("users.id"), unique=True)
    email_enabled = mapped_column(Boolean, default=True)
    sms_enabled = mapped_column(Boolean, default=True)
    push_enabled = mapped_column(Boolean, default=True)
    whatsapp_enabled = mapped_column(Boolean, default=False)
    marketing_enabled = mapped_column(Boolean, default=True)
    booking_alerts = mapped_column(Boolean, default=True)
    payment_alerts = mapped_column(Boolean, default=True)
    savings_alerts = mapped_column(Boolean, default=True)
    community_alerts = mapped_column(Boolean, default=True)
    quiet_hours_start = mapped_column(String(5), default="22:00")  # Don't send SMS/Push between these hours
    quiet_hours_end = mapped_column(String(5), default="07:00")
```

**Communication API Routes (`/backend/app/api/v1/communications.py` — NEW FILE):**
```
GET    /api/v1/communications/preferences        — Get user notification preferences
PUT    /api/v1/communications/preferences        — Update notification preferences
GET    /api/v1/communications/history             — User's communication log (paginated)
POST   /api/v1/communications/admin/send          — Staff sends message to user (staff only)
POST   /api/v1/communications/admin/broadcast     — Admin broadcasts to user segment (admin only)
GET    /api/v1/communications/admin/logs           — All communication logs (staff only)
GET    /api/v1/communications/admin/stats          — Delivery stats by channel (staff only)
POST   /api/v1/communications/admin/test           — Send test message (staff only, for verifying templates)
```

Register this router in main.py: `app.include_router(communications_router, prefix="/api/v1/communications", tags=["Communications"])`

Also register ALL new routers created in Phase 9 in main.py:
```python
from app.api.v1 import payments, communications, buddies, weather, gamification, group_savings, price_alerts, insurance, carbon, search, wishlist, currency

app.include_router(payments.router, prefix="/api/v1/payments", tags=["Payments"])
app.include_router(communications.router, prefix="/api/v1/communications", tags=["Communications"])
app.include_router(buddies.router, prefix="/api/v1/buddies", tags=["Travel Buddies"])
app.include_router(weather.router, prefix="/api/v1/weather", tags=["Weather"])
app.include_router(gamification.router, prefix="/api/v1/gamification", tags=["Gamification"])
app.include_router(group_savings.router, prefix="/api/v1/group-savings", tags=["Group Savings"])
app.include_router(price_alerts.router, prefix="/api/v1/price-alerts", tags=["Price Alerts"])
app.include_router(insurance.router, prefix="/api/v1/insurance", tags=["Insurance"])
app.include_router(carbon.router, prefix="/api/v1/carbon", tags=["Carbon Footprint"])
app.include_router(search.router, prefix="/api/v1/search", tags=["Search"])
app.include_router(wishlist.router, prefix="/api/v1/wishlist", tags=["Wishlist"])
app.include_router(currency.router, prefix="/api/v1/currency", tags=["Currency"])
```

**Integration Points — CommunicationService must be called from:**
1. `auth.py` → On register: send WELCOME (email + push + in_app)
2. `auth.py` → On forgot-password: send PASSWORD_RESET (email only)
3. `bookings.py` → On create: send BOOKING_CONFIRMED (email + sms + push + in_app)
4. `bookings.py` → On cancel: send BOOKING_CANCELLED (email + sms + in_app)
5. `wallet.py` → On top-up: send WALLET_TOP_UP (sms + in_app) via the payment method name
6. `wallet.py` → On payment: send PAYMENT_RECEIVED (sms + push + in_app)
7. `savings.py` → On deposit: check milestone, send SAVINGS_MILESTONE if crossed (push + in_app)
8. `savings.py` → On goal complete: send SAVINGS_GOAL_COMPLETE (email + push + in_app)
9. `guides.py` → On guide booked: send GUIDE_BOOKED (email + sms + in_app)
10. `support.py` → On ticket reply: send TICKET_REPLY (email + in_app)
11. `support.py` → On ticket resolved: send TICKET_RESOLVED (email + in_app)
12. `rewards.py` → On tier upgrade: send TIER_UPGRADE (email + push + in_app)
13. `rewards.py` → On redeem: send REWARD_REDEEMED (email + in_app)
14. `payments.py` → On payment failed: send PAYMENT_FAILED (email + sms + push + in_app)
15. `payments.py` → On refund: send REFUND_PROCESSED (email + sms + in_app)

**Seed Data for Communications:**
- Seed NotificationPreference for all demo users (defaults enabled)
- Seed 50+ CommunicationLog entries showing recent messages sent across channels
- Mix of email, SMS, push, and in_app across booking/payment/savings templates

---

### 1.6 — Savings API (`/backend/app/api/v1/savings.py`)
```
GET    /api/v1/savings                — List all savings goals for current user
POST   /api/v1/savings                — Create savings goal (name, target, destination_id, deadline)
GET    /api/v1/savings/{id}           — Goal detail with transaction history
PUT    /api/v1/savings/{id}           — Update goal details
DELETE /api/v1/savings/{id}           — Delete goal (only if balance is 0)
POST   /api/v1/savings/{id}/deposit   — Deposit from wallet into savings goal
POST   /api/v1/savings/{id}/withdraw  — Withdraw from savings goal back to wallet
GET    /api/v1/savings/dashboard      — Total saved, goals summary, milestones reached
PATCH  /api/v1/savings/{id}/auto-save — Enable/disable auto-save with amount and frequency
```
- Deposits: deduct from wallet, add to savings goal current_amount
- Withdrawals: deduct from savings goal, add to wallet
- Track milestones: 25%, 50%, 75%, 100% of target

### 1.7 — Tourism Guides API (`/backend/app/api/v1/guides.py`)
```
GET    /api/v1/guides                 — List guides with filter by destination/language/specialization/rating, pagination
GET    /api/v1/guides/featured        — Top 6 featured guides
GET    /api/v1/guides/{id}            — Guide profile with reviews, availability
POST   /api/v1/guides                 — Create guide profile (guide_manager/admin)
PUT    /api/v1/guides/{id}            — Update guide (guide_manager/owner)
PATCH  /api/v1/guides/{id}/status     — Activate/suspend guide (guide_manager)
POST   /api/v1/guides/{id}/book       — Book a guide (deduct from wallet)
GET    /api/v1/guides/{id}/bookings   — Guide's booking history
POST   /api/v1/guides/{id}/reviews    — Add review (verified travelers only)
GET    /api/v1/guides/{id}/reviews    — List reviews with pagination
GET    /api/v1/guides/destinations/{dest_id} — Guides available for a destination
```

### 1.8 — Support API (`/backend/app/api/v1/support.py`)
```
POST   /api/v1/support/tickets         — Create support ticket
GET    /api/v1/support/tickets         — List tickets (own for users, all for staff)
GET    /api/v1/support/tickets/{id}    — Ticket detail with messages
POST   /api/v1/support/tickets/{id}/messages — Add message to ticket
PATCH  /api/v1/support/tickets/{id}/status  — Update ticket status (staff)
PATCH  /api/v1/support/tickets/{id}/assign  — Assign to support agent (staff)
PATCH  /api/v1/support/tickets/{id}/priority — Change priority (staff)
GET    /api/v1/support/faq             — List FAQs by category
POST   /api/v1/support/faq             — Create FAQ (staff)
PUT    /api/v1/support/faq/{id}        — Update FAQ (staff)
DELETE /api/v1/support/faq/{id}        — Delete FAQ (staff)
GET    /api/v1/support/stats           — Ticket stats for dashboard
```
- WebSocket endpoint already in main.py for live chat — ensure it persists messages to ChatMessage model

### 1.9 — CMS API (`/backend/app/api/v1/cms.py`)
```
GET    /api/v1/cms/pages               — List CMS pages
GET    /api/v1/cms/pages/{slug}        — Get page by slug with sections
POST   /api/v1/cms/pages               — Create page (content_manager/admin)
PUT    /api/v1/cms/pages/{id}          — Update page
DELETE /api/v1/cms/pages/{id}          — Delete page
POST   /api/v1/cms/pages/{id}/sections — Add section to page
PUT    /api/v1/cms/sections/{id}       — Update section
GET    /api/v1/cms/themes              — List available themes
GET    /api/v1/cms/themes/active       — Get active theme config
POST   /api/v1/cms/themes              — Create theme (admin)
PUT    /api/v1/cms/themes/{id}         — Update theme
PATCH  /api/v1/cms/themes/{id}/activate — Set as active theme
GET    /api/v1/cms/media               — List media assets
POST   /api/v1/cms/media               — Upload media asset
DELETE /api/v1/cms/media/{id}          — Delete media
```

### 1.10 — Analytics API (`/backend/app/api/v1/analytics.py`)
```
POST   /api/v1/analytics/events        — Track analytics event
GET    /api/v1/analytics/dashboard      — Admin analytics dashboard data
GET    /api/v1/analytics/revenue        — Revenue analytics (daily/weekly/monthly)
GET    /api/v1/analytics/users          — User growth and engagement metrics
GET    /api/v1/analytics/bookings       — Booking analytics by type/destination/status
GET    /api/v1/analytics/destinations   — Destination popularity analytics
GET    /api/v1/analytics/reports        — List generated reports
POST   /api/v1/analytics/reports        — Generate new report
GET    /api/v1/analytics/reports/{id}   — Get report detail
GET    /api/v1/analytics/insights       — AI-generated insights (staff only)
```
- Dashboard should aggregate real data: user count, booking count, revenue sum, active goals, etc.
- Use SQLAlchemy `func.count()`, `func.sum()`, `func.date_trunc()` for aggregations

### 1.11 — AI API (`/backend/app/api/v1/ai.py`)
```
POST   /api/v1/ai/plan-trip            — AI trip planner based on budget, dates, interests, travelers
POST   /api/v1/ai/recommend            — Destination recommendations based on user history/preferences
POST   /api/v1/ai/budget-optimize      — Optimize budget across flights, hotels, activities
GET    /api/v1/ai/insights             — Personalized insights for current user
GET    /api/v1/ai/trending             — Trending destinations based on booking data
POST   /api/v1/ai/safety-check         — Safety info and travel advisories for a destination
```
- For demo: use algorithmic recommendations (no external API needed)
- Score destinations by: user preference match, seasonality, price-to-budget ratio, safety score, popularity
- Return structured JSON with scores, reasons, and suggested itineraries

### 1.12 — Admin API (`/backend/app/api/v1/admin.py`)
```
GET    /api/v1/admin/dashboard          — KPIs: total users, total revenue, active bookings, pending tickets, wallet balances sum
GET    /api/v1/admin/users              — All users with roles and status (paginated)
PATCH  /api/v1/admin/users/{id}/role    — Change user role
PATCH  /api/v1/admin/users/{id}/status  — Activate/deactivate
GET    /api/v1/admin/staff              — Staff members list
POST   /api/v1/admin/staff              — Create staff profile
GET    /api/v1/admin/settings           — System settings
PUT    /api/v1/admin/settings           — Update settings
GET    /api/v1/admin/audit-log          — System-wide activity log (paginated)
GET    /api/v1/admin/health             — System health check (db, redis, disk)
```

### 1.13 — Rewards API (`/backend/app/api/v1/rewards.py`)
```
GET    /api/v1/rewards/tiers            — List loyalty tiers with benefits
GET    /api/v1/rewards/my-tier          — Current user's tier and points
GET    /api/v1/rewards                  — List available rewards
POST   /api/v1/rewards/{id}/redeem      — Redeem reward (deduct points)
GET    /api/v1/rewards/history          — Redemption history
GET    /api/v1/rewards/points-history   — Points earned/spent history
```

### 1.14 — Community API (`/backend/app/api/v1/community.py`)
```
GET    /api/v1/community/posts          — List posts with pagination, sort by latest/popular
POST   /api/v1/community/posts          — Create post (authenticated users)
GET    /api/v1/community/posts/{id}     — Post detail with comments
PUT    /api/v1/community/posts/{id}     — Update own post
DELETE /api/v1/community/posts/{id}     — Delete own post
POST   /api/v1/community/posts/{id}/like — Like/unlike post
POST   /api/v1/community/posts/{id}/comments — Add comment
PATCH  /api/v1/community/posts/{id}/feature — Feature post (staff)
PATCH  /api/v1/community/posts/{id}/flag   — Flag post for moderation
GET    /api/v1/community/moderation     — Flagged posts for review (staff)
```

### 1.15 — Notifications API (`/backend/app/api/v1/notifications.py`)
```
GET    /api/v1/notifications            — List user notifications (paginated)
GET    /api/v1/notifications/unread-count — Count of unread
PATCH  /api/v1/notifications/{id}/read  — Mark as read
PATCH  /api/v1/notifications/read-all   — Mark all as read
DELETE /api/v1/notifications/{id}       — Delete notification
POST   /api/v1/notifications/broadcast  — Send to all users (admin)
```

---

## PHASE 2: SEED DATA — Kenya & Africa Focus

### Rewrite `/backend/app/seed.py` completely with this data:

**Demo Logins (create all of these):**
| Email | Password | Role | Name |
|-------|----------|------|------|
| admin@travelsaver.com | Admin@123456 | super_admin | Andrew Simiyu |
| support@travelsaver.com | Support@123456 | support_agent | Grace Wanjiku |
| content@travelsaver.com | Content@123456 | content_manager | Brian Otieno |
| analyst@travelsaver.com | Analyst@123456 | data_analyst | Faith Muthoni |
| guide.manager@travelsaver.com | Guide@123456 | guide_manager | Daniel Kipchoge |
| finance@travelsaver.com | Finance@123456 | finance_manager | Mercy Chebet |
| demo@travelsaver.com | Demo@123456 | user | James Kamau |
| jane@example.com | User@123456 | user | Jane Achieng |
| peter@example.com | User@123456 | user | Peter Mwangi |
| sarah@example.com | User@123456 | user | Sarah Wambui |
| alex@example.com | User@123456 | user | Alex Odhiambo |
| lucy@example.com | User@123456 | user | Lucy Njeri |
| mark@example.com | User@123456 | user | Mark Kimani |
| diana@example.com | User@123456 | user | Diana Atieno |
| samuel@example.com | User@123456 | user | Samuel Mutua |
| nancy@example.com | User@123456 | user | Nancy Wangari |
| john@example.com | User@123456 | user | John Ochieng |
| mercy@example.com | User@123456 | user | Mercy Akinyi |
| david@example.com | User@123456 | user | David Njoroge |
| esther@example.com | User@123456 | user | Esther Wanjiru |

**Destinations (30 — Africa-focused):**

*Kenya (8):*
1. Maasai Mara National Reserve — Narok County. "Witness the Great Migration." Continent: Africa, Country: Kenya, Climate: tropical_savanna, Best Season: Jul-Oct, Safety: 8.5, Price: 15000-45000 KES/day, Activities: safari, wildlife photography, hot air balloon, cultural visits. Coordinates: -1.4833, 35.1333
2. Diani Beach — Kwale County. "Pristine white sand paradise." Beach, snorkeling, kitesurfing, dhow sailing. Price: 8000-25000 KES/day. Safety: 8.0. Coordinates: -4.3167, 39.5833
3. Mount Kenya — Central Kenya. "Africa's second-highest peak." Trekking, climbing, camping. Price: 12000-35000 KES/day. Safety: 7.5. Coordinates: -0.1521, 37.3084
4. Lamu Island — Lamu County. "Step back in time in this UNESCO World Heritage Site." Cultural tours, dhow cruises, beach. Price: 10000-30000 KES/day. Safety: 7.0. Coordinates: -2.2717, 40.9020
5. Amboseli National Park — Kajiado. "Elephants with Kilimanjaro backdrop." Safari, photography, Maasai culture. Price: 12000-40000 KES/day. Safety: 8.5. Coordinates: -2.6527, 37.2606
6. Lake Nakuru — Nakuru County. "Flamingo paradise." Bird watching, rhino sanctuary, safari. Price: 8000-20000 KES/day. Safety: 8.0. Coordinates: -0.3667, 36.0833
7. Tsavo National Park — Taita-Taveta. "Land of the red elephants." Safari, Mzima Springs, lava flows. Price: 10000-30000 KES/day. Safety: 8.0. Coordinates: -2.9833, 38.4667
8. Hell's Gate National Park — Nakuru. "Walk among wildlife and geothermal wonders." Cycling, rock climbing, hot springs. Price: 3000-8000 KES/day. Safety: 8.5. Coordinates: -0.9167, 36.3167

*Tanzania (4):*
9. Serengeti National Park — "Endless plains of wildlife." Great migration, big five, balloon safari. Price: 20000-60000 KES/day. Safety: 8.5.
10. Zanzibar — "Spice Island paradise." Beach, Stone Town, spice tours, dolphin tours. Price: 12000-35000 KES/day. Safety: 8.0.
11. Mount Kilimanjaro — "Roof of Africa." Trekking (7 routes), summit experience. Price: 25000-80000 KES/day. Safety: 7.5.
12. Ngorongoro Crater — "World's largest volcanic caldera." Safari, Maasai villages. Price: 18000-55000 KES/day. Safety: 8.5.

*Uganda (3):*
13. Bwindi Impenetrable Forest — "Home of mountain gorillas." Gorilla trekking, bird watching. Price: 70000-120000 KES/day. Safety: 8.0.
14. Murchison Falls — "The world's most powerful waterfall." River cruise, safari, hiking. Price: 15000-40000 KES/day. Safety: 7.5.
15. Queen Elizabeth National Park — "Tree-climbing lions." Safari, boat cruise. Price: 12000-35000 KES/day. Safety: 7.5.

*Rwanda (2):*
16. Volcanoes National Park — "Trek with silverback gorillas." Gorilla/golden monkey trekking. Price: 80000-150000 KES/day. Safety: 9.0.
17. Kigali City — "Africa's cleanest city." Genocide memorial, cultural tours, food tours. Price: 8000-20000 KES/day. Safety: 9.5.

*South Africa (3):*
18. Cape Town — "Mother City." Table Mountain, Robben Island, wine country, penguins. Price: 15000-50000 KES/day. Safety: 7.0.
19. Kruger National Park — "Big Five guaranteed." Safari, bush walks, stargazing. Price: 18000-60000 KES/day. Safety: 8.0.
20. Garden Route — "Coastal paradise." Road trip, bungee jumping, whale watching. Price: 12000-40000 KES/day. Safety: 7.5.

*Ethiopia (2):*
21. Lalibela — "New Jerusalem." Rock-hewn churches, religious history. Price: 8000-25000 KES/day. Safety: 7.0.
22. Simien Mountains — "Roof of Africa." Trekking, gelada baboons, dramatic escarpments. Price: 10000-30000 KES/day. Safety: 7.0.

*Morocco (2):*
23. Marrakech — "Red City." Medina, souks, Jemaa el-Fnaa, desert excursions. Price: 10000-35000 KES/day. Safety: 8.0.
24. Sahara Desert (Merzouga) — "Sea of sand." Camel treks, luxury desert camps, stargazing. Price: 15000-45000 KES/day. Safety: 7.5.

*Mauritius (1):*
25. Mauritius — "Paradise island." Beach resorts, water sports, botanical gardens, rum distilleries. Price: 20000-60000 KES/day. Safety: 9.0.

*Namibia (1):*
26. Sossusvlei — "Tallest sand dunes on Earth." Dune climbing, Deadvlei, stargazing. Price: 15000-50000 KES/day. Safety: 8.5.

*Botswana (1):*
27. Okavango Delta — "Africa's last Eden." Mokoro canoe, safari, island camping. Price: 25000-80000 KES/day. Safety: 8.5.

*Madagascar (1):*
28. Avenue of the Baobabs — "Iconic tree-lined road." Lemurs, rainforests, beaches. Price: 12000-40000 KES/day. Safety: 6.5.

*Seychelles (1):*
29. Seychelles — "Granite island paradise." Beach, snorkeling, Vallée de Mai, giant tortoises. Price: 25000-80000 KES/day. Safety: 9.5.

*Egypt (1):*
30. Cairo & Pyramids — "Cradle of civilization." Pyramids of Giza, Egyptian Museum, Nile cruise. Price: 10000-35000 KES/day. Safety: 7.0.

Each destination should have 3-5 images (use placeholder URLs like `https://images.unsplash.com/photo-{id}?w=800` with real Unsplash photo IDs of African landscapes).

**Tourism Guides (15 — all African):**
1. Joseph Lekishon — Maasai Mara specialist, speaks Maa/Swahili/English, 12 years exp, rate 8000 KES/day, rating 4.9
2. Amina Hassan — Lamu & coastal Kenya, speaks Swahili/Arabic/English, 8 years, 6000 KES/day, 4.8
3. Patrick Muturi — Mount Kenya climbing guide, certified mountaineer, 15 years, 10000 KES/day, 4.9
4. Fatma Bakari — Diani Beach & marine guide, PADI certified, 6 years, 5000 KES/day, 4.7
5. Emmanuel Nkuranga — Rwanda gorilla trekking, speaks Kinyarwanda/French/English, 10 years, 12000 KES/day, 4.9
6. Blessing Moyo — Victoria Falls & Zimbabwe, 8 years, 7000 KES/day, 4.6
7. Thabo Molefe — Cape Town & Garden Route, 9 years, 8000 KES/day, 4.8
8. Wanjiru Kariuki — Nairobi city tours & day trips, 5 years, 4000 KES/day, 4.5
9. Omar Farah — Zanzibar & Stone Town, speaks Swahili/Arabic/English, 11 years, 7000 KES/day, 4.8
10. Isack Mollel — Kilimanjaro certified guide, 14 years, 15000 KES/day, 4.9
11. Grace Namuli — Bwindi gorilla trekking, speaks Rukiga/English, 7 years, 10000 KES/day, 4.7
12. Youssef El Amrani — Marrakech & Sahara, speaks Arabic/French/English, 10 years, 6000 KES/day, 4.6
13. Sipho Dlamini — Kruger National Park safari guide, FGASA certified, 12 years, 9000 KES/day, 4.8
14. Abebe Tadesse — Lalibela & Ethiopian highlands, speaks Amharic/English, 8 years, 5000 KES/day, 4.7
15. Nalini Pillay — Mauritius island guide, speaks French/English/Creole, 6 years, 7000 KES/day, 4.6

**Wallets (create for every user):**
- Admin: 0 KES (staff don't use wallets)
- demo@travelsaver.com: 125,000 KES with 15 transactions history
- jane@example.com: 85,000 KES with 10 transactions
- peter@example.com: 45,000 KES with 8 transactions
- Other users: random 5,000-200,000 KES with 3-12 transactions each
- Transaction types: mpesa top-ups, visa payments, booking payments, cashback rewards, guide payments
- M-Pesa references like "QKJ7H2DLMN" format

**Savings Goals (25 goals across users):**
- "Maasai Mara Safari Dream" — James, target 60,000 KES, saved 42,500, deadline in 3 months
- "Zanzibar Honeymoon" — Jane, target 150,000 KES, saved 87,000, deadline in 6 months
- "Kilimanjaro Summit 2026" — Peter, target 200,000 KES, saved 123,000, deadline in 4 months
- "Cape Town Family Trip" — Sarah, target 300,000 KES, saved 175,000, deadline in 8 months
- "Gorilla Trekking Rwanda" — Alex, target 180,000 KES, saved 45,000, deadline in 5 months
- "Diani Beach Weekend" — Lucy, target 25,000 KES, saved 25,000 (COMPLETED!)
- More goals for other users with various destinations, progress levels, and deadlines

**Bookings (40 bookings across users with varied statuses):**
- Mix of confirmed, completed, pending, cancelled, in_progress
- Hotel bookings with real Kenyan/African hotel names (Sarova Mara, Serena Beach, Fairmont Mt Kenya, etc.)
- Flight bookings (Kenya Airways, Ethiopian Airlines, RwandAir, South African Airways)
- Car rentals (Toyota Land Cruiser for safari, sedan for city)
- Guide bookings linked to the tourism guides above
- Travel insurance on 60% of bookings
- Booking amounts in KES ranging from 15,000 to 500,000

**Support Tickets (20 tickets):**
- "M-Pesa top-up not reflected" — high priority, in_progress
- "Can I change my Mara safari dates?" — medium, open
- "Refund for cancelled Zanzibar trip" — high, assigned
- "How to book a guide for Kilimanjaro?" — low, resolved
- Mix of statuses and categories (booking, payment, account, general, guide, technical)
- 2-5 messages per ticket showing conversation flow

**FAQs (15 Kenya-relevant):**
- "How do I top up my wallet via M-Pesa?"
- "What is the cancellation policy?"
- "How does the savings goal feature work?"
- "Do I need a visa for Tanzania/Rwanda/Uganda?"
- "What's included in a safari package?"
- "How do I book a tourism guide?"
- "Is my money safe in TravelSaver wallet?"
- "What payment methods are accepted?"
- "How do reward points work?"
- etc.

**Community Posts (15 posts with comments):**
- "Just completed the Great Migration safari — absolutely magical!" by James, 45 likes
- "Budget tips for backpacking through East Africa" by Jane, 38 likes
- "Gorilla trekking in Bwindi — worth every shilling!" by Alex, 52 likes
- "Top 5 beaches in Kenya ranked" by Lucy, 29 likes
- "Mount Kenya vs Kilimanjaro — which should you climb first?" by Peter, 41 likes
- Each with 3-8 comments from other demo users

**Rewards Tiers:**
- Bronze: 0-999 points, 2% cashback
- Silver: 1000-4999 points, 3% cashback, priority support
- Gold: 5000-14999 points, 5% cashback, free insurance, airport lounge
- Platinum: 15000-49999 points, 7% cashback, free guide, concierge
- Diamond: 50000+ points, 10% cashback, all benefits, exclusive destinations

**Rewards Catalog (10 items):**
- "Free Diani Beach Day Trip" — 2000 points
- "Safari Photography Workshop" — 3500 points
- "Airport Transfer Nairobi" — 1500 points
- "Hot Air Balloon Mara" — 8000 points
- "Spa Day at Sarova" — 4000 points
- "Free Guide for a Day" — 5000 points
- "Zanzibar Weekend Upgrade" — 10000 points
- "Business Class Upgrade (domestic)" — 7500 points
- "Cultural Cooking Class" — 2500 points
- "Exclusive Treehouse Stay" — 15000 points

**CMS Pages (5):**
- Home page with hero, featured destinations, how it works, testimonials sections
- About page with company story, team, mission
- How It Works page with step-by-step guide
- Contact page with form, office location (Nairobi), phone, email
- Terms & Conditions page

**Theme Configs (5):**
- "TravelSaver Default" (active) — teal primary, slate secondary, amber accent
- "Safari Sunset" — orange-600 primary, warm tones
- "Ocean Blue" — blue-600 primary, cyan accents
- "Forest Green" — emerald-600 primary, earth tones
- "Dark Mode" — slate-900 bg, teal accents

**Analytics Events (200+ events):**
Seed the last 90 days with realistic event data: page views, searches, booking starts, booking completions, deposits, logins, destination views. Distribute across users with realistic patterns (more activity on weekends, spike around holidays).

**AI Insights (10):**
- "Diani Beach bookings up 45% this month — trending destination"
- "Users who save for 3+ months are 2.3x more likely to complete bookings"
- "M-Pesa is the preferred payment method (78% of top-ups)"
- "Average savings goal completion time: 4.2 months"
- "Recommended: Add more budget-friendly options for Nairobi day trips"
- "User segment 'Adventure Seekers' (35%) prefer mountain/hiking destinations"
- "Booking cancellation rate dropped to 8% from 15% after adding flexible dates"
- etc.

**Notifications (seed 5-10 per active user):**
- "Your Mara safari booking is confirmed! Ref: TS-BOOK-A1B2C3"
- "KES 25,000 deposited to your wallet via M-Pesa"
- "You're 75% toward your Zanzibar savings goal!"
- "New destination added: Volcanoes National Park, Rwanda"
- "Your support ticket #1234 has been resolved"

---

## PHASE 3: ADMIN PORTAL — REAL API WIRING

### 3.1 — API Service Layer
Rewrite `/admin-portal/src/services/api.ts` with typed API functions:
```typescript
// Auth
export const authApi = {
  login: (email: string, password: string) => api.post('/auth/login', new URLSearchParams({ username: email, password })),
  getMe: () => api.get('/auth/me'),
  refresh: (token: string) => api.post('/auth/refresh', { refresh_token: token }),
}

// Users
export const usersApi = {
  list: (params: UserListParams) => api.get('/users', { params }),
  get: (id: string) => api.get(`/users/${id}`),
  update: (id: string, data: Partial<User>) => api.put(`/users/${id}`, data),
  changeRole: (id: string, role: string) => api.patch(`/users/${id}/role`, { role }),
  changeStatus: (id: string, is_active: boolean) => api.patch(`/users/${id}/status`, { is_active }),
  getActivity: (id: string, params?: PaginationParams) => api.get(`/users/${id}/activity`, { params }),
}

// ... similar for ALL modules: bookings, destinations, wallet, savings, guides, support, cms, analytics, ai, rewards, community, notifications, admin
```

### 3.2 — Wire ALL Admin Pages
Every page must replace mock/hardcoded data with real API calls using React Query:
```typescript
const { data, isLoading, error } = useQuery({
  queryKey: ['users', page, search, filters],
  queryFn: () => usersApi.list({ page, search, ...filters }),
});
```

For mutations (create, update, delete):
```typescript
const mutation = useMutation({
  mutationFn: (data) => usersApi.update(id, data),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: ['users'] });
    toast.success('User updated');
  },
});
```

Wire EVERY page:
- **DashboardPage** → GET /admin/dashboard for KPIs, GET /bookings for recent, GET /support/tickets for recent, GET /analytics/insights for AI feed, GET /payments/admin/transactions for recent payments
- **UsersListPage** → GET /admin/users with pagination/search/filter
- **UserDetailPage** → GET /users/{id} with tabs loading bookings, savings, wallet, activity, communication history
  - **"Initiate Top-Up" button** — Staff can top up a user's wallet on their behalf (for walk-in or phone support customers):
    - Modal: select payment method (M-Pesa, Card on file, Bank Transfer confirmed, Manual adjustment), enter amount, reason
    - POST /payments/admin/initiate → credits user wallet, sends WALLET_TOP_UP notification
  - **"Process Refund" button** — Staff can refund a user:
    - Modal: select transaction to refund, partial/full amount, reason
    - POST /payments/admin/refund → credits user wallet, sends REFUND_PROCESSED notification
  - **"Send Message" button** — Staff can send direct message to user via any channel:
    - Modal: select channels (email, SMS, push, in-app, WhatsApp), compose message
    - POST /communications/admin/send
  - **Communication Log tab** — View all messages sent to this user: GET /communications/history?user_id={id}
- **BookingsPage** → GET /bookings with status filter and search
- **BookingDetailPage** → GET /bookings/{id} with nested hotel/flight/car detail, payment info (method, gateway ref, fees), refund button
- **SavingsOverviewPage** → GET /savings/dashboard for aggregate stats
- **WalletOverviewPage** → GET /wallet/transactions for all wallets (admin view), GET /payments/admin/transactions for payment gateway breakdown
  - **Payment Methods Breakdown** — Pie chart: M-Pesa vs Card vs PayPal vs Bank Transfer volume
  - **Revenue by Gateway** — Bar chart: total processed per gateway over time
  - **Reconciliation** — GET /payments/admin/reconciliation: match gateway records vs wallet credits
- **GuidesListPage** → GET /guides with search/filter
- **GuideDetailPage** → GET /guides/{id} with reviews and bookings
- **DestinationsListPage** → GET /destinations with grid/list toggle
- **DestinationEditPage** → GET/PUT /destinations/{id}
- **TicketsListPage** → GET /support/tickets with status filter
- **TicketDetailPage** → GET /support/tickets/{id} with messages, POST to reply
- **FAQPage** → GET/POST/PUT/DELETE /support/faq
- **LiveChatPage** → WebSocket connection to /ws/chat/{session_id}
- **AnalyticsPage** → GET /analytics/dashboard, /analytics/revenue, /analytics/bookings with chart data
- **AIInsightsPage** → GET /analytics/insights with actionable cards
- **AIConfigPage** → Settings for AI features
- **PagesListPage** → GET /cms/pages
- **MediaLibraryPage** → GET /cms/media
- **ModerationPage** → GET /community/moderation
- **CommunicationsPage** (NEW) → Admin communications dashboard:
  - GET /communications/admin/logs with filters (channel, template, date range, user)
  - GET /communications/admin/stats: delivery rates by channel (pie chart), messages by template (bar chart)
  - "Send Broadcast" button → POST /communications/admin/broadcast: compose message, select user segment (all, tier, country), channels, schedule time
  - "Send Test" button → POST /communications/admin/test: test a template with dummy data
- **SettingsPage** → GET/PUT /admin/settings, GET/POST/PUT /cms/themes
  - Add **"Payment Settings" tab**: configure gateway fees, enable/disable gateways, set daily/monthly limits, exchange rates
  - Add **"Communication Settings" tab**: configure default channels per template, SMTP settings, SMS provider, quiet hours defaults

### 3.3 — Auth Flow
In `AuthContext.tsx`:
- On login: call `POST /auth/login`, store access_token and refresh_token in localStorage
- On app load: check stored token, call `GET /auth/me` to verify, redirect to login if 401
- Token refresh: intercept 401 responses, call refresh endpoint, retry original request
- On logout: clear tokens, redirect to /login
- Expose: user, isAuthenticated, isStaff, login(), logout(), loading state

### 3.4 — Theme Management
In `SettingsPage.tsx` Settings tab:
- Load themes from `GET /cms/themes`
- Show theme cards with color previews
- "Activate" button calls `PATCH /cms/themes/{id}/activate`
- Active theme loads CSS custom properties into ThemeContext
- Theme editor: color pickers for primary, secondary, accent, background, text colors

---

## PHASE 4: CUSTOMER WEBSITE — REAL API WIRING

### 4.1 — API Service Layer
Rewrite `/website/src/services/api.ts` with typed functions matching backend endpoints exactly:
```typescript
export const destinationsApi = {
  list: (params) => api.get('/destinations', { params }),
  featured: () => api.get('/destinations/featured'),
  get: (id: string) => api.get(`/destinations/${id}`),
  search: (q: string) => api.get('/destinations/search', { params: { q } }),
  reviews: (id: string, params) => api.get(`/destinations/${id}/reviews`, { params }),
  addReview: (id: string, data) => api.post(`/destinations/${id}/reviews`, data),
}

export const bookingsApi = {
  create: (data) => api.post('/bookings', data),
  list: (params) => api.get('/bookings', { params }),
  my: () => api.get('/bookings/my'),
  get: (id: string) => api.get(`/bookings/${id}`),
  cancel: (id: string) => api.patch(`/bookings/${id}/cancel`),
}

export const walletApi = {
  get: () => api.get('/wallet'),
  balance: () => api.get('/wallet/balance'),
  topUp: (data) => api.post('/wallet/top-up', data),
  pay: (data) => api.post('/wallet/pay', data),
  transfer: (data) => api.post('/wallet/transfer', data),
  transactions: (params) => api.get('/wallet/transactions', { params }),
  stats: () => api.get('/wallet/stats'),
}

export const savingsApi = {
  list: () => api.get('/savings'),
  create: (data) => api.post('/savings', data),
  get: (id: string) => api.get(`/savings/${id}`),
  deposit: (id: string, data) => api.post(`/savings/${id}/deposit`, data),
  withdraw: (id: string, data) => api.post(`/savings/${id}/withdraw`, data),
  dashboard: () => api.get('/savings/dashboard'),
}

// Similar for: guidesApi, supportApi, communityApi, aiApi, rewardsApi, notificationsApi
```

### 4.2 — Wire ALL Website Pages

**HomePage.tsx:**
- Load featured destinations from API
- Load user dashboard if authenticated (wallet balance, active goals, upcoming bookings)
- Savings calculator should work with real destination prices
- Stats section uses real numbers from /analytics/dashboard (public subset)

**DestinationsPage.tsx:**
- GET /destinations with search bar, continent filter chips, price range slider, climate filter
- Grid cards showing destination image, name, country, price range, rating
- Sort by: Popularity, Price (low-high), Price (high-low), Rating, Safety
- Pagination (12 per page)
- Click → DestinationDetailPage

**DestinationDetailPage.tsx:**
- GET /destinations/{id} with full detail
- Image gallery (carousel)
- Activities, climate, best season, visa info, safety score
- Price breakdown
- Reviews section with star ratings
- "Start Saving" button → creates savings goal linked to this destination
- "Book Now" button → navigates to booking page
- Available guides section from GET /guides/destinations/{id}
- Related destinations

**BookingPage.tsx (multi-step form):**
Step 1: Select destination (pre-filled if coming from destination page)
Step 2: Travel dates, number of travelers
Step 3: Select accommodation (hotel options with prices)
Step 4: Select transport (flight options, car rental with prices)
Step 5: Select guide (optional, from available guides for that destination)
Step 6: Add travel insurance (optional, calculated from destination safety score + duration + travelers)
Step 7: Review & Pay — **Payment Method Selection:**
  - Show order summary: accommodation + transport + guide + insurance = total KES
  - **Pay from Wallet** (show wallet balance, green if sufficient, red with "Top up" link if not)
  - **Pay with M-Pesa** — phone number input, "Pay KES X,XXX" button
  - **Pay with Card** — saved card dropdown or new card form (number, expiry, CVV, holder)
  - **Pay with PayPal** — shows USD equivalent, PayPal branded button
  - **Split Payment** — pay partial from wallet + rest via M-Pesa/Card/PayPal (toggle to enable)
  - Fee disclosure for Card (2.9% + 30 KES) and PayPal (3.49% + 49 KES); M-Pesa and Wallet free
  - "Confirm & Pay" button → POST /bookings with payment_method field
  - Processing state with gateway-specific UI (M-Pesa phone prompt, card processing spinner, PayPal redirect simulation)
- POST /bookings on submit → receives booking_ref + payment confirmation
- Show confirmation page: booking ref, destination, dates, amount paid, payment method, downloadable receipt
- CommunicationService triggers: BOOKING_CONFIRMED via email + SMS + push + in_app

**WalletPage.tsx:**
- GET /wallet for balance display (prominent KES amount with currency symbol)
- **Payment Method Tabs** — Tabbed interface for top-up with 4 payment gateways:

  **M-Pesa Tab:**
  - Phone number input (pre-filled from profile, format 0712345678)
  - Amount input with quick-select buttons (500, 1000, 5000, 10000, 25000 KES)
  - "Send STK Push" button → POST /payments/mpesa/stk-push
  - Show loading spinner with M-Pesa green branding: "Check your phone for M-Pesa prompt..."
  - Poll /payments/mpesa/status/{id} every 2 seconds until completed
  - Success: animated checkmark, "KES X,XXX added to your wallet via M-Pesa"
  - Show M-Pesa transaction code (e.g., "QKJ7H2DLMN")

  **Card Payment Tab:**
  - Saved cards dropdown (from GET /wallet/payment-methods, show "Visa •••• 4242")
  - "Add New Card" expandable form: Card number, Expiry (MM/YY), CVV, Cardholder name
  - Card brand auto-detection icon (Visa/MC/Amex) based on first digits
  - Amount input
  - "Save this card for future payments" checkbox
  - Fee disclosure: "Processing fee: 2.9% + KES 30 = KES X total"
  - "Pay KES X,XXX" button → POST /payments/card/charge
  - 3D Secure modal simulation for amounts > 50,000 KES
  - Success animation with card brand icon

  **PayPal Tab:**
  - Amount input (show KES amount and USD equivalent at current rate)
  - "Pay with PayPal" branded button (PayPal blue/yellow styling)
  - Click → POST /payments/paypal/create-order → simulate redirect
  - Show PayPal approval simulation modal: "Redirecting to PayPal..." → auto-approve in 3s
  - Return → POST /payments/paypal/capture
  - Success: "KES X,XXX added via PayPal (USD Y.YY converted at 153 KES/USD)"

  **Bank Transfer Tab:**
  - POST /payments/bank/initiate → display bank transfer instructions:
    - Bank: KCB Bank Kenya
    - Account Name: TravelSaver Ltd
    - Account Number: 1234567890
    - Branch: Nairobi Main
    - Reference: User's email
    - Amount: KES X,XXX
  - "Copy Details" button (copies all to clipboard)
  - "I've made the transfer" button → creates pending transaction
  - Note: "Transfers are verified within 24 hours (demo: auto-confirmed in 5 seconds)"

- **Saved Payment Methods** section: List all saved methods with delete option, set default
- Transaction history from GET /wallet/transactions with type AND payment_method filters
- Monthly spending chart with breakdown by payment method (M-Pesa green, Card blue, PayPal navy, Bank gray)
- Transfer money form (recipient email, amount — uses wallet balance)

**SavingsPage.tsx:**
- GET /savings for all goals
- Dashboard card: total saved, goals count, next milestone
- Goal cards: progress bar, amount saved/target, days remaining, destination thumbnail
- Create new goal modal: name, target amount, destination (dropdown), deadline
- Goal detail: deposit/withdraw actions, transaction history, milestone badges

**GuidesPage.tsx:**
- GET /guides with filters: destination, language, rating, specialization
- Guide cards: photo placeholder, name, specialization, rating, languages, price
- Guide detail modal/page: full bio, reviews, availability calendar, "Book Guide" button

**AIPlannerPage.tsx:**
- Form: budget (KES), travel dates, interests (checkboxes: safari, beach, mountains, culture, adventure, relaxation), number of travelers, departure city (Nairobi default)
- POST /ai/plan-trip → displays AI-generated itinerary
- Show recommended destinations with scores and reasons
- Budget breakdown: transport, accommodation, activities, guide, insurance
- "Book This Plan" button → pre-fills booking form

**ProfilePage.tsx (authenticated):**
- User profile with edit capability
- My bookings list (upcoming + past)
- My savings goals
- Reward tier and points
- Notification preferences
- Change password

**LoginPage.tsx / SignUpPage.tsx:**
- Real auth flow: POST /auth/login and POST /auth/register
- Store tokens, redirect to dashboard/home
- Form validation

### 4.3 — Header & Footer
**Header:**
- Logo + brand name
- Nav: Destinations, How It Works, Guides, AI Planner
- If authenticated: Wallet balance badge, notifications bell, user avatar dropdown (Profile, My Bookings, My Savings, Logout)
- If not authenticated: Login, Sign Up buttons
- Mobile responsive hamburger menu

**Footer:**
- Company info, Nairobi office address
- Quick links: About, Contact, FAQ, Terms, Privacy
- Social media links
- "Download our app" badges (App Store, Google Play)
- Copyright: "© 2026 TravelSaver. Save Smart. Travel Far."

---

## PHASE 5: MOBILE APP — REAL API WIRING

### 5.1 — API Service
Update `/mobile/services/api.ts` to match exact backend endpoints.
Update `/mobile/services/auth.ts` for real JWT auth with secure token storage.

### 5.2 — Wire ALL Screens

**Home Tab (index.tsx):**
- GET /auth/me for user greeting
- GET /wallet/balance for wallet card
- GET /savings/dashboard for savings summary
- GET /destinations/featured for featured destinations carousel
- GET /bookings/my?status=confirmed for upcoming trips
- GET /notifications/unread-count for notification badge

**Destinations Tab:**
- GET /destinations with search and continent filter chips
- FlatList with DestinationCard components
- Pull-to-refresh
- Infinite scroll pagination

**Destination Detail ([id].tsx):**
- GET /destinations/{id}
- Image carousel
- Activities, reviews, guides
- "Save for This" and "Book Now" action buttons

**Savings Tab:**
- GET /savings for all goals
- Progress cards with animated progress bars
- FAB to create new goal
- Tap goal → detail with deposit/withdraw actions

**Wallet Tab:**
- GET /wallet for balance (big prominent KES display with currency flag)
- GET /wallet/transactions for recent transactions
- **"Top Up" action** → opens bottom sheet with payment method tabs:
  - M-Pesa: phone number + amount + quick amounts (500, 1K, 5K, 10K, 25K) → STK push flow
  - Card: saved cards list or add new card form → charge flow
  - PayPal: amount (shows USD conversion) → PayPal approval flow
  - Bank Transfer: shows bank instructions with "Copy" buttons
- **"Transfer" action** → recipient email/phone input + amount → wallet transfer
- **"Pay" action** → scan QR code or enter booking reference to pay
- Transaction list with pull-to-refresh, filter chips (All, Top-ups, Payments, Transfers, Refunds)
- Each transaction shows: icon by payment method (M-Pesa green, Card blue, PayPal navy), amount, description, date
- Saved payment methods section with swipe-to-delete

**Profile Tab:**
- GET /auth/me for profile info
- Edit profile
- My Bookings, Rewards, Settings links
- Logout button

**Auth Screens:**
- Login: email + password, real API call
- Register: name, email, password, phone
- Redirect to home on success

**Booking Flow:**
- Triggered from destination detail
- Date picker (calendar component), travelers count stepper
- Hotel selection cards with prices
- Transport selection (flight/car options)
- Optional guide selection
- Optional insurance toggle with calculated premium
- **Payment step:** wallet balance shown, payment method selector (M-Pesa, Card, PayPal, Wallet), fee display for Card/PayPal
- Processing screen with gateway-specific animation
- Confirmation screen: booking ref, destination image, dates, receipt with share button

**AI Planner:**
- Form inputs: budget slider, date picker, interest chips
- POST /ai/plan-trip
- Display results in scrollable card format

**Support:**
- GET /support/tickets for my tickets
- Create ticket form
- GET /support/faq for FAQ list

### 5.3 — Push Notifications Setup
- Expo push notifications registration
- Store push token via API
- Handle notification taps (navigate to relevant screen)

---

## PHASE 6: DOCKER & DEPLOYMENT

### 6.1 — Update docker-compose.yml
Ensure all services build and run:
```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: travelsaver
      POSTGRES_PASSWORD: travelsaver
      POSTGRES_DB: travelsaver_v2
    ports:
      - "5434:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U travelsaver -d travelsaver_v2"]
      interval: 5s
      timeout: 5s
      retries: 5

  redis:
    image: redis:7-alpine
    ports:
      - "6380:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  backend:
    build: ./backend
    ports:
      - "8000:8000"
    environment:
      DATABASE_URL: postgresql+asyncpg://travelsaver:travelsaver@db:5432/travelsaver_v2
      REDIS_URL: redis://redis:6379/0
      SECRET_KEY: travelsaver-v2-enterprise-secret-key-change-in-production
      JWT_SECRET_KEY: travelsaver-v2-jwt-secret-key-change-in-production
      CORS_ORIGINS: http://localhost:3000,http://localhost:3001,http://localhost:8080
      DEBUG: "true"
    volumes:
      - ./backend:/app
      - uploads:/app/uploads
    depends_on:
      db:
        condition: service_healthy
      redis:
        condition: service_healthy
    command: uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload

  admin-portal:
    build: ./admin-portal
    ports:
      - "3000:80"
    depends_on:
      - backend

  website:
    build: ./website
    ports:
      - "3001:80"
    depends_on:
      - backend

volumes:
  postgres_data:
  redis_data:
  uploads:
```

### 6.2 — Backend Dockerfile
```dockerfile
FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y gcc libpq-dev && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### 6.3 — Frontend Dockerfiles (admin-portal & website)
```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### 6.4 — Frontend nginx.conf (for SPA routing)
```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /ws/ {
        proxy_pass http://backend:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

---

## PHASE 7: TESTING

### 7.1 — Backend Tests
Ensure ALL tests in `/backend/tests/` pass with real DB:
- `conftest.py`: Create test database, seed minimal data, provide authenticated client
- `test_auth.py`: Register, login, refresh, me, change password (10+ tests)
- `test_bookings.py`: CRUD, cancel, confirm, stats (10+ tests)
- `test_wallet.py`: Balance, top-up, pay, transfer, history (10+ tests)
- `test_destinations.py`: List, search, filter, reviews (10+ tests)
- `test_savings.py`: Create goal, deposit, withdraw, dashboard (10+ tests)
- `test_guides.py`: List, book, review (8+ tests)
- `test_support.py`: Tickets, messages, FAQ (8+ tests)

Run: `cd backend && python -m pytest tests/ -v --asyncio-mode=auto`

### 7.2 — Frontend Type Checks
- `cd admin-portal && npx tsc --noEmit`
- `cd website && npx tsc --noEmit`

---

## PHASE 8: FINAL VERIFICATION

1. Run `docker-compose up -d --build`
2. Wait for all services to be healthy
3. Verify backend: `curl http://localhost:8000/api/v1/destinations | python -m json.tool`
4. Verify admin login: Navigate to http://localhost:3000, login as admin@travelsaver.com / Admin@123456
5. Verify website: Navigate to http://localhost:3001, browse destinations, login as demo@travelsaver.com / Demo@123456
6. Verify all CRUD operations work end-to-end
7. Check that seed data appears correctly in all interfaces
8. Test booking flow: select destination → book → wallet deducted → booking appears in admin

---

## PHASE 9: ENTERPRISE FEATURES — IMPLEMENT ALL

These are NOT optional ideas. Implement every single one as part of the system.

---

### 9.1 — Multi-Currency & Exchange Rate Engine
**Backend: `/backend/app/services/currency_service.py`**
- Support KES, USD, EUR, GBP, ZAR, TZS, UGX, RWF, ETB
- Exchange rate table seeded with realistic rates (base: KES)
- Auto-convert display prices based on user's preferred currency (stored in profile)
- All internal storage in KES, display conversion on-the-fly
- Admin can update exchange rates manually or set auto-update schedule
- Model: `ExchangeRate(from_currency, to_currency, rate, updated_at)`
- API: `GET /api/v1/currency/rates`, `PUT /api/v1/currency/rates` (admin)
- Frontend: currency selector in header (website) and settings (mobile), all prices render in selected currency

### 9.2 — Travel Buddy Matching
**Backend: `/backend/app/api/v1/buddies.py`**
- Users post travel buddy requests: destination, date range, budget range, interests, group size
- AI matching algorithm: score by destination match, date overlap, budget proximity, interest similarity
- Model: `TravelBuddyRequest(user_id, destination_id, date_start, date_end, budget_min, budget_max, interests, max_group, status)`
- Model: `BuddyMatch(request_id, matched_user_id, match_score, status)` — pending, accepted, declined
- API endpoints: CRUD for requests, GET /matches, POST /accept, POST /decline
- In-app messaging between matched buddies (use existing WebSocket)
- Website: "Find Travel Buddies" page with request form + matches feed
- Mobile: "Buddies" section in community tab
- Seed: 10 buddy requests from demo users with 5 matches

### 9.3 — Destination Weather & Travel Advisory Widget
**Backend: `/backend/app/api/v1/weather.py`**
- Seed realistic weather data for all 30 destinations: current temp, condition, humidity, wind, 7-day forecast
- Model: `DestinationWeather(destination_id, date, temp_high, temp_low, condition, humidity, wind_speed, rain_chance)`
- Seed 30 days of weather data per destination with seasonal accuracy
- Travel advisories: visa requirements, vaccination info, safety alerts, best time to visit
- Model: `TravelAdvisory(destination_id, type, title, description, severity, valid_from, valid_to)`
- API: `GET /api/v1/destinations/{id}/weather`, `GET /api/v1/destinations/{id}/advisories`
- Widget on destination detail pages (website + mobile): weather card + advisory badges

### 9.4 — Gamification & Savings Streaks
**Backend: enhance User model + new service**
- Track savings streak: consecutive weeks with at least one deposit
- Badges: "First Deposit", "Week Warrior (4-week streak)", "Month Master (12-week)", "Quarter Champion (26-week)", "Year Legend (52-week)"
- Model: `UserBadge(user_id, badge_type, earned_at, metadata)`
- Model: `SavingsStreak(user_id, current_streak_weeks, longest_streak, last_deposit_week)`
- Leaderboard: top savers by streak length (anonymized or opt-in)
- XP system: deposits earn XP, bookings earn XP, reviews earn XP, community posts earn XP
- Level system: Beginner Traveler → Explorer → Adventurer → Globetrotter → World Nomad
- API: `GET /api/v1/gamification/badges`, `GET /api/v1/gamification/leaderboard`, `GET /api/v1/gamification/my-stats`
- Website + Mobile: badge display on profile, streak counter on savings page, leaderboard page

### 9.5 — Group Savings (Chama/Harambee)
**Backend: `/backend/app/api/v1/group_savings.py`**
- Multiple users pool money for shared trip (common in Kenya as "Chama")
- Model: `GroupSavingsGoal(name, target, destination_id, deadline, created_by, invite_code)`
- Model: `GroupMember(group_id, user_id, role, contributed_amount)` — roles: admin, member
- Invite via shareable link/code
- Each member deposits from their own wallet into group pool
- Progress shows individual contributions + total
- When target reached, group admin books the trip
- API: CRUD for groups, POST /join (via invite code), POST /deposit, GET /members, POST /book
- Website: "Group Savings" tab on savings page
- Mobile: Group savings section with invitation sharing (share sheet)
- Seed: 3 group savings goals with 3-5 members each

### 9.6 — Price Alerts & Dynamic Pricing
**Backend: `/backend/app/api/v1/price_alerts.py`**
- Users set target price for a destination
- Model: `PriceAlert(user_id, destination_id, target_price, current_price, is_triggered, created_at)`
- Simulated price fluctuation: destinations have base_price + seasonal_modifier + demand_modifier
- Model: `PriceHistory(destination_id, date, price, season_modifier, demand_modifier)`
- Seed 90 days of price history with realistic fluctuation patterns
- When price drops below target: trigger CommunicationService PRICE_DROP notification
- API: CRUD for alerts, GET /price-history/{destination_id}
- Website + Mobile: "Set Price Alert" button on destination page, bell icon shows active alerts
- Admin: price management dashboard, manual override, set promotional pricing

### 9.7 — Travel Insurance Calculator & Management
**Backend: enhance booking flow**
- Formula: base_rate × destination_risk_factor × duration_days × travelers_count
- Destination risk factor: derived from safety_score (10-safety_score × 0.1)
- Coverage tiers: Basic (medical only), Standard (medical + cancellation), Premium (all-inclusive)
- Basic: 500 KES/person/day × risk_factor
- Standard: 800 KES/person/day × risk_factor
- Premium: 1200 KES/person/day × risk_factor
- Model: `InsurancePolicy(booking_id, tier, coverage_start, coverage_end, premium, status, claim_count)`
- API: `POST /api/v1/insurance/quote` (calculate premium), `POST /api/v1/insurance/purchase`, `GET /api/v1/insurance/policies`
- Claims flow: user submits claim via support ticket, staff reviews
- Website + Mobile: insurance step in booking flow with tier comparison table

### 9.8 — Carbon Footprint Tracker
**Backend: `/backend/app/services/carbon_service.py`**
- Calculate estimated CO2 per trip based on:
  - Flight distance (use great-circle distance from coordinates) × emission factor (0.255 kg CO2/km)
  - Hotel nights × 21 kg CO2/night average
  - Car rental days × 12 kg CO2/day average
- Model: `CarbonFootprint(booking_id, flight_co2, hotel_co2, car_co2, total_co2, offset_purchased)`
- Carbon offset: optional add-on at checkout (KES 50 per kg CO2, donated to tree planting)
- User profile: total lifetime CO2, total offset
- API: `GET /api/v1/carbon/estimate` (pre-booking), `GET /api/v1/carbon/my-footprint`
- Website + Mobile: CO2 badge on booking confirmation, "Offset This Trip" button, profile stats

### 9.9 — Loyalty Tier Progress & Rewards Enhancement
**Backend: enhance rewards system**
- Visual progress bar: show points needed for next tier
- Tier benefits unlock: cashback rates, priority support, free insurance, airport lounge, concierge
- Points multiplier by tier: Bronze 1x, Silver 1.5x, Gold 2x, Platinum 3x, Diamond 5x
- Birthday bonus: 2x points on bookings within birthday week
- Referral program: refer a friend → both get 1000 points when friend makes first booking
- Model: `Referral(referrer_id, referee_id, referee_email, status, points_awarded, created_at)`
- API: `POST /api/v1/rewards/refer`, `GET /api/v1/rewards/referrals`, `GET /api/v1/rewards/tier-progress`
- Website + Mobile: tier progress bar on dashboard, referral sharing page with unique link

### 9.10 — Admin Revenue & Business Intelligence Dashboard
**Admin Portal: enhance DashboardPage and AnalyticsPage**
- Real-time KPIs with live data:
  - Total Revenue (MTD/YTD) with trend arrow
  - Revenue by payment gateway (M-Pesa, Card, PayPal, Bank) — pie chart
  - Revenue by destination — top 10 bar chart
  - User acquisition funnel: visits → signups → first deposit → first booking (funnel chart)
  - Customer Lifetime Value (CLV) average
  - Churn rate (users inactive > 90 days)
  - Average booking value
  - Wallet balance distribution (histogram)
  - Savings goal completion rate
  - Net Promoter Score from reviews
- Exportable reports: CSV/PDF for date ranges
- Scheduled reports: daily summary email to admin, weekly to management
- Revenue forecasting: linear regression on booking data to predict next month's revenue

### 9.11 — Admin Customer 360° View
**Admin Portal: enhance UserDetailPage**
- Single page shows everything about a customer:
  - Profile: name, email, phone, DOB, KYC status, tier, level, joined date
  - Wallet: current balance, total deposited, total spent, saved payment methods (masked)
  - Savings: all goals with progress, total saved across goals
  - Bookings: full history with statuses, total spent on bookings
  - Guide bookings: history
  - Support: all tickets with current statuses
  - Community: posts, comments, flags
  - Rewards: tier, points balance, redemption history
  - Activity: full audit trail (logins, actions, pages visited)
  - Communication: all emails/SMS/push sent to this user
  - Risk flags: suspicious activity, multiple failed payments, flagged content
  - Staff notes: internal notes about this customer (not visible to customer)
- Actions: top-up wallet, process refund, change tier, send message, create ticket on behalf, suspend account

### 9.12 — Role-Based Access Control (RBAC) Matrix
**Implement strict RBAC across admin portal:**
| Feature | super_admin | admin | finance_manager | guide_manager | content_manager | data_analyst | support_agent |
|---------|:-----------:|:-----:|:---------------:|:-------------:|:---------------:|:------------:|:-------------:|
| Dashboard KPIs | ✅ | ✅ | Revenue only | ❌ | ❌ | ✅ | Limited |
| User Management | Full CRUD | Full CRUD | View only | View only | ❌ | View only | View only |
| Bookings | Full | Full | View + refund | View | ❌ | View | View + notes |
| Wallet / Payments | Full | Full | Full | ❌ | ❌ | View | Initiate top-up |
| Destinations | Full | Full | ❌ | View | Full CRUD | View | View |
| Guides | Full | Full | ❌ | Full CRUD | ❌ | View | View |
| Support Tickets | Full | Full | ❌ | ❌ | ❌ | ❌ | Full |
| CMS / Content | Full | Full | ❌ | ❌ | Full CRUD | ❌ | ❌ |
| Analytics | Full | Full | Revenue | ❌ | Content | Full | ❌ |
| AI Insights | Full | Full | ❌ | ❌ | ❌ | Full | ❌ |
| Communications | Full | Full | ❌ | ❌ | Broadcast | ❌ | Send to user |
| Settings | Full | Most | Payment settings | Guide settings | CMS settings | ❌ | ❌ |
| Audit Log | Full | Full | Own actions | Own actions | Own actions | Full | Own actions |

Implement this in:
- Backend: `require_role()` decorator and per-endpoint permission checks
- Admin Portal: sidebar menu items show/hide based on role, disabled buttons for unauthorized actions

### 9.13 — Audit Trail & Compliance
**Backend: enhance ActivityLog**
- Log EVERY state-changing action: who, what, when, from_value, to_value, IP address
- Model enhancement: `ActivityLog.ip_address`, `ActivityLog.user_agent`, `ActivityLog.old_value`, `ActivityLog.new_value`
- Tamper-proof: hash chain (each log entry includes hash of previous entry)
- Data retention: configurable retention period (default 2 years)
- GDPR compliance: user can request data export (JSON), user can request deletion (anonymize, don't delete audit trail)
- API: `GET /api/v1/admin/audit-log` with filters (user, action, date range, entity type)
- Admin Portal: dedicated Audit Log page with advanced search, export to CSV

### 9.14 — Real-Time Features via WebSocket
**Backend: enhance WebSocket layer in main.py**
- Live notifications: push notification count update without polling
- Live chat: already exists, enhance with typing indicators, read receipts, file attachments
- Live dashboard: admin dashboard KPIs update in real-time via WebSocket
- Booking status updates: when staff changes booking status, customer sees it instantly
- Payment status: M-Pesa/Bank transfer confirmation pushed in real-time

### 9.15 — Search & Discovery Engine
**Backend: `/backend/app/services/search_service.py`**
- Full-text search across: destinations (name, description, country, activities), guides (name, specialization, bio), community posts
- Autocomplete/typeahead on search inputs (return top 5 suggestions)
- Search analytics: track what users search for, identify gaps
- API: `GET /api/v1/search?q={query}&type=destination|guide|post|all`
- Website: global search bar in header with dropdown results
- Mobile: search screen with recent searches, trending searches

### 9.16 — Wishlist & Favorites
**Backend: simple model + API**
- Model: `Wishlist(user_id, destination_id, created_at)`
- API: `POST /api/v1/wishlist/{destination_id}`, `DELETE /api/v1/wishlist/{destination_id}`, `GET /api/v1/wishlist`
- Heart icon on destination cards (website + mobile)
- Wishlist page in user profile
- "X people have wishlisted this" count on destination detail

### 9.17 — Review & Rating System Enhancement
- Photo reviews: users can upload trip photos with their review
- Helpful votes: "Was this review helpful?" counter
- Verified traveler badge: only users who completed a booking to that destination can review
- Review moderation: staff can approve/flag/remove reviews
- Average rating breakdown: show distribution (5★: 45%, 4★: 30%, etc.)
- Seed: 3-5 reviews per destination with varied ratings and content

### 9.18 — Admin CMS Page Builder
- Drag-and-drop section ordering on CMS pages
- Section types: hero banner, text block, image gallery, testimonial carousel, CTA button, feature grid, FAQ accordion, pricing table, contact form
- Preview mode: see page as customer would
- Publish/unpublish toggle
- SEO settings per page: meta title, description, OG image

### 9.19 — Mobile Push Notification Preferences
- Granular control: booking alerts, payment alerts, savings milestones, community, promotions
- Quiet hours: don't send push between 10pm-7am (configurable)
- Frequency cap: max 5 push notifications per day
- Rich notifications: include destination image thumbnail

### 9.20 — Onboarding Flow
**Website + Mobile: first-time user experience**
- Step 1: Welcome screen with TravelSaver value props
- Step 2: Select interests (safari, beach, mountains, culture, adventure, luxury, budget)
- Step 3: Set savings goal (optional): pick dream destination, set monthly savings target
- Step 4: Link payment method (M-Pesa phone number for easy top-ups)
- Step 5: Profile photo and bio (optional)
- Store onboarding state in UserProfile.onboarding_completed
- Skip available at each step
- AI uses these preferences for personalized recommendations

### 9.21 — Scheduled & Recurring Payments
**Backend: enhance wallet/payments**
- Auto-save: scheduled wallet → savings transfers (weekly/biweekly/monthly)
- Recurring top-up: scheduled M-Pesa/card charges (e.g., auto top-up 5000 KES every 1st of month)
- Model: `RecurringPayment(user_id, amount, gateway, frequency, next_run, status, payment_method_id)`
- API: CRUD for recurring payments
- Job scheduler: run pending recurring payments (use APScheduler or Celery beat, or simple cron simulation)

### 9.22 — System Health & Monitoring (Admin)
- `/api/v1/admin/health` returns: DB connection, Redis connection, disk usage, memory, uptime, last seed time
- Prometheus metrics endpoint: `/metrics`
- Key metrics: request count, response time p50/p95/p99, error rate, active WebSocket connections, payment success rate by gateway
- Admin Portal: System Health page with gauges and alerts

### 9.23 — Data Export & Backup
- Admin can export: users (CSV), bookings (CSV), transactions (CSV), analytics (CSV)
- User can export own data: profile, bookings, wallet transactions, savings (JSON) — GDPR compliance
- API: `GET /api/v1/admin/export/{entity}?format=csv`, `GET /api/v1/users/me/export`

### 9.24 — Rate Limiting & API Security
- Rate limit by endpoint tier:
  - Auth: 5 attempts per minute per IP
  - Payments: 10 per hour per user
  - General API: 100 per minute per user
  - Public: 30 per minute per IP
- API key support for third-party integrations
- Request signing for webhook callbacks
- CORS whitelist enforcement
- SQL injection protection (already via SQLAlchemy ORM)
- XSS protection (Content-Security-Policy headers)

### 9.25 — Internationalization (i18n) Foundation
- Backend: all user-facing strings via template system (already in CommunicationService)
- Website: react-i18next setup with en, sw (Swahili) language files
- Mobile: expo-localization with en, sw
- Admin: language selector in settings
- Seed Swahili translations for key UI strings: "Hifadhi Kwa Busara. Safiri Mbali." (Save Smart. Travel Far.)

---

## PHASE 10: UI/UX ENTERPRISE POLISH

### Website Customer Experience:
- **Skeleton loading states** on every page (not just spinners)
- **Toast notifications** (success green, error red, info blue) for all actions
- **Breadcrumb navigation** on detail pages
- **Smooth page transitions** with Framer Motion
- **Image lazy loading** with blur-up placeholders
- **Responsive breakpoints**: mobile (< 640px), tablet (640-1024px), desktop (> 1024px)
- **Accessibility**: ARIA labels, keyboard navigation, focus rings, screen reader support
- **Error boundaries**: graceful error pages with retry button
- **Empty states**: illustrated empty states for "No bookings yet", "No savings goals", etc.
- **Infinite scroll** on list pages with "Load more" fallback
- **Pull-to-refresh** pattern on mobile-optimized views
- **Dark mode** toggle in user settings (respect system preference)

### Admin Portal Experience:
- **Command palette** (Cmd/Ctrl+K): quick search for users, bookings, destinations, pages
- **Keyboard shortcuts**: N for new, E for edit, / for search
- **Bulk actions**: select multiple bookings/users → bulk status change, bulk message
- **Data table features**: column sort, column resize, column visibility toggle, export selection
- **Real-time counters**: unread tickets badge, pending payments badge, new users badge
- **Staff activity feed**: "Grace resolved ticket #1234", "Brian published Diani Beach page"
- **Quick actions sidebar**: most common tasks (create booking, process refund, reply to ticket)
- **Responsive sidebar**: collapses to icons on smaller screens
- **Saved filters**: staff can save frequently used filter combinations

### Mobile Experience:
- **Haptic feedback** on button presses and success actions
- **Bottom sheet modals** for quick actions (top-up, transfer)
- **Swipe gestures**: swipe left on transaction for details, swipe right on notification to dismiss
- **Biometric auth**: Face ID / fingerprint to open app and confirm payments
- **Offline mode**: cache recent data, queue actions for sync when back online
- **Deep linking**: open specific booking/destination from push notification tap
- **Share functionality**: share destination cards, savings goals, referral links via native share sheet
- **App badges**: unread notification count on app icon

---

## EXECUTION INSTRUCTIONS

Run this entire prompt in Claude Code from the `travelsaver-v2` directory.
Execute ALL phases (0-10) sequentially. Work autonomously — no need to ask permission.
After each phase, verify the changes compile/work before moving to the next.
Total estimated files to create/modify: 120+
Maintain all existing seed data and add the Kenya/Africa data on top.

**Architecture Principles:**
1. **Separation of Concerns**: Services handle business logic, API routes handle HTTP, models handle data
2. **DRY**: Shared utilities for pagination, validation, response formatting
3. **Single Source of Truth**: One database session factory, one payment service, one communication service
4. **Fail Gracefully**: Every external call (payment, email, SMS) has try/catch with fallback
5. **Audit Everything**: Every state change logged to ActivityLog
6. **Notify Everything**: Every user-facing action triggers CommunicationService
7. **Secure by Default**: JWT auth, RBAC, rate limiting, input validation, SQL injection protection
8. **Demo-Ready**: All features work with seed data, no external API keys required

**Start with Phase 0 (critical fixes) immediately.**
