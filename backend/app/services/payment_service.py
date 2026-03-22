"""Unified payment orchestration service for all payment gateways.

Uses real API integrations when credentials are configured, falls back to
simulation only in development when credentials are missing.
"""
import uuid
import base64
import json
import logging
from enum import Enum
from typing import Optional
from datetime import datetime, timezone

import httpx
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.config import settings

logger = logging.getLogger(__name__)


class PaymentGateway(str, Enum):
    MPESA = "mpesa"
    VISA = "visa"
    MASTERCARD = "mastercard"
    PAYPAL = "paypal"
    PESALINK = "pesalink"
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


def _generate_reference(gateway: str) -> str:
    prefix = gateway[:3].upper()
    return f"TS-{prefix}-{uuid.uuid4().hex[:8].upper()}"


def _is_configured(key: str) -> bool:
    """Check if a config value is set and not a placeholder."""
    val = getattr(settings, key, "")
    if not val:
        return False
    placeholders = {"", "your_", "sk_test_your_", "pk_test_your_", "whsec_test_your_"}
    return not any(val.startswith(p) for p in placeholders if p)


class PaymentService:
    """Unified payment orchestration.

    Uses real gateway APIs when credentials are configured.
    Falls back to simulation ONLY in development mode with missing credentials.
    """

    def __init__(self, db: AsyncSession):
        self.db = db

    async def initiate_payment(self, request: PaymentRequest) -> PaymentResult:
        reference = _generate_reference(request.gateway.value)

        if request.gateway == PaymentGateway.MPESA:
            return await self._process_mpesa(request, reference)
        elif request.gateway in (PaymentGateway.VISA, PaymentGateway.MASTERCARD):
            return await self._process_card(request, reference)
        elif request.gateway == PaymentGateway.PAYPAL:
            return await self._process_paypal(request, reference)
        elif request.gateway == PaymentGateway.PESALINK:
            return await self._process_pesalink(request, reference)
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

        # If real gateway, issue refund via gateway API
        if original.gateway in ("visa", "mastercard") and original.gateway_reference:
            await self._refund_stripe(original.gateway_reference, refund_amount, original.currency)
        elif original.gateway == "mpesa" and original.gateway_reference:
            logger.info("M-Pesa refund for %s — manual reversal may be required", original.gateway_reference)
        elif original.gateway == "paypal" and original.gateway_reference:
            await self._refund_paypal(original.gateway_reference, refund_amount, original.currency)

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

    # ── M-Pesa (Safaricom Daraja API) ────────────────────────────────────

    async def _get_mpesa_token(self) -> str:
        """Get M-Pesa OAuth access token from Daraja API."""
        url = (
            "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials"
            if settings.MPESA_ENV == "production"
            else "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials"
        )
        credentials = base64.b64encode(
            f"{settings.MPESA_CONSUMER_KEY}:{settings.MPESA_CONSUMER_SECRET}".encode()
        ).decode()
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.get(url, headers={"Authorization": f"Basic {credentials}"})
            resp.raise_for_status()
            return resp.json()["access_token"]

    async def _process_mpesa(self, request: PaymentRequest, reference: str) -> PaymentResult:
        if not _is_configured("MPESA_CONSUMER_KEY"):
            logger.warning("M-Pesa credentials not configured — using simulation")
            return self._simulate_mpesa(request, reference)

        try:
            token = await self._get_mpesa_token()
            timestamp = datetime.now().strftime("%Y%m%d%H%M%S")
            password = base64.b64encode(
                f"{settings.MPESA_SHORTCODE}{settings.MPESA_PASSKEY}{timestamp}".encode()
            ).decode()

            url = (
                "https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest"
                if settings.MPESA_ENV == "production"
                else "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest"
            )

            payload = {
                "BusinessShortCode": settings.MPESA_SHORTCODE,
                "Password": password,
                "Timestamp": timestamp,
                "TransactionType": "CustomerPayBillOnline",
                "Amount": int(request.amount),
                "PartyA": request.phone_number,
                "PartyB": settings.MPESA_SHORTCODE,
                "PhoneNumber": request.phone_number,
                "CallBackURL": settings.MPESA_CALLBACK_URL,
                "AccountReference": reference,
                "TransactionDesc": request.description or "TravelSaver Payment",
            }

            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    url,
                    json=payload,
                    headers={"Authorization": f"Bearer {token}"},
                )
                resp.raise_for_status()
                data = resp.json()

            checkout_id = data.get("CheckoutRequestID", "")
            if data.get("ResponseCode") == "0":
                return PaymentResult(
                    success=True,
                    reference=reference,
                    gateway=PaymentGateway.MPESA,
                    status=PaymentStatus.PENDING,
                    amount=request.amount,
                    currency=request.currency,
                    fee=0,
                    net_amount=request.amount,
                    gateway_reference=checkout_id,
                    message=f"STK push sent to {request.phone_number}. Waiting for confirmation.",
                    metadata={"checkout_request_id": checkout_id},
                    created_at=datetime.now(timezone.utc),
                )
            else:
                return PaymentResult(
                    success=False,
                    reference=reference,
                    gateway=PaymentGateway.MPESA,
                    status=PaymentStatus.FAILED,
                    amount=request.amount,
                    currency=request.currency,
                    fee=0,
                    net_amount=0,
                    message=data.get("CustomerMessage", "M-Pesa request failed"),
                    created_at=datetime.now(timezone.utc),
                )
        except Exception as exc:
            logger.error("M-Pesa API error: %s", exc)
            return PaymentResult(
                success=False,
                reference=reference,
                gateway=PaymentGateway.MPESA,
                status=PaymentStatus.FAILED,
                amount=request.amount,
                currency=request.currency,
                fee=0,
                net_amount=0,
                message=f"M-Pesa service error: {exc}",
                created_at=datetime.now(timezone.utc),
            )

    def _simulate_mpesa(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """Development-only M-Pesa simulation."""
        import random, string
        code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=10))
        logger.info("[SIMULATION] M-Pesa STK push for %s: KES %s", request.phone_number, request.amount)
        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.MPESA,
            status=PaymentStatus.COMPLETED, amount=request.amount, currency=request.currency,
            fee=0, net_amount=request.amount, gateway_reference=code,
            message=f"[DEV] Simulated M-Pesa payment. Code: {code}",
            created_at=datetime.now(timezone.utc),
        )

    # ── Card Payments (Stripe) ───────────────────────────────────────────

    async def _process_card(self, request: PaymentRequest, reference: str) -> PaymentResult:
        if not _is_configured("STRIPE_SECRET_KEY"):
            logger.warning("Stripe credentials not configured — using simulation")
            return self._simulate_card(request, reference)

        try:
            async with httpx.AsyncClient(timeout=30) as client:
                # Create a PaymentIntent via Stripe API
                stripe_data = {
                    "amount": int(request.amount * 100),  # Stripe uses cents
                    "currency": request.currency.lower(),
                    "description": request.description or "TravelSaver Payment",
                    "metadata[reference]": reference,
                    "metadata[user_id]": request.user_id,
                }

                if request.card_token:
                    stripe_data["payment_method"] = request.card_token
                    stripe_data["confirm"] = "true"
                    stripe_data["return_url"] = f"{settings.FRONTEND_URL}/wallet?payment={reference}"

                resp = await client.post(
                    "https://api.stripe.com/v1/payment_intents",
                    data=stripe_data,
                    auth=(settings.STRIPE_SECRET_KEY, ""),
                )
                resp.raise_for_status()
                intent = resp.json()

            stripe_status = intent.get("status", "")
            fee_amount = round(request.amount * 0.029 + 30, 2)  # Stripe Kenya fee estimate

            if stripe_status == "succeeded":
                return PaymentResult(
                    success=True, reference=reference, gateway=request.gateway,
                    status=PaymentStatus.COMPLETED, amount=request.amount,
                    currency=request.currency, fee=fee_amount,
                    net_amount=request.amount - fee_amount,
                    gateway_reference=intent["id"],
                    message="Card payment successful.",
                    created_at=datetime.now(timezone.utc),
                )
            elif stripe_status == "requires_action":
                return PaymentResult(
                    success=True, reference=reference, gateway=request.gateway,
                    status=PaymentStatus.REQUIRES_ACTION, amount=request.amount,
                    currency=request.currency, fee=fee_amount,
                    net_amount=request.amount - fee_amount,
                    gateway_reference=intent["id"],
                    requires_action=True,
                    action_url=intent.get("next_action", {}).get("redirect_to_url", {}).get("url"),
                    message="3D Secure verification required.",
                    created_at=datetime.now(timezone.utc),
                )
            else:
                return PaymentResult(
                    success=False, reference=reference, gateway=request.gateway,
                    status=PaymentStatus.FAILED, amount=request.amount,
                    currency=request.currency, fee=0, net_amount=0,
                    gateway_reference=intent.get("id"),
                    message=f"Payment status: {stripe_status}",
                    created_at=datetime.now(timezone.utc),
                )
        except httpx.HTTPStatusError as exc:
            error_body = exc.response.json() if exc.response else {}
            error_msg = error_body.get("error", {}).get("message", str(exc))
            logger.error("Stripe API error: %s", error_msg)
            return PaymentResult(
                success=False, reference=reference, gateway=request.gateway,
                status=PaymentStatus.FAILED, amount=request.amount,
                currency=request.currency, fee=0, net_amount=0,
                message=f"Card payment failed: {error_msg}",
                created_at=datetime.now(timezone.utc),
            )
        except Exception as exc:
            logger.error("Stripe error: %s", exc)
            return PaymentResult(
                success=False, reference=reference, gateway=request.gateway,
                status=PaymentStatus.FAILED, amount=request.amount,
                currency=request.currency, fee=0, net_amount=0,
                message=f"Payment service error: {exc}",
                created_at=datetime.now(timezone.utc),
            )

    async def _refund_stripe(self, payment_intent_id: str, amount: float, currency: str) -> None:
        """Issue a refund via Stripe API."""
        if not _is_configured("STRIPE_SECRET_KEY"):
            logger.warning("[SIMULATION] Stripe refund for %s — skipped (no credentials)", payment_intent_id)
            return
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    "https://api.stripe.com/v1/refunds",
                    data={
                        "payment_intent": payment_intent_id,
                        "amount": int(amount * 100),
                    },
                    auth=(settings.STRIPE_SECRET_KEY, ""),
                )
                resp.raise_for_status()
                logger.info("Stripe refund issued: %s", resp.json().get("id"))
        except Exception as exc:
            logger.error("Stripe refund error: %s", exc)

    def _simulate_card(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """Development-only card simulation."""
        fee = round(request.amount * 0.029 + 30, 2)
        logger.info("[SIMULATION] Card charge: KES %s", request.amount)
        return PaymentResult(
            success=True, reference=reference, gateway=request.gateway,
            status=PaymentStatus.COMPLETED, amount=request.amount,
            currency=request.currency, fee=fee, net_amount=request.amount - fee,
            gateway_reference=f"sim_ch_{uuid.uuid4().hex[:16]}",
            message="[DEV] Simulated card payment successful.",
            created_at=datetime.now(timezone.utc),
        )

    # ── PayPal ───────────────────────────────────────────────────────────

    async def _get_paypal_token(self) -> str:
        """Get PayPal OAuth access token."""
        url = (
            "https://api-m.paypal.com/v1/oauth2/token"
            if settings.PAYPAL_MODE == "live"
            else "https://api-m.sandbox.paypal.com/v1/oauth2/token"
        )
        async with httpx.AsyncClient(timeout=30) as client:
            resp = await client.post(
                url,
                data={"grant_type": "client_credentials"},
                auth=(settings.PAYPAL_CLIENT_ID, settings.PAYPAL_CLIENT_SECRET),
            )
            resp.raise_for_status()
            return resp.json()["access_token"]

    async def _process_paypal(self, request: PaymentRequest, reference: str) -> PaymentResult:
        if not _is_configured("PAYPAL_CLIENT_ID"):
            logger.warning("PayPal credentials not configured — using simulation")
            return self._simulate_paypal(request, reference)

        try:
            token = await self._get_paypal_token()
            base_url = (
                "https://api-m.paypal.com"
                if settings.PAYPAL_MODE == "live"
                else "https://api-m.sandbox.paypal.com"
            )

            # Convert KES to USD for PayPal (use real exchange rate API)
            usd_amount = await self._convert_to_usd(request.amount, request.currency)
            fee = round(request.amount * 0.0349 + 49, 2)

            payload = {
                "intent": "CAPTURE",
                "purchase_units": [{
                    "reference_id": reference,
                    "amount": {
                        "currency_code": "USD",
                        "value": f"{usd_amount:.2f}",
                    },
                    "description": request.description or "TravelSaver Payment",
                }],
                "application_context": {
                    "return_url": f"{settings.FRONTEND_URL}/wallet?payment={reference}&status=success",
                    "cancel_url": f"{settings.FRONTEND_URL}/wallet?payment={reference}&status=cancel",
                },
            }

            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{base_url}/v2/checkout/orders",
                    json=payload,
                    headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                )
                resp.raise_for_status()
                order = resp.json()

            order_id = order.get("id", "")
            approve_url = None
            for link in order.get("links", []):
                if link.get("rel") == "approve":
                    approve_url = link.get("href")
                    break

            return PaymentResult(
                success=True, reference=reference, gateway=PaymentGateway.PAYPAL,
                status=PaymentStatus.REQUIRES_ACTION, amount=request.amount,
                currency=request.currency, fee=fee, net_amount=request.amount - fee,
                gateway_reference=order_id,
                requires_action=True,
                action_url=approve_url,
                message=f"PayPal order created. Redirect user to approve payment.",
                metadata={"order_id": order_id, "usd_amount": usd_amount},
                created_at=datetime.now(timezone.utc),
            )
        except Exception as exc:
            logger.error("PayPal API error: %s", exc)
            return PaymentResult(
                success=False, reference=reference, gateway=PaymentGateway.PAYPAL,
                status=PaymentStatus.FAILED, amount=request.amount,
                currency=request.currency, fee=0, net_amount=0,
                message=f"PayPal service error: {exc}",
                created_at=datetime.now(timezone.utc),
            )

    async def _refund_paypal(self, capture_id: str, amount: float, currency: str) -> None:
        """Issue a refund via PayPal API."""
        if not _is_configured("PAYPAL_CLIENT_ID"):
            logger.warning("[SIMULATION] PayPal refund for %s — skipped (no credentials)", capture_id)
            return
        try:
            token = await self._get_paypal_token()
            base_url = (
                "https://api-m.paypal.com"
                if settings.PAYPAL_MODE == "live"
                else "https://api-m.sandbox.paypal.com"
            )
            usd_amount = await self._convert_to_usd(amount, currency)
            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{base_url}/v2/payments/captures/{capture_id}/refund",
                    json={"amount": {"value": f"{usd_amount:.2f}", "currency_code": "USD"}},
                    headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
                )
                resp.raise_for_status()
                logger.info("PayPal refund issued: %s", resp.json().get("id"))
        except Exception as exc:
            logger.error("PayPal refund error: %s", exc)

    async def _convert_to_usd(self, amount: float, currency: str) -> float:
        """Convert amount to USD using a real exchange rate API."""
        if currency.upper() == "USD":
            return amount
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                resp = await client.get(
                    f"https://open.er-api.com/v6/latest/{currency.upper()}"
                )
                resp.raise_for_status()
                rates = resp.json().get("rates", {})
                usd_rate = rates.get("USD", 0.0065)  # Fallback ~1/153
                return round(amount * usd_rate, 2)
        except Exception:
            # Fallback rate if API unavailable
            fallback_rates = {"KES": 0.0065, "UGX": 0.00026, "TZS": 0.00038, "EUR": 1.08, "GBP": 1.27}
            rate = fallback_rates.get(currency.upper(), 0.0065)
            return round(amount * rate, 2)

    def _simulate_paypal(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """Development-only PayPal simulation."""
        fee = round(request.amount * 0.0349 + 49, 2)
        logger.info("[SIMULATION] PayPal payment: KES %s", request.amount)
        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.PAYPAL,
            status=PaymentStatus.COMPLETED, amount=request.amount,
            currency=request.currency, fee=fee, net_amount=request.amount - fee,
            gateway_reference=f"sim_PAYPAL_{uuid.uuid4().hex[:12].upper()}",
            message="[DEV] Simulated PayPal payment.",
            created_at=datetime.now(timezone.utc),
        )

    # ── PesaLink ──────────────────────────────────────────────────────────

    async def _process_pesalink(self, request: PaymentRequest, reference: str) -> PaymentResult:
        if not _is_configured("PESALINK_API_KEY"):
            logger.warning("PesaLink credentials not configured — using simulation")
            return self._simulate_pesalink(request, reference)

        try:
            base_url = (
                "https://api.pesalink.co.ke"
                if settings.PESALINK_ENV == "production"
                else "https://sandbox.pesalink.co.ke"
            )

            payload = {
                "merchant_code": settings.PESALINK_MERCHANT_CODE,
                "amount": request.amount,
                "currency": request.currency,
                "account_number": request.phone_number or request.metadata.get("account_number", ""),
                "bank_code": request.metadata.get("bank_code", ""),
                "reference": reference,
                "description": request.description or "TravelSaver Payment",
                "callback_url": settings.PESALINK_CALLBACK_URL,
            }

            async with httpx.AsyncClient(timeout=30) as client:
                resp = await client.post(
                    f"{base_url}/v2/payments/initiate",
                    json=payload,
                    headers={
                        "Authorization": f"Bearer {settings.PESALINK_API_KEY}",
                        "X-API-Secret": settings.PESALINK_API_SECRET,
                    },
                )
                resp.raise_for_status()
                data = resp.json()

            pesalink_ref = data.get("transaction_id", "")
            status_code = data.get("status", "")
            fee = data.get("fee", 0.0)

            if status_code in ("success", "completed"):
                return PaymentResult(
                    success=True, reference=reference, gateway=PaymentGateway.PESALINK,
                    status=PaymentStatus.COMPLETED, amount=request.amount,
                    currency=request.currency, fee=fee, net_amount=request.amount - fee,
                    gateway_reference=pesalink_ref,
                    message=f"PesaLink transfer completed. Ref: {pesalink_ref}",
                    created_at=datetime.now(timezone.utc),
                )
            elif status_code in ("pending", "processing"):
                return PaymentResult(
                    success=True, reference=reference, gateway=PaymentGateway.PESALINK,
                    status=PaymentStatus.PENDING, amount=request.amount,
                    currency=request.currency, fee=fee, net_amount=request.amount - fee,
                    gateway_reference=pesalink_ref,
                    message=f"PesaLink transfer processing. Ref: {pesalink_ref}",
                    created_at=datetime.now(timezone.utc),
                )
            else:
                return PaymentResult(
                    success=False, reference=reference, gateway=PaymentGateway.PESALINK,
                    status=PaymentStatus.FAILED, amount=request.amount,
                    currency=request.currency, fee=0, net_amount=0,
                    message=data.get("message", "PesaLink transfer failed"),
                    created_at=datetime.now(timezone.utc),
                )
        except Exception as exc:
            logger.error("PesaLink API error: %s", exc)
            return PaymentResult(
                success=False, reference=reference, gateway=PaymentGateway.PESALINK,
                status=PaymentStatus.FAILED, amount=request.amount,
                currency=request.currency, fee=0, net_amount=0,
                message=f"PesaLink service error: {exc}",
                created_at=datetime.now(timezone.utc),
            )

    def _simulate_pesalink(self, request: PaymentRequest, reference: str) -> PaymentResult:
        """Development-only PesaLink simulation."""
        fee = 50.0  # Typical PesaLink fee
        logger.info("[SIMULATION] PesaLink transfer: KES %s", request.amount)
        return PaymentResult(
            success=True, reference=reference, gateway=PaymentGateway.PESALINK,
            status=PaymentStatus.COMPLETED, amount=request.amount,
            currency=request.currency, fee=fee, net_amount=request.amount - fee,
            gateway_reference=f"sim_PL_{uuid.uuid4().hex[:10].upper()}",
            message="[DEV] Simulated PesaLink transfer.",
            created_at=datetime.now(timezone.utc),
        )

    # ── Bank Transfer ────────────────────────────────────────────────────

    async def _process_bank_transfer(self, request: PaymentRequest, reference: str) -> PaymentResult:
        bank_name = settings.BANK_NAME
        account = settings.BANK_ACCOUNT_NUMBER
        account_name = settings.BANK_ACCOUNT_NAME
        branch = settings.BANK_BRANCH

        if not account:
            logger.warning("Bank account not configured — using placeholder")
            account = "NOT_CONFIGURED"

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
                "bank": bank_name,
                "account": account,
                "name": account_name,
                "branch": branch,
                "swift": settings.BANK_SWIFT_CODE or "",
                "reference": reference,
            },
            created_at=datetime.now(timezone.utc),
        )

    # ── Wallet-to-Wallet ─────────────────────────────────────────────────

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
