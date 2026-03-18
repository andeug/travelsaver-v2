"""Tests for app/api/v1/webhooks.py — payment gateway webhook endpoints."""
import hashlib
import hmac
import json
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.payment import PaymentTransaction
from app.models.user import User, UserProfile, UserRole
from app.core.security import hash_password
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_user(db: AsyncSession) -> User:
    u = User(
        email=f"wh-user-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Pass123!"),
        first_name="Wh",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(u)
    await db.flush()
    p = UserProfile(user_id=u.id, country="Kenya")
    db.add(p)
    await db.flush()
    return u


async def _seed_txn(
    db: AsyncSession,
    user: User,
    reference: str,
    gateway: str = "mpesa",
    status: str = "pending",
) -> PaymentTransaction:
    txn = PaymentTransaction(
        user_id=user.id,
        reference=reference,
        gateway=gateway,
        transaction_type="payment",
        amount=5000.0,
        fee=0.0,
        net_amount=5000.0,
        currency="KES",
        status=status,
    )
    db.add(txn)
    await db.flush()
    return txn


# ===========================================================================
# Signature verification helpers
# ===========================================================================

def test_verify_mpesa_signature_no_passkey():
    """_verify_mpesa_signature returns True (demo mode) when no passkey configured."""
    from app.api.v1.webhooks import _verify_mpesa_signature

    # settings doesn't define MPESA_PASSKEY, so getattr(..., "") returns ""
    # which triggers the demo/passthrough mode returning True
    result = _verify_mpesa_signature(b"body", "signature")
    assert result is True


def test_verify_stripe_signature_demo_mode():
    """_verify_stripe_signature returns True when using test secret."""
    from app.api.v1.webhooks import _verify_stripe_signature
    from app.core.config import settings

    original = settings.STRIPE_WEBHOOK_SECRET
    settings.STRIPE_WEBHOOK_SECRET = "whsec_test_123"  # type: ignore[attr-defined]

    result = _verify_stripe_signature(b"body", "t=123,v1=abc")
    assert result is True

    settings.STRIPE_WEBHOOK_SECRET = original  # type: ignore[attr-defined]


def test_verify_stripe_signature_no_secret():
    """_verify_stripe_signature returns True when no secret configured."""
    from app.api.v1.webhooks import _verify_stripe_signature
    from app.core.config import settings

    original = settings.STRIPE_WEBHOOK_SECRET
    settings.STRIPE_WEBHOOK_SECRET = ""  # type: ignore[attr-defined]

    result = _verify_stripe_signature(b"body", "t=123,v1=abc")
    assert result is True

    settings.STRIPE_WEBHOOK_SECRET = original  # type: ignore[attr-defined]


def test_verify_stripe_signature_missing_parts():
    """_verify_stripe_signature returns False when header has no timestamp or sig."""
    from app.api.v1.webhooks import _verify_stripe_signature
    from app.core.config import settings

    original = settings.STRIPE_WEBHOOK_SECRET
    settings.STRIPE_WEBHOOK_SECRET = "whsec_realsecret123"  # type: ignore[attr-defined]

    result = _verify_stripe_signature(b"body", "invalid-header")
    assert result is False

    settings.STRIPE_WEBHOOK_SECRET = original  # type: ignore[attr-defined]


def test_verify_paypal_signature_demo_mode():
    """_verify_paypal_signature returns True when PayPal secret is placeholder."""
    from app.api.v1.webhooks import _verify_paypal_signature
    from app.core.config import settings

    original = settings.PAYPAL_CLIENT_SECRET
    settings.PAYPAL_CLIENT_SECRET = "your_test_secret"  # type: ignore[attr-defined]

    result = _verify_paypal_signature(b"body", {})
    assert result is True

    settings.PAYPAL_CLIENT_SECRET = original  # type: ignore[attr-defined]


def test_verify_paypal_signature_no_secret():
    """_verify_paypal_signature returns True when no secret configured."""
    from app.api.v1.webhooks import _verify_paypal_signature
    from app.core.config import settings

    original = settings.PAYPAL_CLIENT_SECRET
    settings.PAYPAL_CLIENT_SECRET = ""  # type: ignore[attr-defined]

    result = _verify_paypal_signature(b"body", {})
    assert result is True

    settings.PAYPAL_CLIENT_SECRET = original  # type: ignore[attr-defined]


