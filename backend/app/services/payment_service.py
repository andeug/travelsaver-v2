"""Unified payment orchestration service for all payment gateways."""
import uuid
import random
import string
import json
import logging
from enum import Enum
from typing import Optional
from datetime import datetime, timezone
from pydantic import BaseModel

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

logger = logging.getLogger(__name__)


class PaymentGateway(str, Enum):
    MPESA = "mpesa"
    VISA = "visa"
    MASTERCARD = "mastercard"
    PAYPAL = "paypal"
    BANK_TRANSFER = "bank_transfer"
    WALLET = "wallet"


class PaymentStatus(str, Enum):
    INITIATED = "initiated"
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"
    REFUNDED = "refunded"
    REQUIRES_ACTION = "requires_action"


class PaymentRequest(BaseModel):
    user_id: str
    amount: float
    currency: str = "KES"
    gateway: PaymentGateway
    description: str = ""
    metadata: dict = {}
    phone_number: Optional[str] = None
    card_token: Optional[str] = None
    card_number: Optional[str] = None
    card_expiry: Optional[str] = None
    card_cvv: Optional[str] = None
    card_holder: Optional[str] = None
    paypal_email: Optional[str] = None
    save_method: bool = False


class PaymentResult(BaseModel):
    success: bool
    reference: str
    gateway: PaymentGateway
    status: PaymentStatus
    amount: float
    currency: str
    fee: float = 0.0
    net_amount: float
    gateway_reference: Optional[str] = None
    requires_action: bool = False
    action_url: Optional[str] = None
    message: str = ""
    metadata: dict = {}
    created_at: datetime


def _generate_mpesa_code() -> str:
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=10))


def _generate_reference(gateway: str) -> str:
    prefix = gateway[:3].upper()
    return f"TS-{prefix}-{uuid.uuid4().hex[:8].upper()}"


