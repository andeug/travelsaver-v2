"""Webhook endpoints for external payment gateway callbacks.

Each endpoint:
1. Validates the incoming payload / signature.
2. Finds the matching ``PaymentTransaction`` in the database.
3. Updates its status.
4. Publishes an event via the ``event_bus``.
"""

import hashlib
import hmac
import json
import logging
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.events.event_bus import EventType, event_bus
from app.models.payment import PaymentTransaction

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/webhooks", tags=["Webhooks"])


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _find_transaction(db: AsyncSession, reference: str) -> PaymentTransaction:
    """Look up a PaymentTransaction by its reference or gateway_reference."""
    stmt = select(PaymentTransaction).where(
        (PaymentTransaction.reference == reference)
        | (PaymentTransaction.gateway_reference == reference)
    )
    result = await db.execute(stmt)
    txn = result.scalars().first()
    if txn is None:
        raise HTTPException(status_code=404, detail="Transaction not found")
    return txn


async def _complete_transaction(
    db: AsyncSession,
    txn: PaymentTransaction,
    gateway_reference: str | None = None,
) -> dict[str, Any]:
    """Mark a transaction as completed and publish the payment event."""
    txn.status = "completed"
    txn.completed_at = datetime.now(timezone.utc)
    if gateway_reference:
        txn.gateway_reference = gateway_reference

    await db.commit()

    event_data = {
        "transaction_id": str(txn.id),
        "reference": txn.reference,
        "gateway": txn.gateway,
        "gateway_reference": txn.gateway_reference,
        "amount": txn.amount,
        "currency": txn.currency,
        "user_id": str(txn.user_id),
    }

    try:
        await event_bus.publish(EventType.PAYMENT_COMPLETED, event_data)
    except Exception:
        logger.exception("Failed to publish PAYMENT_COMPLETED event for %s", txn.reference)

    return event_data


async def _fail_transaction(
    db: AsyncSession,
    txn: PaymentTransaction,
    reason: str = "",
) -> dict[str, Any]:
    """Mark a transaction as failed and publish the failure event."""
    txn.status = "failed"
    await db.commit()

    event_data = {
        "transaction_id": str(txn.id),
        "reference": txn.reference,
        "gateway": txn.gateway,
        "amount": txn.amount,
        "currency": txn.currency,
        "user_id": str(txn.user_id),
        "reason": reason,
    }

    try:
        await event_bus.publish(EventType.PAYMENT_FAILED, event_data)
    except Exception:
        logger.exception("Failed to publish PAYMENT_FAILED event for %s", txn.reference)

    return event_data


# ---------------------------------------------------------------------------
# M-Pesa Webhook
# ---------------------------------------------------------------------------

def _verify_mpesa_signature(body: bytes, signature: str) -> bool:
    """Verify the M-Pesa callback signature using the configured passkey.

    M-Pesa uses a SHA-256 HMAC of the raw body with the API passkey.  In demo
    mode (no passkey configured) the signature check is skipped.
    """
    passkey = getattr(settings, "MPESA_PASSKEY", "")
    if not passkey:
        if settings.APP_ENV == "production":
            logger.error("M-Pesa passkey not configured in production — rejecting webhook")
            return False
        logger.warning("[DEV] M-Pesa passkey not configured — accepting unsigned webhook")
        return True
    expected = hmac.new(passkey.encode(), body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature)


@router.post("/mpesa", summary="M-Pesa payment callback")
async def mpesa_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    x_mpesa_signature: str = Header(default=""),
):
    """Receive and process M-Pesa payment result callbacks.

    Safaricom sends a JSON payload containing the transaction result after an
    STK push completes (or fails).
    """
    body = await request.body()

    if not _verify_mpesa_signature(body, x_mpesa_signature):
        logger.warning("Invalid M-Pesa signature received")
        raise HTTPException(status_code=403, detail="Invalid signature")

    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    logger.info("M-Pesa webhook received: %s", json.dumps(payload)[:500])

    # Safaricom wraps the result in Body.stkCallback
    stk_callback = (
        payload.get("Body", {}).get("stkCallback", {})
    )
    result_code = stk_callback.get("ResultCode")
    checkout_request_id = stk_callback.get("CheckoutRequestID", "")

    # Also support a flat payload with "reference" for simpler integrations
    reference = (
        payload.get("reference")
        or payload.get("TransactionID")
        or checkout_request_id
    )

    if not reference:
        raise HTTPException(status_code=400, detail="Missing transaction reference")

    txn = await _find_transaction(db, reference)

    if result_code == 0 or result_code is None:
        # Extract M-Pesa receipt number from callback metadata if available
        mpesa_receipt = ""
        for item in stk_callback.get("CallbackMetadata", {}).get("Item", []):
            if item.get("Name") == "MpesaReceiptNumber":
                mpesa_receipt = item.get("Value", "")
                break

        event_data = await _complete_transaction(
            db, txn, gateway_reference=mpesa_receipt or reference,
        )
        return {"ResultCode": 0, "ResultDesc": "Accepted", "data": event_data}
    else:
        result_desc = stk_callback.get("ResultDesc", "Payment failed")
        event_data = await _fail_transaction(db, txn, reason=result_desc)
        return {"ResultCode": result_code, "ResultDesc": result_desc, "data": event_data}


# ---------------------------------------------------------------------------
# Stripe Webhook
# ---------------------------------------------------------------------------