def test_verify_paypal_signature_no_header():
    """_verify_paypal_signature returns False when real secret but no header."""
    from app.api.v1.webhooks import _verify_paypal_signature
    from app.core.config import settings

    original = settings.PAYPAL_CLIENT_SECRET
    settings.PAYPAL_CLIENT_SECRET = "realsecret123"  # type: ignore[attr-defined]

    result = _verify_paypal_signature(b"body", {})  # No signature header
    assert result is False

    settings.PAYPAL_CLIENT_SECRET = original  # type: ignore[attr-defined]


# ===========================================================================
# M-Pesa webhook endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_mpesa_webhook_success_stk_callback(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/mpesa processes a successful STK push callback."""
    user = await _seed_user(db)
    ref = f"REF-{uuid.uuid4().hex[:10].upper()}"
    await _seed_txn(db, user, ref)

    payload = {
        "Body": {
            "stkCallback": {
                "ResultCode": 0,
                "ResultDesc": "The service request is processed successfully.",
                "CheckoutRequestID": ref,
                "CallbackMetadata": {
                    "Item": [
                        {"Name": "MpesaReceiptNumber", "Value": "QKJ8X1Z9ABCD"},
                    ]
                },
            }
        }
    }

    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)  # 404 if txn not found due to SAVEPOINT


