"""Extended coverage tests for low-coverage API modules.

Covers:
- app/api/v1/utils.py  (to_dict / to_list utility functions)
- app/api/v1/webhooks.py (M-Pesa, Stripe, PayPal webhook endpoints)
- app/api/v1/support.py (tickets, FAQs, live-chat sessions)
- app/api/v1/users.py  (profile, preferences, admin user management)
"""
from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.payment import PaymentTransaction
from app.models.support import (
    FAQ,
    ChatMessage,
    LiveChatSession,
    Ticket,
    TicketMessage,
    TicketCategory,
    TicketPriority,
    TicketStatus,
)
from app.models.user import ActivityLog, User, UserProfile, UserRole
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _make_ref() -> str:
    return f"REF-{uuid.uuid4().hex[:10].upper()}"


async def _create_txn(db: AsyncSession, user: User, reference: str | None = None) -> PaymentTransaction:
    ref = reference or _make_ref()
    txn = PaymentTransaction(
        user_id=user.id,
        reference=ref,
        gateway="mpesa",
        transaction_type="deposit",
        amount=1000.0,
        fee=0.0,
        net_amount=1000.0,
        currency="KES",
        status="pending",
    )
    db.add(txn)
    await db.flush()
    return txn


async def _create_ticket(
    db: AsyncSession,
    user: User,
    subject: str = "Test Issue",
    category: str = "general",
    priority: str = "medium",
) -> Ticket:
    ticket_num = f"TK{uuid.uuid4().hex[:8].upper()}"
    ticket = Ticket(
        user_id=user.id,
        subject=subject,
        description="Detailed description of the issue.",
        priority=priority,
        category=category,
        ticket_number=ticket_num,
        status=TicketStatus.OPEN,
    )
    db.add(ticket)
    await db.flush()
    return ticket


async def _create_faq(db: AsyncSession, published: bool = True) -> FAQ:
    faq = FAQ(
        question="How do I reset my password?",
        answer="Click 'Forgot password' on the login page.",
        category="account",
        is_published=published,
        view_count=0,
        helpful_count=0,
    )
    db.add(faq)
    await db.flush()
    return faq


async def _create_chat_session(
    db: AsyncSession, user: User, status: str = "waiting"
) -> LiveChatSession:
    session = LiveChatSession(user_id=user.id, status=status)
    db.add(session)
    await db.flush()
    return session


# ===========================================================================
# 1. UTILS MODULE – unit tests (no HTTP) for to_dict / to_list
# ===========================================================================

class TestUtilsToDict:
    """Unit tests for app.api.v1.utils.to_dict and to_list."""

    def test_to_dict_returns_none_for_none(self):
        from app.api.v1.utils import to_dict
        assert to_dict(None) is None

    @pytest.mark.asyncio
    async def test_to_dict_converts_orm_object(self, db: AsyncSession, test_user: User):
        from app.api.v1.utils import to_dict
        result = to_dict(test_user)
        assert isinstance(result, dict)
        assert result["email"] == test_user.email
        assert isinstance(result["id"], str)  # UUID converted to str

    @pytest.mark.asyncio
    async def test_to_dict_datetime_fields_are_strings(self, db: AsyncSession, test_user: User):
        from app.api.v1.utils import to_dict
        result = to_dict(test_user)
        # created_at should be a string (ISO format)
        assert isinstance(result["created_at"], str)

    @pytest.mark.asyncio
    async def test_to_dict_enum_fields_are_values(self, db: AsyncSession, test_user: User):
        from app.api.v1.utils import to_dict
        result = to_dict(test_user)
        # UserRole enum should be serialised as its string value
        assert result["role"] == "user"

    @pytest.mark.asyncio
    async def test_to_list_returns_list_of_dicts(self, db: AsyncSession, test_user: User):
        from app.api.v1.utils import to_list
        result = to_list([test_user])
        assert isinstance(result, list)
        assert len(result) == 1
        assert isinstance(result[0], dict)
        assert result[0]["email"] == test_user.email

    def test_to_list_empty(self):
        from app.api.v1.utils import to_list
        assert to_list([]) == []

    @pytest.mark.asyncio
    async def test_to_list_multiple_items(self, db: AsyncSession, test_user: User, admin_user: User):
        from app.api.v1.utils import to_list
        result = to_list([test_user, admin_user])
        assert len(result) == 2

    @pytest.mark.asyncio
    async def test_to_dict_date_field_isoformat(self, db: AsyncSession, test_user: User):
        """UserProfile has date/datetime fields – ensure serialisation."""
        from app.api.v1.utils import to_dict
        from sqlalchemy import select
        from app.models.user import UserProfile
        result_set = await db.execute(
            select(UserProfile).where(UserProfile.user_id == test_user.id)
        )
        profile = result_set.scalars().first()
        if profile:
            result = to_dict(profile)
            assert isinstance(result, dict)
            assert "user_id" in result


