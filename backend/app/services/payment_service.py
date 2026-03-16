import logging
from typing import Any, Dict, Optional
from datetime import datetime
from decimal import Decimal
import uuid

logger = logging.getLogger(__name__)


class PaymentResult:
    def __init__(self, payment_id: str, status: str, amount: float, currency: str,
                 method: str, timestamp: datetime, transaction_id: Optional[str] = None):
        self.payment_id = payment_id
        self.status = status
        self.amount = amount
        self.currency = currency
        self.method = method
        self.timestamp = timestamp
        self.transaction_id = transaction_id or str(uuid.uuid4())

    def to_dict(self) -> Dict[str, Any]:
        return {
            "payment_id": self.payment_id,
            "status": self.status,
            "amount": round(self.amount, 2),
            "currency": self.currency,
            "method": self.method,
            "transaction_id": self.transaction_id,
            "timestamp": self.timestamp.isoformat()
        }


class RefundResult:
    def __init__(self, refund_id: str, payment_id: str, status: str, amount: float,
                 reason: str, timestamp: datetime):
        self.refund_id = refund_id
        self.payment_id = payment_id
        self.status = status
        self.amount = amount
        self.reason = reason
        self.timestamp = timestamp

    def to_dict(self) -> Dict[str, Any]:
        return {
            "refund_id": self.refund_id,
            "payment_id": self.payment_id,
            "status": self.status,
            "amount": round(self.amount, 2),
            "reason": self.reason,
            "timestamp": self.timestamp.isoformat()
        }


# Mock payment gateway storage
_payment_storage: Dict[str, Dict[str, Any]] = {}
_refund_storage: Dict[str, Dict[str, Any]] = {}


async def process_payment(
    amount: float,
    currency: str,
    method: str,
    metadata: Dict[str, Any]
) -> Dict[str, Any]:
    """
    Process a payment using a mock payment gateway.
    Supports: credit_card, debit_card, digital_wallet, bank_transfer, paypal
    """
    try:
        payment_id = f"pay_{uuid.uuid4().hex[:12]}"

        # Validate payment details
        if amount <= 0:
            raise ValueError("Amount must be positive")

        if currency not in ["USD", "EUR", "GBP", "JPY", "AUD", "CAD"]:
            raise ValueError(f"Unsupported currency: {currency}")

        supported_methods = ["credit_card", "debit_card", "digital_wallet", "bank_transfer", "paypal"]
        if method not in supported_methods:
            raise ValueError(f"Unsupported payment method: {method}")

        # Mock validation - simulate 99% success rate
        import random
        if random.random() > 0.99:
            status = "failed"
            reason = "Insufficient funds"
        else:
            status = "completed"
            reason = None

        result = PaymentResult(
            payment_id=payment_id,
            status=status,
            amount=amount,
            currency=currency,
            method=method,
            timestamp=datetime.utcnow()
        )

        # Store payment
        _payment_storage[payment_id] = {
            "payment_id": payment_id,
            "status": status,
            "amount": amount,
            "currency": currency,
            "method": method,
            "metadata": metadata,
            "timestamp": datetime.utcnow(),
            "transaction_id": result.transaction_id,
            "reason": reason
        }

        if status == "completed":
            logger.info(f"Payment {payment_id} processed successfully for {amount} {currency}")
        else:
            logger.warning(f"Payment {payment_id} failed: {reason}")

        return result.to_dict()

    except Exception as e:
        logger.error(f"Error processing payment: {e}")
        raise


async def process_refund(
    payment_id: str,
    amount: Optional[float] = None
) -> Dict[str, Any]:
    """
    Process a refund for a previous payment.
    If amount is not specified, refund the full payment amount.
    """
    try:
        # Retrieve original payment
        if payment_id not in _payment_storage:
            raise ValueError(f"Payment {payment_id} not found")

        payment = _payment_storage[payment_id]

        if payment["status"] != "completed":
            raise ValueError(f"Cannot refund payment with status: {payment['status']}")

        # Default to full refund
        refund_amount = amount or payment["amount"]

        if refund_amount > payment["amount"]:
            raise ValueError("Refund amount exceeds original payment")

        refund_id = f"ref_{uuid.uuid4().hex[:12]}"

        refund = RefundResult(
            refund_id=refund_id,
            payment_id=payment_id,
            status="completed",
            amount=refund_amount,
            reason="Customer requested refund",
            timestamp=datetime.utcnow()
        )

        # Store refund
        _refund_storage[refund_id] = {
            "refund_id": refund_id,
            "payment_id": payment_id,
            "status": "completed",
            "amount": refund_amount,
            "currency": payment["currency"],
            "timestamp": datetime.utcnow(),
        }

        # Update payment status
        _payment_storage[payment_id]["refunded_amount"] = refund_amount
        if refund_amount == payment["amount"]:
            _payment_storage[payment_id]["status"] = "refunded"
        else:
            _payment_storage[payment_id]["status"] = "partially_refunded"

        logger.info(f"Refund {refund_id} processed for payment {payment_id}: {refund_amount}")
        return refund.to_dict()

    except Exception as e:
        logger.error(f"Error processing refund: {e}")
        raise


async def get_payment_status(payment_id: str) -> Dict[str, Any]:
    """
    Get the current status of a payment.
    """
    try:
        if payment_id not in _payment_storage:
            raise ValueError(f"Payment {payment_id} not found")

        payment = _payment_storage[payment_id]

        return {
            "payment_id": payment_id,
            "status": payment["status"],
            "amount": round(payment["amount"], 2),
            "currency": payment["currency"],
            "method": payment["method"],
            "timestamp": payment["timestamp"].isoformat(),
            "transaction_id": payment.get("transaction_id"),
            "refunded_amount": round(payment.get("refunded_amount", 0), 2),
            "metadata": payment.get("metadata", {})
        }

    except Exception as e:
        logger.error(f"Error retrieving payment status: {e}")
        raise