class PaymentService:
    """Unified payment orchestration. Demo mode simulates all gateways."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.demo_mode = True

    async def initiate_payment(self, request: PaymentRequest) -> PaymentResult:
        reference = _generate_reference(request.gateway.value)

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

    async def verify_payment(self, reference: str) -> dict:
        from app.models.payment import PaymentTransaction
        stmt = select(PaymentTransaction).where(PaymentTransaction.reference == reference)
        result = await self.db.execute(stmt)
        txn = result.scalars().first()
        if not txn:
            return {"status": "not_found", "reference": reference}
        return {
            "status": txn.status,
            "reference": txn.reference,
            "amount": txn.amount,
            "gateway": txn.gateway,
            "gateway_reference": txn.gateway_reference,
        }

    async def process_refund(self, transaction_id: str, amount: float, reason: str, staff_id: str = None) -> PaymentResult:
        from app.models.payment import PaymentTransaction
        from app.models.savings import Wallet, WalletTransaction, WalletTransactionType
        from app.models.user import ActivityLog

        stmt = select(PaymentTransaction).where(PaymentTransaction.id == uuid.UUID(transaction_id))
        result = await self.db.execute(stmt)
        original = result.scalars().first()
        if not original:
            raise ValueError("Original transaction not found")

        refund_amount = min(amount, original.amount)
        reference = _generate_reference("refund")

        # Credit user wallet
        wallet_stmt = select(Wallet).where(Wallet.user_id == original.user_id)
        wallet_result = await self.db.execute(wallet_stmt)
        wallet = wallet_result.scalars().first()
        if wallet:
            wallet.balance += refund_amount
            wallet.total_withdrawn += refund_amount

            wallet_txn = WalletTransaction(
                wallet_id=wallet.id,
                type=WalletTransactionType.REFUND,
                amount=refund_amount,
                balance_after=wallet.balance,
                description=f"Refund: {reason}",
                reference=reference,
            )
            self.db.add(wallet_txn)

        # Create refund transaction record
        refund_txn = PaymentTransaction(
            user_id=original.user_id,
            reference=reference,
            gateway=original.gateway,
            gateway_reference=f"REF-{uuid.uuid4().hex[:8].upper()}",
            transaction_type="refund",
            amount=refund_amount,
            fee=0,
            net_amount=refund_amount,
            currency=original.currency,
            status="completed",
            description=f"Refund of {original.reference}: {reason}",
            initiated_by=uuid.UUID(staff_id) if staff_id else None,
            refund_of=original.id,
            completed_at=datetime.now(timezone.utc),
        )
        self.db.add(refund_txn)

        if staff_id:
            log = ActivityLog(
                user_id=uuid.UUID(staff_id),
                action="process_refund",
                resource_type="payment",
                resource_id=str(original.id),
                details=json.dumps({"amount": refund_amount, "reason": reason}),
            )
            self.db.add(log)

        await self.db.flush()

        return PaymentResult(
            success=True,
            reference=reference,
            gateway=PaymentGateway(original.gateway),
            status=PaymentStatus.REFUNDED,
            amount=refund_amount,
            currency=original.currency,
            fee=0,
            net_amount=refund_amount,
            message=f"Refund of KES {refund_amount:,.0f} processed successfully",
            created_at=datetime.now(timezone.utc),
        )

    async def _process_mpesa(self, request: PaymentRequest, reference: str) -> PaymentResult:
        fee = 0.0
        gateway_ref = _generate_mpesa_code()
        logger.info(f"M-Pesa STK push initiated for {request.phone_number}: KES {request.amount}")
        return PaymentResult(
            success=True,
            reference=reference,
            gateway=PaymentGateway.MPESA,
            status=PaymentStatus.COMPLETED,
            amount=request.amount,
            currency=request.currency,
            fee=fee,
            net_amount=request.amount,
            gateway_reference=gateway_ref,
            message=f"M-Pesa payment confirmed. Code: {gateway_ref}",
            created_at=datetime.now(timezone.utc),
        )

    async def _process_card(self, request: PaymentRequest, reference: str) -> PaymentResult:
        fee = round(request.amount * 0.029 + 30, 2)
        requires_3ds = request.amount > 50000

        card_num = (request.card_number or "").replace(" ", "")
        if card_num == "4000000000000002":
            return PaymentResult(
                success=False,
                reference=reference,
                gateway=request.gateway,
                status=PaymentStatus.FAILED,
                amount=request.amount,
                currency=request.currency,
                fee=0,
                net_amount=0,
                message="Card declined. Insufficient funds.",
                created_at=datetime.now(timezone.utc),
            )

        return PaymentResult(
            success=True,
            reference=reference,
            gateway=request.gateway,
            status=PaymentStatus.COMPLETED if not requires_3ds else PaymentStatus.REQUIRES_ACTION,
            amount=request.amount,
            currency=request.currency,
            fee=fee,
            net_amount=request.amount - fee,
            gateway_reference=f"ch_{uuid.uuid4().hex[:24]}",
            requires_action=requires_3ds,
            message="Card payment successful." if not requires_3ds else "3D Secure verification required.",
            created_at=datetime.now(timezone.utc),
        )

    async def _process_paypal(self, request: PaymentRequest, reference: str) -> PaymentResult:
        exchange_rate = 153.0
        usd_amount = round(request.amount / exchange_rate, 2)
        fee = round(request.amount * 0.0349 + 49, 2)

        return PaymentResult(
            success=True,
            reference=reference,
            gateway=PaymentGateway.PAYPAL,
            status=PaymentStatus.COMPLETED,
            amount=request.amount,
            currency=request.currency,
            fee=fee,
            net_amount=request.amount - fee,
            gateway_reference=f"PAYPAL-{uuid.uuid4().hex[:12].upper()}",
            message=f"PayPal payment of USD {usd_amount} (KES {request.amount:,.0f}) confirmed.",
            created_at=datetime.now(timezone.utc),
        )

    async def _process_bank_transfer(self, request: PaymentRequest, reference: str) -> PaymentResult:
        return PaymentResult(
            success=True,
            reference=reference,
            gateway=PaymentGateway.BANK_TRANSFER,
            status=PaymentStatus.PENDING,
            amount=request.amount,
            currency=request.currency,
            fee=0,
            net_amount=request.amount,
            message="Bank transfer instructions generated. Transfer will be confirmed upon receipt.",
            metadata={
                "bank": "KCB Bank Kenya",
                "account": "1234567890",
                "name": "TravelSaver Ltd",
                "branch": "Nairobi Main",
            },
            created_at=datetime.now(timezone.utc),
        )

    async def _process_wallet(self, request: PaymentRequest, reference: str) -> PaymentResult:
        from app.models.savings import Wallet, WalletTransaction, WalletTransactionType

        wallet_stmt = select(Wallet).where(Wallet.user_id == uuid.UUID(request.user_id))
        result = await self.db.execute(wallet_stmt)
        wallet = result.scalars().first()

        if not wallet:
            return PaymentResult(
                success=False, reference=reference, gateway=PaymentGateway.WALLET,
                status=PaymentStatus.FAILED, amount=request.amount, currency=request.currency,
                fee=0, net_amount=0, message="Wallet not found.",
                created_at=datetime.now(timezone.utc),
            )

        if wallet.balance < request.amount:
            return PaymentResult(
                success=False, reference=reference, gateway=PaymentGateway.WALLET,
                status=PaymentStatus.FAILED, amount=request.amount, currency=request.currency,
                fee=0, net_amount=0, message="Insufficient wallet balance.",
                created_at=datetime.now(timezone.utc),
            )

        wallet.balance -= request.amount
        wallet.total_spent += request.amount

        txn = WalletTransaction(
            wallet_id=wallet.id,
            type=WalletTransactionType.PAYMENT,
            amount=-request.amount,
            balance_after=wallet.balance,
            description=request.description,
            reference=reference,
        )
        self.db.add(txn)
        await self.db.flush()

        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.WALLET,
            status=PaymentStatus.COMPLETED, amount=request.amount, currency=request.currency,
            fee=0, net_amount=request.amount,
            message=f"KES {request.amount:,.0f} paid from wallet. Balance: KES {wallet.balance:,.0f}",
            created_at=datetime.now(timezone.utc),
        )