# ===========================================================================
# 2. WEBHOOK ENDPOINTS
# ===========================================================================

class TestMpesaWebhook:
    """Tests for POST /api/v1/webhooks/mpesa"""

    BASE = "/api/v1/webhooks/mpesa"

    @pytest.mark.asyncio
    async def test_mpesa_simple_success(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {"reference": txn.reference}
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["ResultCode"] == 0
        assert data["ResultDesc"] == "Accepted"
        assert data["data"]["reference"] == txn.reference

    @pytest.mark.asyncio
    async def test_mpesa_stk_success_with_metadata(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "Body": {
                "stkCallback": {
                    "ResultCode": 0,
                    "ResultDesc": "The service request is processed successfully.",
                    "CheckoutRequestID": txn.reference,
                    "CallbackMetadata": {
                        "Item": [
                            {"Name": "MpesaReceiptNumber", "Value": "MPX123456789"},
                            {"Name": "Amount", "Value": 1000},
                        ]
                    },
                }
            }
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["ResultCode"] == 0
        assert data["data"]["gateway_reference"] == "MPX123456789"

    @pytest.mark.asyncio
    async def test_mpesa_failure_result_code(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "Body": {
                "stkCallback": {
                    "ResultCode": 1032,
                    "ResultDesc": "Request cancelled by user",
                    "CheckoutRequestID": txn.reference,
                }
            }
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["ResultCode"] == 1032
        assert "data" in data

    @pytest.mark.asyncio
    async def test_mpesa_missing_reference_returns_400(self, client: AsyncClient):
        payload = {"Body": {"stkCallback": {}}}
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 400
        assert "reference" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_mpesa_invalid_json_returns_400(self, client: AsyncClient):
        resp = await client.post(
            self.BASE,
            content=b"not-json",
            headers={"Content-Type": "application/json"},
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_mpesa_transaction_not_found_returns_404(self, client: AsyncClient):
        payload = {"reference": "NONEXISTENT_REF_12345"}
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_mpesa_using_transaction_id_field(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {"TransactionID": txn.reference}
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_mpesa_gateway_reference_lookup(self, client: AsyncClient, db: AsyncSession, test_user: User):
        """Transaction can also be found via gateway_reference."""
        txn = await _create_txn(db, test_user)
        txn.gateway_reference = "GW-MPESA-001"
        await db.flush()
        payload = {"reference": "GW-MPESA-001"}
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200


class TestStripeWebhook:
    """Tests for POST /api/v1/webhooks/stripe"""

    BASE = "/api/v1/webhooks/stripe"

    def _stripe_payload(self, event_type: str, reference: str, gateway_ref: str = "pi_test_001") -> dict:
        return {
            "id": "evt_test_001",
            "type": event_type,
            "data": {
                "object": {
                    "id": gateway_ref,
                    "client_reference_id": reference,
                    "payment_intent": gateway_ref,
                }
            },
        }

    @pytest.mark.asyncio
    async def test_stripe_checkout_session_completed(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = self._stripe_payload("checkout.session.completed", txn.reference)
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["event_type"] == "checkout.session.completed"

    @pytest.mark.asyncio
    async def test_stripe_payment_intent_succeeded(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = self._stripe_payload("payment_intent.succeeded", txn.reference)
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        assert resp.json()["status"] == "ok"

    @pytest.mark.asyncio
    async def test_stripe_payment_intent_failed(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "evt_test_002",
            "type": "payment_intent.payment_failed",
            "data": {
                "object": {
                    "id": "pi_fail_001",
                    "client_reference_id": txn.reference,
                    "last_payment_error": {"message": "Insufficient funds"},
                }
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["event_type"] == "payment_intent.payment_failed"

    @pytest.mark.asyncio
    async def test_stripe_unhandled_event_type_returns_ignored(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "evt_test_003",
            "type": "customer.created",
            "data": {
                "object": {
                    "id": txn.reference,
                    "client_reference_id": txn.reference,
                }
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        assert resp.json()["status"] == "ignored"

    @pytest.mark.asyncio
    async def test_stripe_missing_reference_returns_400(self, client: AsyncClient):
        payload = {
            "id": "evt_test_004",
            "type": "checkout.session.completed",
            "data": {"object": {}},
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_stripe_invalid_json_returns_400(self, client: AsyncClient):
        resp = await client.post(
            self.BASE,
            content=b"{{bad json",
            headers={"Content-Type": "application/json"},
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_stripe_transaction_not_found_returns_404(self, client: AsyncClient):
        payload = {
            "id": "evt_test_005",
            "type": "checkout.session.completed",
            "data": {"object": {"client_reference_id": "REF-DOES-NOT-EXIST"}},
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_stripe_resolves_reference_from_metadata(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "evt_test_006",
            "type": "payment_intent.succeeded",
            "data": {
                "object": {
                    "id": "pi_from_meta",
                    "metadata": {"reference": txn.reference},
                }
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200


class TestPaypalWebhook:
    """Tests for POST /api/v1/webhooks/paypal"""

    BASE = "/api/v1/webhooks/paypal"

    @pytest.mark.asyncio
    async def test_paypal_capture_completed(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "WH-001",
            "event_type": "PAYMENT.CAPTURE.COMPLETED",
            "resource": {
                "id": "PAYID-001",
                "custom_id": txn.reference,
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["event_type"] == "PAYMENT.CAPTURE.COMPLETED"

    @pytest.mark.asyncio
    async def test_paypal_capture_denied(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "WH-002",
            "event_type": "PAYMENT.CAPTURE.DENIED",
            "resource": {
                "id": "PAYID-002",
                "custom_id": txn.reference,
                "status_details": {"reason": "PAYER_CANNOT_PAY"},
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["event_type"] == "PAYMENT.CAPTURE.DENIED"

    @pytest.mark.asyncio
    async def test_paypal_unhandled_event_type(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "WH-003",
            "event_type": "BILLING.SUBSCRIPTION.CREATED",
            "resource": {"id": txn.reference, "custom_id": txn.reference},
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200
        assert resp.json()["status"] == "ignored"

    @pytest.mark.asyncio
    async def test_paypal_missing_reference_returns_400(self, client: AsyncClient):
        payload = {
            "id": "WH-004",
            "event_type": "PAYMENT.CAPTURE.COMPLETED",
            "resource": {},
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_paypal_transaction_not_found_returns_404(self, client: AsyncClient):
        payload = {
            "id": "WH-005",
            "event_type": "PAYMENT.CAPTURE.COMPLETED",
            "resource": {"custom_id": "NONEXISTENT-REF-99"},
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_paypal_invalid_json_returns_400(self, client: AsyncClient):
        resp = await client.post(
            self.BASE,
            content=b"not valid json!!!",
            headers={"Content-Type": "application/json"},
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_paypal_resolves_reference_via_invoice_id(self, client: AsyncClient, db: AsyncSession, test_user: User):
        txn = await _create_txn(db, test_user)
        payload = {
            "id": "WH-006",
            "event_type": "PAYMENT.CAPTURE.COMPLETED",
            "resource": {
                "id": "PAYID-006",
                "invoice_id": txn.reference,
            },
        }
        resp = await client.post(self.BASE, json=payload)
        assert resp.status_code == 200


# ===========================================================================
# 3. SUPPORT ENDPOINTS
# ===========================================================================

class TestCreateTicket:
    """Tests for POST /api/v1/support/tickets"""

    BASE = "/api/v1/support/tickets"

    @pytest.mark.asyncio
    async def test_create_ticket_defaults(self, client: AsyncClient, test_user: User):
        headers = auth_headers(test_user)
        resp = await client.post(
            self.BASE,
            json={"subject": "My issue", "description": "Something broke."},
            headers=headers,
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["subject"] == "My issue"
        assert data["status"] == "open"
        assert data["priority"] == "medium"
        assert data["category"] == "general"
        assert data["ticket_number"].startswith("TK")

    @pytest.mark.asyncio
    async def test_create_ticket_with_all_categories(self, client: AsyncClient, test_user: User):
        headers = auth_headers(test_user)
        for category in ("booking", "payment", "savings", "account", "technical", "guide", "general"):
            resp = await client.post(
                self.BASE,
                json={"subject": f"{category} issue", "description": "Details.", "category": category},
                headers=headers,
            )
            assert resp.status_code == 201, f"Failed for category={category}: {resp.text}"

    @pytest.mark.asyncio
    async def test_create_ticket_with_all_priorities(self, client: AsyncClient, test_user: User):
        headers = auth_headers(test_user)
        for priority in ("low", "medium", "high", "urgent"):
            resp = await client.post(
                self.BASE,
                json={"subject": f"{priority} priority ticket", "description": "Details.", "priority": priority},
                headers=headers,
            )
            assert resp.status_code == 201, f"Failed for priority={priority}: {resp.text}"

    @pytest.mark.asyncio
    async def test_create_ticket_requires_auth(self, client: AsyncClient):
        resp = await client.post(
            self.BASE,
            json={"subject": "No auth", "description": "Should fail."},
        )
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_create_ticket_missing_subject_returns_422(self, client: AsyncClient, test_user: User):
        headers = auth_headers(test_user)
        resp = await client.post(
            self.BASE,
            json={"description": "No subject"},
            headers=headers,
        )
        assert resp.status_code == 422


class TestListTickets:
    """Tests for GET /api/v1/support/tickets"""

    BASE = "/api/v1/support/tickets"

    @pytest.mark.asyncio
    async def test_list_tickets_returns_own_tickets(self, client: AsyncClient, db: AsyncSession, test_user: User):
        await _create_ticket(db, test_user, subject="My ticket 1")
        await _create_ticket(db, test_user, subject="My ticket 2")
        resp = await client.get(self.BASE, headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["total"] >= 2
        assert isinstance(data["items"], list)

    @pytest.mark.asyncio
    async def test_list_tickets_filter_by_status(self, client: AsyncClient, db: AsyncSession, test_user: User):
        await _create_ticket(db, test_user)
        resp = await client.get(f"{self.BASE}?status=open", headers=auth_headers(test_user))
        assert resp.status_code == 200
        for item in resp.json()["items"]:
            assert item["status"] == "open"

    @pytest.mark.asyncio
    async def test_list_tickets_filter_by_priority(self, client: AsyncClient, db: AsyncSession, test_user: User):
        await _create_ticket(db, test_user, priority="high")
        resp = await client.get(f"{self.BASE}?priority=high", headers=auth_headers(test_user))
        assert resp.status_code == 200
        for item in resp.json()["items"]:
            assert item["priority"] == "high"

    @pytest.mark.asyncio
    async def test_list_tickets_filter_by_category(self, client: AsyncClient, db: AsyncSession, test_user: User):
        await _create_ticket(db, test_user, category="payment")
        resp = await client.get(f"{self.BASE}?category=payment", headers=auth_headers(test_user))
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_list_tickets_requires_auth(self, client: AsyncClient):
        resp = await client.get(self.BASE)
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_list_tickets_staff_sees_all(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        await _create_ticket(db, test_user)
        resp = await client.get(self.BASE, headers=auth_headers(admin_user))
        assert resp.status_code == 200
        # Admin should see the ticket created by test_user
        assert resp.json()["total"] >= 1


class TestGetTicket:
    """Tests for GET /api/v1/support/tickets/{ticket_id}"""

    @pytest.mark.asyncio
    async def test_get_ticket_owner_can_access(self, client: AsyncClient, db: AsyncSession, test_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.get(f"/api/v1/support/tickets/{ticket.id}", headers=auth_headers(test_user))
        assert resp.status_code == 200
        assert resp.json()["id"] == str(ticket.id)

    @pytest.mark.asyncio
    async def test_get_ticket_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            f"/api/v1/support/tickets/{uuid.uuid4()}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_ticket_other_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        ticket = await _create_ticket(db, test_user)
        resp = await client.get(
            f"/api/v1/support/tickets/{ticket.id}",
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_get_ticket_staff_can_access_any(
        self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
    ):
        ticket = await _create_ticket(db, test_user)
        resp = await client.get(
            f"/api/v1/support/tickets/{ticket.id}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200


class TestUpdateTicket:
    """Tests for PUT /api/v1/support/tickets/{ticket_id}"""

    @pytest.mark.asyncio
    async def test_update_ticket_staff_only(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.put(
            f"/api/v1/support/tickets/{ticket.id}",
            json={"status": "in_progress"},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert resp.json()["status"] == "in_progress"

    @pytest.mark.asyncio
    async def test_update_ticket_regular_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User
    ):
        ticket = await _create_ticket(db, test_user)
        resp = await client.put(
            f"/api/v1/support/tickets/{ticket.id}",
            json={"status": "resolved"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_update_ticket_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/support/tickets/{uuid.uuid4()}",
            json={"status": "resolved"},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_update_ticket_priority(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.put(
            f"/api/v1/support/tickets/{ticket.id}",
            json={"priority": "urgent"},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert resp.json()["priority"] == "urgent"


class TestTicketMessages:
    """Tests for ticket message endpoints."""

    @pytest.mark.asyncio
    async def test_add_message_to_ticket(self, client: AsyncClient, db: AsyncSession, test_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.post(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            json={"content": "Hello, I need help!"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["content"] == "Hello, I need help!"
        assert data["is_internal_note"] is False

    @pytest.mark.asyncio
    async def test_add_message_with_attachment(self, client: AsyncClient, db: AsyncSession, test_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.post(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            json={"content": "See attached screenshot.", "attachment_url": "https://example.com/screenshot.png"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 201
        assert resp.json()["attachment_url"] == "https://example.com/screenshot.png"

    @pytest.mark.asyncio
    async def test_add_internal_note(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        ticket = await _create_ticket(db, test_user)
        resp = await client.post(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            json={"content": "Internal note for agents only.", "is_internal_note": True},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 201
        assert resp.json()["is_internal_note"] is True

    @pytest.mark.asyncio
    async def test_add_message_ticket_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.post(
            f"/api/v1/support/tickets/{uuid.uuid4()}/messages",
            json={"content": "Message to ghost ticket"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_add_message_other_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        ticket = await _create_ticket(db, test_user)
        resp = await client.post(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            json={"content": "Intrusive message"},
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_get_ticket_messages(self, client: AsyncClient, db: AsyncSession, test_user: User):
        ticket = await _create_ticket(db, test_user)
        msg = TicketMessage(
            ticket_id=ticket.id,
            sender_id=test_user.id,
            content="First message",
        )
        db.add(msg)
        await db.flush()

        resp = await client.get(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        items = resp.json()
        assert isinstance(items, list)
        assert any(m["content"] == "First message" for m in items)

    @pytest.mark.asyncio
    async def test_get_messages_ticket_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            f"/api/v1/support/tickets/{uuid.uuid4()}/messages",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_messages_other_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        ticket = await _create_ticket(db, test_user)
        resp = await client.get(
            f"/api/v1/support/tickets/{ticket.id}/messages",
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 403


class TestFAQEndpoints:
    """Tests for FAQ endpoints."""

    @pytest.mark.asyncio
    async def test_list_faqs_public(self, client: AsyncClient, db: AsyncSession):
        await _create_faq(db, published=True)
        resp = await client.get("/api/v1/support/faqs")
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data
        assert "total" in data

    @pytest.mark.asyncio
    async def test_list_faqs_filter_by_category(self, client: AsyncClient, db: AsyncSession):
        faq = await _create_faq(db, published=True)
        resp = await client.get("/api/v1/support/faqs?category=account")
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_list_faqs_search(self, client: AsyncClient, db: AsyncSession):
        await _create_faq(db, published=True)
        resp = await client.get("/api/v1/support/faqs?search=password")
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_get_faq_increments_view_count(self, client: AsyncClient, db: AsyncSession):
        faq = await _create_faq(db, published=True)
        resp = await client.get(f"/api/v1/support/faqs/{faq.id}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["view_count"] == 1

    @pytest.mark.asyncio
    async def test_get_faq_not_found(self, client: AsyncClient):
        resp = await client.get(f"/api/v1/support/faqs/{uuid.uuid4()}")
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_create_faq_admin_only(self, client: AsyncClient, admin_user: User):
        resp = await client.post(
            "/api/v1/support/faqs?question=How+do+I+cancel+booking%3F&answer=Go+to+bookings+and+cancel.&category=booking",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["question"] == "How do I cancel booking?"
        assert data["is_published"] is False

    @pytest.mark.asyncio
    async def test_create_faq_regular_user_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.post(
            "/api/v1/support/faqs?question=Can+I%3F&answer=Yes.",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_create_faq_requires_auth(self, client: AsyncClient):
        resp = await client.post("/api/v1/support/faqs?question=Q&answer=A")
        assert resp.status_code == 401


class TestLiveChatSessions:
    """Tests for live chat session endpoints."""

    @pytest.mark.asyncio
    async def test_create_chat_session(self, client: AsyncClient, test_user: User):
        resp = await client.post(
            "/api/v1/support/chat/sessions",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["status"] == "waiting"
        assert data["user_id"] == str(test_user.id)

    @pytest.mark.asyncio
    async def test_create_chat_session_returns_existing_active(
        self, client: AsyncClient, db: AsyncSession, test_user: User
    ):
        existing = await _create_chat_session(db, test_user, status="active")
        resp = await client.post(
            "/api/v1/support/chat/sessions",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 201
        assert resp.json()["id"] == str(existing.id)

    @pytest.mark.asyncio
    async def test_create_chat_session_requires_auth(self, client: AsyncClient):
        resp = await client.post("/api/v1/support/chat/sessions")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_get_chat_session_owner(self, client: AsyncClient, db: AsyncSession, test_user: User):
        session = await _create_chat_session(db, test_user)
        resp = await client.get(
            f"/api/v1/support/chat/sessions/{session.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["id"] == str(session.id)

    @pytest.mark.asyncio
    async def test_get_chat_session_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            f"/api/v1/support/chat/sessions/{uuid.uuid4()}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_chat_session_other_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        session = await _create_chat_session(db, test_user)
        resp = await client.get(
            f"/api/v1/support/chat/sessions/{session.id}",
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_send_chat_message(self, client: AsyncClient, db: AsyncSession, test_user: User):
        session = await _create_chat_session(db, test_user)
        resp = await client.post(
            f"/api/v1/support/chat/sessions/{session.id}/messages",
            json={"content": "Hello, I need help!"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["content"] == "Hello, I need help!"
        assert "sender_name" in data

    @pytest.mark.asyncio
    async def test_send_chat_message_session_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.post(
            f"/api/v1/support/chat/sessions/{uuid.uuid4()}/messages",
            json={"content": "Ghost session"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_chat_messages(self, client: AsyncClient, db: AsyncSession, test_user: User):
        session = await _create_chat_session(db, test_user)
        msg = ChatMessage(
            session_id=session.id,
            sender_id=test_user.id,
            content="First chat message",
            message_type="text",
        )
        db.add(msg)
        await db.flush()

        resp = await client.get(
            f"/api/v1/support/chat/sessions/{session.id}/messages",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        items = resp.json()
        assert isinstance(items, list)
        assert any(m["content"] == "First chat message" for m in items)

    @pytest.mark.asyncio
    async def test_list_chat_sessions_staff_only(self, client: AsyncClient, admin_user: User):
        resp = await client.get(
            "/api/v1/support/chat/sessions",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data

    @pytest.mark.asyncio
    async def test_list_chat_sessions_regular_user_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            "/api/v1/support/chat/sessions",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_list_my_chat_sessions(self, client: AsyncClient, db: AsyncSession, test_user: User):
        await _create_chat_session(db, test_user)
        resp = await client.get(
            "/api/v1/support/chat/my-sessions",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data

    @pytest.mark.asyncio
    async def test_accept_chat_session_staff(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        session = await _create_chat_session(db, test_user, status="waiting")
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/accept",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "active"
        assert data["agent_id"] == str(admin_user.id)

    @pytest.mark.asyncio
    async def test_accept_chat_session_regular_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User
    ):
        session = await _create_chat_session(db, test_user)
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/accept",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_accept_chat_session_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{uuid.uuid4()}/accept",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_release_chat_session_staff(
        self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
    ):
        session = await _create_chat_session(db, test_user, status="active")
        session.agent_id = admin_user.id
        await db.flush()

        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/release",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert resp.json()["status"] == "waiting"

    @pytest.mark.asyncio
    async def test_release_chat_session_regular_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User
    ):
        session = await _create_chat_session(db, test_user, status="active")
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/release",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_release_chat_session_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{uuid.uuid4()}/release",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_close_chat_session_owner(self, client: AsyncClient, db: AsyncSession, test_user: User):
        session = await _create_chat_session(db, test_user)
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/close",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert "closed" in resp.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_close_chat_session_with_satisfaction_rating(
        self, client: AsyncClient, db: AsyncSession, test_user: User
    ):
        session = await _create_chat_session(db, test_user)
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/close?satisfaction_rating=5",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_close_chat_session_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{uuid.uuid4()}/close",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_close_chat_session_other_user_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        session = await _create_chat_session(db, test_user)
        resp = await client.put(
            f"/api/v1/support/chat/sessions/{session.id}/close",
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_list_chat_sessions_with_status_filter(self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
        await _create_chat_session(db, test_user, status="waiting")
        resp = await client.get(
            "/api/v1/support/chat/sessions?status=waiting",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        for item in resp.json()["items"]:
            assert item["status"] == "waiting"


# ===========================================================================
# 4. USER ENDPOINTS
# ===========================================================================

class TestGetMyProfile:
    """Tests for GET /api/v1/users/me"""

    @pytest.mark.asyncio
    async def test_get_my_profile(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/users/me", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["email"] == test_user.email
        assert "hashed_password" not in data

    @pytest.mark.asyncio
    async def test_get_my_profile_requires_auth(self, client: AsyncClient):
        resp = await client.get("/api/v1/users/me")
        assert resp.status_code == 401


class TestUpdateMyProfile:
    """Tests for PUT /api/v1/users/me"""

    @pytest.mark.asyncio
    async def test_update_full_name(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"full_name": "Alice Wonderland"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["first_name"] == "Alice"
        assert data["last_name"] == "Wonderland"

    @pytest.mark.asyncio
    async def test_update_profile_phone(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"phone": "+254711111111"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_update_profile_country_city(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"country": "Uganda", "city": "Kampala"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        profile = resp.json().get("profile")
        if profile:
            assert profile["country"] == "Uganda"

    @pytest.mark.asyncio
    async def test_update_profile_travel_preferences(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"travel_preferences": "beach, safari, mountains"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_update_profile_requires_auth(self, client: AsyncClient):
        resp = await client.put("/api/v1/users/me", json={"full_name": "Ghost"})
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_update_single_name_no_last_name(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"full_name": "Mononym"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["first_name"] == "Mononym"

    @pytest.mark.asyncio
    async def test_update_emergency_contact(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/me",
            json={"emergency_contact_name": "Jane Smith", "emergency_contact_phone": "+254722000000"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200


class TestUploadAvatar:
    """Tests for POST /api/v1/users/me/avatar"""

    @pytest.mark.asyncio
    async def test_upload_avatar_jpeg(self, client: AsyncClient, test_user: User):
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0" + b"\x00" * 100)  # minimal JPEG header bytes
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("avatar.jpg", fake_image, "image/jpeg")},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert "avatar_url" in resp.json()

    @pytest.mark.asyncio
    async def test_upload_avatar_png(self, client: AsyncClient, test_user: User):
        fake_image = io.BytesIO(b"\x89PNG\r\n\x1a\n" + b"\x00" * 50)
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("avatar.png", fake_image, "image/png")},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_upload_avatar_invalid_type_rejected(self, client: AsyncClient, test_user: User):
        fake_pdf = io.BytesIO(b"%PDF-1.4 fake content")
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("document.pdf", fake_pdf, "application/pdf")},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400
        assert "not allowed" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_upload_avatar_requires_auth(self, client: AsyncClient):
        fake_image = io.BytesIO(b"\xff\xd8\xff\xe0" + b"\x00" * 10)
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("avatar.jpg", fake_image, "image/jpeg")},
        )
        assert resp.status_code == 401


class TestUserPreferences:
    """Tests for GET/PUT /api/v1/users/preferences"""

    @pytest.mark.asyncio
    async def test_get_preferences_defaults(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/users/preferences", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert "language" in data
        assert "currency" in data
        assert "timezone" in data

    @pytest.mark.asyncio
    async def test_get_preferences_requires_auth(self, client: AsyncClient):
        resp = await client.get("/api/v1/users/preferences")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_update_preferences_currency(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"currency": "USD"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["currency"] == "USD"

    @pytest.mark.asyncio
    async def test_update_preferences_language(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"language": "sw"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["language"] == "sw"

    @pytest.mark.asyncio
    async def test_update_preferences_unsupported_language_rejected(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"language": "xx"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_update_preferences_notifications(self, client: AsyncClient, test_user: User):
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"notification_email": False, "notification_sms": True},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["notification_email"] is False
        assert data["notification_sms"] is True

    @pytest.mark.asyncio
    async def test_update_preferences_requires_auth(self, client: AsyncClient):
        resp = await client.put("/api/v1/users/preferences", json={"currency": "EUR"})
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_update_preferences_persists_between_requests(self, client: AsyncClient, test_user: User):
        headers = auth_headers(test_user)
        await client.put("/api/v1/users/preferences", json={"timezone": "Europe/London"}, headers=headers)
        resp = await client.get("/api/v1/users/preferences", headers=headers)
        assert resp.status_code == 200
        assert resp.json()["timezone"] == "Europe/London"


class TestAdminUserManagement:
    """Tests for admin user management endpoints."""

    @pytest.mark.asyncio
    async def test_list_users_admin_only(self, client: AsyncClient, admin_user: User):
        resp = await client.get("/api/v1/users", headers=auth_headers(admin_user))
        assert resp.status_code == 200
        data = resp.json()
        assert "total" in data
        assert "items" in data

    @pytest.mark.asyncio
    async def test_list_users_regular_user_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/users", headers=auth_headers(test_user))
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_list_users_requires_auth(self, client: AsyncClient):
        resp = await client.get("/api/v1/users")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_get_user_admin(self, client: AsyncClient, test_user: User, admin_user: User):
        resp = await client.get(f"/api/v1/users/{test_user.id}", headers=auth_headers(admin_user))
        assert resp.status_code == 200
        assert resp.json()["id"] == str(test_user.id)
        assert "hashed_password" not in resp.json()

    @pytest.mark.asyncio
    async def test_get_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.get(f"/api/v1/users/{uuid.uuid4()}", headers=auth_headers(admin_user))
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_user_regular_user_forbidden(self, client: AsyncClient, test_user: User, admin_user: User):
        resp = await client.get(f"/api/v1/users/{admin_user.id}", headers=auth_headers(test_user))
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_activate_user(self, client: AsyncClient, db: AsyncSession, admin_user: User):
        inactive_user = User(
            email=f"inactive-{uuid.uuid4().hex[:6]}@test.com",
            hashed_password="fakehash",
            first_name="Inactive",
            last_name="User",
            role=UserRole.USER,
            is_active=False,
            is_verified=True,
        )
        db.add(inactive_user)
        await db.flush()

        resp = await client.put(
            f"/api/v1/users/{inactive_user.id}/activate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert "activated" in resp.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_activate_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/users/{uuid.uuid4()}/activate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_deactivate_user(self, client: AsyncClient, db: AsyncSession, admin_user: User):
        target_user = User(
            email=f"to-deactivate-{uuid.uuid4().hex[:6]}@test.com",
            hashed_password="fakehash",
            first_name="Active",
            last_name="Target",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
        )
        db.add(target_user)
        await db.flush()

        resp = await client.put(
            f"/api/v1/users/{target_user.id}/deactivate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert "deactivated" in resp.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_deactivate_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/users/{uuid.uuid4()}/deactivate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_user_super_admin(self, client: AsyncClient, db: AsyncSession, admin_user: User):
        target_user = User(
            email=f"to-delete-{uuid.uuid4().hex[:6]}@test.com",
            hashed_password="fakehash",
            first_name="Delete",
            last_name="Me",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
        )
        db.add(target_user)
        await db.flush()

        resp = await client.delete(
            f"/api/v1/users/{target_user.id}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 204

    @pytest.mark.asyncio
    async def test_delete_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.delete(
            f"/api/v1/users/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_user_regular_user_forbidden(self, client: AsyncClient, test_user: User, admin_user: User):
        resp = await client.delete(
            f"/api/v1/users/{admin_user.id}",
            headers=auth_headers(test_user),
        )
        # test_user is USER role, super_admin required
        assert resp.status_code == 403


class TestUserActivityAndProfile:
    """Tests for activity log and public profile endpoints."""

    @pytest.mark.asyncio
    async def test_get_own_activity_log(self, client: AsyncClient, db: AsyncSession, test_user: User):
        log = ActivityLog(
            user_id=test_user.id,
            action="login",
            resource_type="auth",
            ip_address="127.0.0.1",
        )
        db.add(log)
        await db.flush()

        resp = await client.get(
            f"/api/v1/users/{test_user.id}/activity",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    @pytest.mark.asyncio
    async def test_get_other_user_activity_forbidden(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        resp = await client.get(
            f"/api/v1/users/{test_user2.id}/activity",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_get_activity_log_requires_auth(self, client: AsyncClient, test_user: User):
        resp = await client.get(f"/api/v1/users/{test_user.id}/activity")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_get_user_profile_own(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            f"/api/v1/users/{test_user.id}/profile",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "user_id" in data

    @pytest.mark.asyncio
    async def test_get_user_profile_other_returns_public_fields(
        self, client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
    ):
        resp = await client.get(
            f"/api/v1/users/{test_user.id}/profile",
            headers=auth_headers(test_user2),
        )
        assert resp.status_code == 200
        data = resp.json()
        # Public view should only have limited fields
        assert "user_id" in data
        assert "first_name" in data

    @pytest.mark.asyncio
    async def test_get_user_profile_user_not_found(self, client: AsyncClient, test_user: User):
        resp = await client.get(
            f"/api/v1/users/{uuid.uuid4()}/profile",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_admin_can_view_any_activity(
        self, client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
    ):
        resp = await client.get(
            f"/api/v1/users/{test_user.id}/activity",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