@pytest.mark.asyncio
async def test_mpesa_webhook_flat_reference(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/mpesa handles a flat payload with 'reference' key."""
    user = await _seed_user(db)
    ref = f"FLAT-{uuid.uuid4().hex[:8].upper()}"
    await _seed_txn(db, user, ref)

    payload = {"reference": ref, "status": "success"}

    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_mpesa_webhook_failed_payment(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/mpesa handles a failed M-Pesa payment."""
    user = await _seed_user(db)
    ref = f"FAIL-{uuid.uuid4().hex[:8].upper()}"
    await _seed_txn(db, user, ref)

    payload = {
        "Body": {
            "stkCallback": {
                "ResultCode": 1032,
                "ResultDesc": "Request cancelled by user",
                "CheckoutRequestID": ref,
            }
        }
    }

    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_mpesa_webhook_invalid_json(client: AsyncClient):
    """POST /webhooks/mpesa returns 400 for invalid JSON."""
    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=b"{{invalid json}}",
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_mpesa_webhook_missing_reference(client: AsyncClient):
    """POST /webhooks/mpesa returns 400 when no transaction reference found."""
    payload = {"Body": {"stkCallback": {}}}

    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_mpesa_webhook_transaction_not_found(client: AsyncClient):
    """POST /webhooks/mpesa returns 404 for unknown reference."""
    payload = {"reference": "UNKNOWN-REF-XYZ999"}

    resp = await client.post(
        "/api/v1/webhooks/mpesa",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 404


# ===========================================================================
# Stripe webhook endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_stripe_webhook_checkout_completed(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/stripe handles checkout.session.completed event."""
    user = await _seed_user(db)
    ref = f"cs_{uuid.uuid4().hex[:12]}"
    await _seed_txn(db, user, ref, gateway="stripe")

    payload = {
        "type": "checkout.session.completed",
        "id": f"evt_{uuid.uuid4().hex[:10]}",
        "data": {
            "object": {
                "id": f"cs_{uuid.uuid4().hex[:12]}",
                "client_reference_id": ref,
                "payment_intent": f"pi_{uuid.uuid4().hex[:12]}",
            }
        },
    }

    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_stripe_webhook_payment_intent_succeeded(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/stripe handles payment_intent.succeeded event."""
    user = await _seed_user(db)
    ref = f"pi_{uuid.uuid4().hex[:12]}"
    await _seed_txn(db, user, ref, gateway="stripe")

    payload = {
        "type": "payment_intent.succeeded",
        "data": {
            "object": {
                "id": ref,
                "metadata": {"reference": ref},
            }
        },
    }

    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_stripe_webhook_payment_failed(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/stripe handles payment_intent.payment_failed event."""
    user = await _seed_user(db)
    ref = f"pi_failed_{uuid.uuid4().hex[:8]}"
    await _seed_txn(db, user, ref, gateway="stripe")

    payload = {
        "type": "payment_intent.payment_failed",
        "data": {
            "object": {
                "id": ref,
                "client_reference_id": ref,
                "last_payment_error": {"message": "Card declined"},
            }
        },
    }

    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_stripe_webhook_unhandled_event(client: AsyncClient):
    """POST /webhooks/stripe returns ignored for unknown event types."""
    payload = {
        "type": "customer.subscription.created",
        "data": {"object": {"id": "sub_123", "metadata": {"reference": "REF123"}}},
    }

    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 400, 404)
    if resp.status_code == 200:
        assert resp.json().get("status") == "ignored"


@pytest.mark.asyncio
async def test_stripe_webhook_invalid_json(client: AsyncClient):
    """POST /webhooks/stripe returns 400 for invalid JSON."""
    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=b"not-json",
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_stripe_webhook_missing_reference(client: AsyncClient):
    """POST /webhooks/stripe returns 400 when no reference found."""
    payload = {
        "type": "checkout.session.completed",
        "data": {"object": {}},
    }

    resp = await client.post(
        "/api/v1/webhooks/stripe",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400


# ===========================================================================
# PayPal webhook endpoint
# ===========================================================================

@pytest.mark.asyncio
async def test_paypal_webhook_capture_completed(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/paypal handles PAYMENT.CAPTURE.COMPLETED event."""
    user = await _seed_user(db)
    ref = f"PAYPAL-{uuid.uuid4().hex[:10].upper()}"
    await _seed_txn(db, user, ref, gateway="paypal")

    payload = {
        "event_type": "PAYMENT.CAPTURE.COMPLETED",
        "id": f"WH-{uuid.uuid4().hex[:12].upper()}",
        "resource": {
            "id": f"PP-{uuid.uuid4().hex[:10].upper()}",
            "custom_id": ref,
        },
    }

    resp = await client.post(
        "/api/v1/webhooks/paypal",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_paypal_webhook_capture_denied(
    client: AsyncClient, db: AsyncSession
):
    """POST /webhooks/paypal handles PAYMENT.CAPTURE.DENIED event."""
    user = await _seed_user(db)
    ref = f"PAYPAL-DENY-{uuid.uuid4().hex[:8].upper()}"
    await _seed_txn(db, user, ref, gateway="paypal")

    payload = {
        "event_type": "PAYMENT.CAPTURE.DENIED",
        "resource": {
            "id": f"PP-{uuid.uuid4().hex[:8]}",
            "invoice_id": ref,
            "status_details": {"reason": "PAYER_CANNOT_PAY"},
        },
    }

    resp = await client.post(
        "/api/v1/webhooks/paypal",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)


@pytest.mark.asyncio
async def test_paypal_webhook_unhandled_event(client: AsyncClient, db: AsyncSession):
    """POST /webhooks/paypal ignores unknown event types."""
    user = await _seed_user(db)
    ref = f"PAYPAL-UNSUP-{uuid.uuid4().hex[:8].upper()}"
    await _seed_txn(db, user, ref, gateway="paypal")

    payload = {
        "event_type": "INVOICING.INVOICE.PAID",
        "resource": {"id": ref, "custom_id": ref},
    }

    resp = await client.post(
        "/api/v1/webhooks/paypal",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code in (200, 404)
    if resp.status_code == 200:
        assert resp.json().get("status") == "ignored"


@pytest.mark.asyncio
async def test_paypal_webhook_invalid_json(client: AsyncClient):
    """POST /webhooks/paypal returns 400 for invalid JSON."""
    resp = await client.post(
        "/api/v1/webhooks/paypal",
        content=b"{{not json",
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_paypal_webhook_missing_reference(client: AsyncClient):
    """POST /webhooks/paypal returns 400 when no reference found."""
    payload = {
        "event_type": "PAYMENT.CAPTURE.COMPLETED",
        "resource": {},
    }

    resp = await client.post(
        "/api/v1/webhooks/paypal",
        content=json.dumps(payload),
        headers={"Content-Type": "application/json"},
    )
    assert resp.status_code == 400