def _verify_stripe_signature(body: bytes, sig_header: str) -> bool:
    """Verify a Stripe webhook signature (``Stripe-Signature`` header).

    Uses the ``STRIPE_WEBHOOK_SECRET`` from settings to compute the expected
    HMAC.  Returns ``True`` if valid, or if the secret is not configured
    (demo mode).
    """
    webhook_secret = settings.STRIPE_WEBHOOK_SECRET
    if not webhook_secret or webhook_secret.startswith("whsec_test_your_"):
        if settings.APP_ENV == "production":
            logger.error("Stripe webhook secret not configured in production — rejecting webhook")
            return False
        logger.warning("[DEV] Stripe webhook secret not configured — accepting unsigned webhook")
        return True

    # Stripe sends: t=<timestamp>,v1=<signature>[,v1=<sig>...]
    parts: dict[str, str] = {}
    for element in sig_header.split(","):
        key_val = element.split("=", 1)
        if len(key_val) == 2:
            parts.setdefault(key_val[0].strip(), key_val[1].strip())

    timestamp = parts.get("t", "")
    expected_sig = parts.get("v1", "")
    if not timestamp or not expected_sig:
        return False

    signed_payload = f"{timestamp}.".encode() + body
    computed = hmac.new(
        webhook_secret.encode(), signed_payload, hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(computed, expected_sig)


@router.post("/stripe", summary="Stripe payment webhook")
async def stripe_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    stripe_signature: str = Header(default="", alias="Stripe-Signature"),
):
    """Handle Stripe webhook events.

    Supported event types:
    - ``checkout.session.completed``
    - ``payment_intent.succeeded``
    - ``payment_intent.payment_failed``
    """
    body = await request.body()

    if not _verify_stripe_signature(body, stripe_signature):
        logger.warning("Invalid Stripe webhook signature")
        raise HTTPException(status_code=403, detail="Invalid signature")

    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event_type = payload.get("type", "")
    data_object = payload.get("data", {}).get("object", {})

    logger.info("Stripe webhook received: type=%s id=%s", event_type, payload.get("id"))

    # Resolve the internal reference from Stripe metadata or client_reference_id
    reference = (
        data_object.get("client_reference_id")
        or data_object.get("metadata", {}).get("reference")
        or data_object.get("id", "")
    )

    if not reference:
        raise HTTPException(status_code=400, detail="Missing transaction reference")

    txn = await _find_transaction(db, reference)

    if event_type in ("checkout.session.completed", "payment_intent.succeeded"):
        gateway_ref = data_object.get("payment_intent") or data_object.get("id", "")
        event_data = await _complete_transaction(db, txn, gateway_reference=gateway_ref)
        return {"status": "ok", "event_type": event_type, "data": event_data}

    elif event_type == "payment_intent.payment_failed":
        failure_message = (
            data_object.get("last_payment_error", {}).get("message", "Payment failed")
        )
        event_data = await _fail_transaction(db, txn, reason=failure_message)
        return {"status": "ok", "event_type": event_type, "data": event_data}

    else:
        # Acknowledge unhandled event types gracefully
        logger.info("Unhandled Stripe event type: %s", event_type)
        return {"status": "ignored", "event_type": event_type}


# ---------------------------------------------------------------------------
# PayPal Webhook
# ---------------------------------------------------------------------------

def _verify_paypal_signature(body: bytes, headers: dict[str, str]) -> bool:
    """Verify a PayPal webhook signature.

    In production this would call PayPal's ``/v1/notifications/verify-webhook-signature``
    endpoint.  In demo mode the check is skipped.
    """
    paypal_secret = settings.PAYPAL_CLIENT_SECRET
    if not paypal_secret or paypal_secret.startswith("your_"):
        if settings.APP_ENV == "production":
            logger.error("PayPal credentials not configured in production — rejecting webhook")
            return False
        logger.warning("[DEV] PayPal credentials not configured — accepting unsigned webhook")
        return True

    # A robust implementation would POST to PayPal's verification API.
    # For now, compute HMAC-SHA256 as a lightweight check.
    transmission_sig = headers.get("paypal-transmission-sig", "")
    if not transmission_sig:
        return False

    computed = hmac.new(
        paypal_secret.encode(), body, hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(computed, transmission_sig)


@router.post("/paypal", summary="PayPal payment webhook")
async def paypal_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Handle PayPal webhook notifications.

    Supported event types:
    - ``PAYMENT.CAPTURE.COMPLETED``
    - ``PAYMENT.CAPTURE.DENIED``
    """
    body = await request.body()
    headers = {k.lower(): v for k, v in request.headers.items()}

    if not _verify_paypal_signature(body, headers):
        logger.warning("Invalid PayPal webhook signature")
        raise HTTPException(status_code=403, detail="Invalid signature")

    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid JSON payload")

    event_type = payload.get("event_type", "")
    resource = payload.get("resource", {})

    logger.info("PayPal webhook received: event_type=%s id=%s", event_type, payload.get("id"))

    # Resolve the internal reference
    reference = (
        resource.get("custom_id")
        or resource.get("invoice_id")
        or resource.get("id", "")
    )

    if not reference:
        raise HTTPException(status_code=400, detail="Missing transaction reference")

    txn = await _find_transaction(db, reference)

    if event_type == "PAYMENT.CAPTURE.COMPLETED":
        gateway_ref = resource.get("id", "")
        event_data = await _complete_transaction(db, txn, gateway_reference=gateway_ref)
        return {"status": "ok", "event_type": event_type, "data": event_data}

    elif event_type == "PAYMENT.CAPTURE.DENIED":
        reason = resource.get("status_details", {}).get("reason", "Payment denied")
        event_data = await _fail_transaction(db, txn, reason=reason)
        return {"status": "ok", "event_type": event_type, "data": event_data}

    else:
        logger.info("Unhandled PayPal event type: %s", event_type)
        return {"status": "ignored", "event_type": event_type}
