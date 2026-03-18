"""Comprehensive tests for the remaining uncovered service modules.

Covers:
  1. document_service.py
  2. notification_service.py
  3. payment_service.py
  4. savings_service.py
  5. communication_service.py
  6. wallet_service.py
"""

import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch, PropertyMock

import pytest
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.notification import Notification
from app.models.savings import (
    SavingsGoal,
    Transaction,
    TransactionType,
    Wallet,
    WalletTransaction,
    WalletTransactionType,
)
from app.models.user import User
from app.models.payment import PaymentTransaction
from app.models.communication import CommunicationLog, NotificationPreference
from app.models.support import LiveChatSession, ChatMessage


# ===========================================================================
# ─── Helpers ────────────────────────────────────────────────────────────────
# ===========================================================================

SMALL_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"
    b"\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00"
    b"\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00"
    b"\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)

SMALL_PDF = b"%PDF-1.4 sample content"


async def _make_notification(
    db: AsyncSession,
    user_id: uuid.UUID,
    title: str = "Test",
    is_read: bool = False,
    notification_type: str = "info",
) -> Notification:
    n = Notification(
        user_id=user_id,
        title=title,
        message=f"Message for {title}",
        notification_type=notification_type,
        is_read=is_read,
    )
    db.add(n)
    await db.flush()
    return n


async def _make_payment_txn(
    db: AsyncSession,
    user_id: uuid.UUID,
    amount: float = 1000.0,
    gateway: str = "mpesa",
    status: str = "completed",
) -> PaymentTransaction:
    ref = f"TS-MPE-{uuid.uuid4().hex[:8].upper()}"
    txn = PaymentTransaction(
        user_id=user_id,
        reference=ref,
        gateway=gateway,
        gateway_reference="GW-REF-001",
        transaction_type="payment",
        amount=amount,
        fee=0.0,
        net_amount=amount,
        currency="KES",
        status=status,
        description="Test payment",
    )
    db.add(txn)
    await db.flush()
    return txn


# ===========================================================================
# ─── 1. DocumentService ─────────────────────────────────────────────────────
# ===========================================================================

class TestDocumentServiceGetFile:
    """Tests for get_file — lines 217-238."""

    @pytest.mark.asyncio
    async def test_get_file_returns_metadata(self, db: AsyncSession, test_user: User):
        """get_file retrieves correct metadata for an uploaded file."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        result = await svc.upload_file(
            SMALL_PNG, "get_test.png", folder="tests", uploaded_by=test_user.id
        )
        metadata = await svc.get_file(result.asset_id)

        assert metadata["id"] == str(result.asset_id)
        assert metadata["original_filename"] == "get_test.png"
        assert metadata["mime_type"] == "image/png"
        assert metadata["folder"] == "tests"
        assert metadata["file_url"].startswith("/uploads/")
        assert metadata["uploaded_by"] == str(test_user.id)

    @pytest.mark.asyncio
    async def test_get_file_not_found_raises(self, db: AsyncSession):
        """get_file raises DocumentError when asset is missing."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        with pytest.raises(DocumentError, match="File not found"):
            await svc.get_file(uuid.uuid4())

    @pytest.mark.asyncio
    async def test_get_file_url_local_format(self, db: AsyncSession, test_user: User):
        """get_file builds correct local URL pattern."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        result = await svc.upload_file(SMALL_PNG, "urltest.png", folder="images")
        metadata = await svc.get_file(result.asset_id)

        assert "/uploads/images/" in metadata["file_url"]


class TestDocumentServiceDeleteFile:
    """Tests for delete_file — lines 258, 261, 265."""

    @pytest.mark.asyncio
    async def test_delete_file_not_found_raises(self, db: AsyncSession):
        """delete_file raises DocumentError when asset_id is unknown."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        with pytest.raises(DocumentError, match="File not found"):
            await svc.delete_file(uuid.uuid4())

    @pytest.mark.asyncio
    async def test_delete_file_permission_denied(self, db: AsyncSession, test_user: User, test_user2: User):
        """Non-admin user cannot delete another user's file."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        result = await svc.upload_file(SMALL_PNG, "owned.png", folder="tests", uploaded_by=test_user.id)

        with pytest.raises(DocumentError, match="Permission denied"):
            await svc.delete_file(result.asset_id, user_id=test_user2.id, is_admin=False)

    @pytest.mark.asyncio
    async def test_delete_file_admin_can_delete_any(self, db: AsyncSession, test_user: User, admin_user: User):
        """Admin can delete any user's file."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        result = await svc.upload_file(SMALL_PNG, "anyfile.png", folder="tests", uploaded_by=test_user.id)
        await svc.delete_file(result.asset_id, user_id=admin_user.id, is_admin=True)

        with pytest.raises(DocumentError, match="File not found"):
            await svc.get_file(result.asset_id)


class TestDocumentServiceListFiles:
    """Tests for list_files — lines 284-303."""

    @pytest.mark.asyncio
    async def test_list_files_no_filter(self, db: AsyncSession, test_user: User):
        """list_files returns all files when no filters applied."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        await svc.upload_file(SMALL_PNG, "list1.png", folder="gallery")
        await svc.upload_file(SMALL_PNG, "list2.png", folder="gallery")

        rows, total = await svc.list_files()
        assert total >= 2

    @pytest.mark.asyncio
    async def test_list_files_filter_by_folder(self, db: AsyncSession, test_user: User):
        """list_files returns only files in the specified folder."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        unique_folder = f"folder-{uuid.uuid4().hex[:8]}"
        await svc.upload_file(SMALL_PNG, "f1.png", folder=unique_folder)
        await svc.upload_file(SMALL_PNG, "f2.png", folder="other")

        rows, total = await svc.list_files(folder=unique_folder)
        assert total == 1
        assert rows[0].folder == unique_folder

    @pytest.mark.asyncio
    async def test_list_files_filter_by_type(self, db: AsyncSession):
        """list_files filters by file_type correctly."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        await svc.upload_file(SMALL_PNG, "img.png", folder="typed")
        await svc.upload_file(SMALL_PDF, "doc.pdf", folder="typed")

        rows, total = await svc.list_files(file_type="image")
        # All rows should be images
        for r in rows:
            assert r.file_type == "image"

    @pytest.mark.asyncio
    async def test_list_files_filter_by_uploader(self, db: AsyncSession, test_user: User, test_user2: User):
        """list_files filters by uploaded_by."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        await svc.upload_file(SMALL_PNG, "user1.png", folder="uploader", uploaded_by=test_user.id)
        await svc.upload_file(SMALL_PNG, "user2.png", folder="uploader", uploaded_by=test_user2.id)

        rows, total = await svc.list_files(uploaded_by=test_user.id)
        assert all(r.uploaded_by == test_user.id for r in rows)

    @pytest.mark.asyncio
    async def test_list_files_pagination(self, db: AsyncSession):
        """list_files respects skip and limit."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        unique_folder = f"pag-{uuid.uuid4().hex[:8]}"
        for i in range(4):
            await svc.upload_file(SMALL_PNG, f"page{i}.png", folder=unique_folder)

        rows, total = await svc.list_files(folder=unique_folder, skip=0, limit=2)
        assert total == 4
        assert len(rows) == 2

        rows2, _ = await svc.list_files(folder=unique_folder, skip=2, limit=2)
        assert len(rows2) == 2
        ids1 = {r.id for r in rows}
        ids2 = {r.id for r in rows2}
        assert ids1.isdisjoint(ids2)


class TestDocumentServiceMoveFile:
    """Tests for move_file — lines 309-329."""

    @pytest.mark.asyncio
    async def test_move_file_updates_folder(self, db: AsyncSession):
        """move_file changes the folder attribute in the database."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        result = await svc.upload_file(SMALL_PNG, "move_me.png", folder="source")
        move_result = await svc.move_file(result.asset_id, "destination")

        assert move_result["old_folder"] == "source"
        assert move_result["new_folder"] == "destination"

        # Verify in DB
        metadata = await svc.get_file(result.asset_id)
        assert metadata["folder"] == "destination"

    @pytest.mark.asyncio
    async def test_move_file_not_found_raises(self, db: AsyncSession):
        """move_file raises DocumentError when asset not found."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        with pytest.raises(DocumentError, match="File not found"):
            await svc.move_file(uuid.uuid4(), "newdest")


class TestDocumentServicePresignedUrl:
    """Tests for generate_presigned_url — lines 345, 348-357."""

    @pytest.mark.asyncio
    async def test_presigned_url_local_returns_path(self, db: AsyncSession):
        """Local storage returns a /uploads/ URL."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        result = await svc.upload_file(SMALL_PNG, "presign.png", folder="tests")
        url = await svc.generate_presigned_url(result.asset_id)

        assert "/uploads/" in url

    @pytest.mark.asyncio
    async def test_presigned_url_not_found_raises(self, db: AsyncSession):
        """generate_presigned_url raises DocumentError for unknown asset."""
        from app.services.document_service import DocumentService, DocumentError

        svc = DocumentService(db)
        with pytest.raises(DocumentError, match="File not found"):
            await svc.generate_presigned_url(uuid.uuid4())


class TestDocumentServiceClassifyAndDetect:
    """Tests for _classify_type and _detect_dimensions — lines 411-412, 417-424, 431-443."""

    def test_classify_image(self):
        from app.services.document_service import DocumentService

        assert DocumentService._classify_type("image/png") == "image"
        assert DocumentService._classify_type("image/jpeg") == "image"

    def test_classify_document(self):
        from app.services.document_service import DocumentService

        assert DocumentService._classify_type("application/pdf") == "document"

    def test_classify_video(self):
        from app.services.document_service import DocumentService

        assert DocumentService._classify_type("video/mp4") == "video"

    def test_classify_audio(self):
        from app.services.document_service import DocumentService

        assert DocumentService._classify_type("audio/mpeg") == "audio"

    def test_classify_other(self):
        from app.services.document_service import DocumentService

        assert DocumentService._classify_type("application/json") == "file"

    def test_detect_dimensions_non_image(self):
        from app.services.document_service import DocumentService

        w, h = DocumentService._detect_dimensions(b"some bytes", "application/pdf")
        assert w is None
        assert h is None

    def test_detect_dimensions_invalid_image_content(self):
        from app.services.document_service import DocumentService

        # Valid mime but invalid bytes — PIL should fail gracefully
        w, h = DocumentService._detect_dimensions(b"not an image", "image/png")
        assert w is None
        assert h is None

    def test_detect_mime_type_unknown_extension(self):
        from app.services.document_service import DocumentService

        mime = DocumentService._detect_mime_type("file.unknownext")
        assert mime == "application/octet-stream"

    def test_detect_mime_type_png(self):
        from app.services.document_service import DocumentService

        mime = DocumentService._detect_mime_type("photo.png")
        assert mime == "image/png"

    def test_detect_mime_type_pdf(self):
        from app.services.document_service import DocumentService

        mime = DocumentService._detect_mime_type("report.pdf")
        assert mime == "application/pdf"


class TestDocumentServiceStorageStats:
    """Tests for get_storage_stats — lines 448-457, 460-464, 469-478, 481."""

    @pytest.mark.asyncio
    async def test_storage_stats_includes_by_type(self, db: AsyncSession):
        """get_storage_stats groups files by type."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        await svc.upload_file(SMALL_PNG, "s1.png", folder="stats")
        await svc.upload_file(SMALL_PDF, "s1.pdf", folder="stats")

        stats = await svc.get_storage_stats()
        assert "by_type" in stats
        assert "image" in stats["by_type"]
        assert stats["by_type"]["image"]["count"] >= 1

    @pytest.mark.asyncio
    async def test_storage_stats_total_fields(self, db: AsyncSession):
        """get_storage_stats returns total_files and total_size_mb."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        await svc.upload_file(SMALL_PNG, "stest.png", folder="stats2")

        stats = await svc.get_storage_stats()
        assert "total_files" in stats
        assert "total_size_bytes" in stats
        assert "total_size_mb" in stats
        assert stats["total_files"] >= 1

    @pytest.mark.asyncio
    async def test_storage_stats_backend_label(self, db: AsyncSession):
        """get_storage_stats reports 'local' backend when no S3 credentials."""
        from app.services.document_service import DocumentService

        svc = DocumentService(db)
        stats = await svc.get_storage_stats()
        assert stats["storage_backend"] == "local"


# ===========================================================================
# ─── 2. NotificationService ─────────────────────────────────────────────────
# ===========================================================================

class TestNotificationServiceSendChannels:
    """Tests for SMS, push send paths — lines 122-137, 331-351, 355-380, 387-419."""

    @pytest.mark.asyncio
    async def test_send_sms_channel_demo_mode(self, db: AsyncSession, test_user: User):
        """SMS channel succeeds in demo mode (no Twilio credentials)."""
        from app.services.notification_service import NotificationService, SendNotificationRequest, NotificationChannel

        svc = NotificationService(db)
        request = SendNotificationRequest(
            user_id=str(test_user.id),
            title="SMS Test",
            message="Your booking is confirmed!",
            channels=[NotificationChannel.SMS],
            phone_number="+254700000001",
        )
        result = await svc.send(request)

        assert len(result.results) == 1
        sms_result = result.results[0]
        assert sms_result.channel == "sms"
        assert sms_result.success is True
        assert sms_result.message_id.startswith("sms-")

    @pytest.mark.asyncio
    async def test_send_push_channel_no_device_token(self, db: AsyncSession, test_user: User):
        """Push channel succeeds in demo mode when no device token provided."""
        from app.services.notification_service import NotificationService, SendNotificationRequest, NotificationChannel

        svc = NotificationService(db)
        request = SendNotificationRequest(
            user_id=str(test_user.id),
            title="Push Test",
            message="You have a new message.",
            channels=[NotificationChannel.PUSH],
        )
        result = await svc.send(request)

        push_result = result.results[0]
        assert push_result.channel == "push"
        assert push_result.success is True
        assert push_result.message_id.startswith("push-")

    @pytest.mark.asyncio
    async def test_send_multi_channel(self, db: AsyncSession, test_user: User):
        """Sending across all four channels returns four results."""
        from app.services.notification_service import NotificationService, SendNotificationRequest, NotificationChannel

        svc = NotificationService(db)
        request = SendNotificationRequest(
            user_id=str(test_user.id),
            title="Multi-Channel",
            message="All channels test.",
            channels=[
                NotificationChannel.IN_APP,
                NotificationChannel.EMAIL,
                NotificationChannel.SMS,
                NotificationChannel.PUSH,
            ],
            phone_number="+254700000001",
        )
        result = await svc.send(request)

        assert len(result.results) == 4
        channels_seen = {r.channel for r in result.results}
        assert channels_seen == {"in_app", "email", "sms", "push"}
        assert result.notification_id is not None

    @pytest.mark.asyncio
    async def test_send_email_with_template_data(self, db: AsyncSession, test_user: User):
        """Email channel with template data key falls back to demo mode gracefully."""
        from app.services.notification_service import NotificationService, SendNotificationRequest, NotificationChannel

        svc = NotificationService(db)
        request = SendNotificationRequest(
            user_id=str(test_user.id),
            title="Welcome Email",
            message="Welcome!",
            channels=[NotificationChannel.EMAIL],
            data={"name": "Test User"},
            email_subject="Welcome to TravelSaver",
        )
        result = await svc.send(request)

        email_res = next(r for r in result.results if r.channel == "email")
        assert email_res.success is True

    @pytest.mark.asyncio
    async def test_send_sms_with_phone_from_data(self, db: AsyncSession, test_user: User):
        """SMS channel picks up phone from data dict when no phone_number set."""
        from app.services.notification_service import NotificationService, SendNotificationRequest, NotificationChannel

        svc = NotificationService(db)
        request = SendNotificationRequest(
            user_id=str(test_user.id),
            title="SMS from data",
            message="Hello!",
            channels=[NotificationChannel.SMS],
            data={"phone": "+254711000000"},
        )
        result = await svc.send(request)
        sms_result = result.results[0]
        assert sms_result.success is True


class TestNotificationServiceDeleteNotification:
    """Tests for delete_notification — lines 273-276."""

    @pytest.mark.asyncio
    async def test_delete_notification_success(self, db: AsyncSession, test_user: User):
        """delete_notification removes an owned notification."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        n = await _make_notification(db, test_user.id, title="To Delete")

        deleted = await svc.delete_notification(test_user.id, n.id)
        assert deleted is True

        still_there = (await db.execute(
            select(Notification).where(Notification.id == n.id)
        )).scalars().first()
        assert still_there is None

    @pytest.mark.asyncio
    async def test_delete_notification_wrong_user_returns_false(self, db: AsyncSession, test_user: User, test_user2: User):
        """delete_notification returns False for non-owner."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        n = await _make_notification(db, test_user.id, title="Not Mine")

        result = await svc.delete_notification(test_user2.id, n.id)
        assert result is False

    @pytest.mark.asyncio
    async def test_delete_notification_not_found(self, db: AsyncSession, test_user: User):
        """delete_notification returns False for unknown notification ID."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        result = await svc.delete_notification(test_user.id, uuid.uuid4())
        assert result is False


class TestNotificationServiceGetUserNotifications:
    """Tests for get_user_notifications — lines 249, 251."""

    @pytest.mark.asyncio
    async def test_get_user_notifications_unread_only(self, db: AsyncSession, test_user: User):
        """get_user_notifications with unread_only=True excludes read notifications."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        await _make_notification(db, test_user.id, title="Unread1")
        await _make_notification(db, test_user.id, title="Unread2")
        await _make_notification(db, test_user.id, title="Already Read", is_read=True)

        rows, total = await svc.get_user_notifications(test_user.id, unread_only=True)
        assert all(not n.is_read for n in rows)

    @pytest.mark.asyncio
    async def test_get_user_notifications_filter_by_type(self, db: AsyncSession, test_user: User):
        """get_user_notifications filters by notification_type."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        await _make_notification(db, test_user.id, title="Booking", notification_type="booking")
        await _make_notification(db, test_user.id, title="Payment", notification_type="payment")

        rows, total = await svc.get_user_notifications(test_user.id, notification_type="booking")
        assert all(n.notification_type == "booking" for n in rows)

    @pytest.mark.asyncio
    async def test_get_user_notifications_pagination(self, db: AsyncSession, test_user: User):
        """get_user_notifications respects skip and limit."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        for i in range(5):
            await _make_notification(db, test_user.id, title=f"Notif {i}")

        rows1, total = await svc.get_user_notifications(test_user.id, skip=0, limit=3)
        assert total >= 5
        assert len(rows1) == 3

        rows2, _ = await svc.get_user_notifications(test_user.id, skip=3, limit=3)
        ids1 = {n.id for n in rows1}
        ids2 = {n.id for n in rows2}
        assert ids1.isdisjoint(ids2)


class TestNotificationServiceMarkRead:
    """Tests for mark_read not found case — line 202."""

    @pytest.mark.asyncio
    async def test_mark_read_nonexistent_notification(self, db: AsyncSession, test_user: User):
        """mark_read returns False for a nonexistent notification ID."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        result = await svc.mark_read(test_user.id, uuid.uuid4())
        assert result is False

    @pytest.mark.asyncio
    async def test_mark_read_wrong_user(self, db: AsyncSession, test_user: User, test_user2: User):
        """mark_read returns False when user_id doesn't own the notification."""
        from app.services.notification_service import NotificationService

        svc = NotificationService(db)
        n = await _make_notification(db, test_user.id, title="Mine")
        result = await svc.mark_read(test_user2.id, n.id)
        assert result is False


# ===========================================================================
# ─── 3. PaymentService ──────────────────────────────────────────────────────
# ===========================================================================

class TestPaymentServiceInitiate:
    """Tests for initiate_payment — lines 99-102, 105-111, 120-182."""

    @pytest.mark.asyncio
    async def test_mpesa_payment(self, db: AsyncSession, test_user: User):
        """Initiating an M-Pesa payment returns a COMPLETED result."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=5000.0,
            gateway=PaymentGateway.MPESA,
            phone_number="+254700000001",
        )
        result = await svc.initiate_payment(req)

        assert result.success is True
        assert result.gateway == PaymentGateway.MPESA
        assert result.status == PaymentStatus.COMPLETED
        assert result.amount == 5000.0
        assert result.gateway_reference is not None

    @pytest.mark.asyncio
    async def test_visa_card_payment(self, db: AsyncSession, test_user: User):
        """Card payment with a valid card number succeeds."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=10000.0,
            gateway=PaymentGateway.VISA,
            card_number="4111111111111111",
        )
        result = await svc.initiate_payment(req)

        assert result.success is True
        assert result.gateway == PaymentGateway.VISA
        assert result.status == PaymentStatus.COMPLETED
        assert result.fee > 0  # 2.9% + 30

    @pytest.mark.asyncio
    async def test_card_declined_number(self, db: AsyncSession, test_user: User):
        """Card number 4000000000000002 triggers a declined response."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=5000.0,
            gateway=PaymentGateway.VISA,
            card_number="4000000000000002",
        )
        result = await svc.initiate_payment(req)

        assert result.success is False
        assert result.status == PaymentStatus.FAILED
        assert "declined" in result.message.lower()

    @pytest.mark.asyncio
    async def test_card_requires_3ds_for_large_amount(self, db: AsyncSession, test_user: User):
        """Amounts > 50,000 require 3D Secure action."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=60000.0,
            gateway=PaymentGateway.MASTERCARD,
            card_number="5500000000000004",
        )
        result = await svc.initiate_payment(req)

        assert result.requires_action is True
        assert result.status == PaymentStatus.REQUIRES_ACTION

    @pytest.mark.asyncio
    async def test_paypal_payment(self, db: AsyncSession, test_user: User):
        """PayPal payment converts currency and returns a COMPLETED result."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=15300.0,
            gateway=PaymentGateway.PAYPAL,
            paypal_email="user@example.com",
        )
        result = await svc.initiate_payment(req)

        assert result.success is True
        assert result.gateway == PaymentGateway.PAYPAL
        assert result.status == PaymentStatus.COMPLETED
        assert "PayPal" in result.message

    @pytest.mark.asyncio
    async def test_bank_transfer_payment(self, db: AsyncSession, test_user: User):
        """Bank transfer returns PENDING status with bank metadata."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=50000.0,
            gateway=PaymentGateway.BANK_TRANSFER,
        )
        result = await svc.initiate_payment(req)

        assert result.success is True
        assert result.status == PaymentStatus.PENDING
        assert "bank" in result.metadata or "bank" in result.message.lower()

    @pytest.mark.asyncio
    async def test_wallet_payment_success(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """Wallet payment deducts balance and creates a wallet transaction."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        initial_balance = test_wallet.balance
        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=5000.0,
            gateway=PaymentGateway.WALLET,
            description="Booking payment from wallet",
        )
        result = await svc.initiate_payment(req)

        assert result.success is True
        assert result.status == PaymentStatus.COMPLETED
        await db.refresh(test_wallet)
        assert test_wallet.balance == initial_balance - 5000.0

    @pytest.mark.asyncio
    async def test_wallet_payment_no_wallet(self, db: AsyncSession, test_user2: User):
        """Wallet payment fails gracefully when user has no wallet."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user2.id),
            amount=1000.0,
            gateway=PaymentGateway.WALLET,
        )
        result = await svc.initiate_payment(req)

        assert result.success is False
        assert "not found" in result.message.lower()

    @pytest.mark.asyncio
    async def test_wallet_payment_insufficient_balance(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """Wallet payment fails when balance is insufficient."""
        from app.services.payment_service import PaymentService, PaymentRequest, PaymentGateway, PaymentStatus

        test_wallet.balance = 100.0
        await db.flush()

        svc = PaymentService(db)
        req = PaymentRequest(
            user_id=str(test_user.id),
            amount=99999.0,
            gateway=PaymentGateway.WALLET,
        )
        result = await svc.initiate_payment(req)

        assert result.success is False
        assert "insufficient" in result.message.lower()


class TestPaymentServiceVerifyAndRefund:
    """Tests for verify_payment and process_refund — lines 287-323."""

    @pytest.mark.asyncio
    async def test_verify_payment_not_found(self, db: AsyncSession):
        """verify_payment returns not_found status for unknown reference."""
        from app.services.payment_service import PaymentService

        svc = PaymentService(db)
        result = await svc.verify_payment("NONEXISTENT-REF")

        assert result["status"] == "not_found"
        assert result["reference"] == "NONEXISTENT-REF"

    @pytest.mark.asyncio
    async def test_verify_payment_found(self, db: AsyncSession, test_user: User):
        """verify_payment returns transaction details for a valid reference."""
        from app.services.payment_service import PaymentService

        txn = await _make_payment_txn(db, test_user.id, amount=2500.0)
        svc = PaymentService(db)
        result = await svc.verify_payment(txn.reference)

        assert result["reference"] == txn.reference
        assert result["amount"] == 2500.0
        assert result["gateway"] == "mpesa"

    @pytest.mark.asyncio
    async def test_process_refund_creates_records(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """process_refund creates a refund transaction and credits the wallet."""
        from app.services.payment_service import PaymentService

        original = await _make_payment_txn(db, test_user.id, amount=3000.0)
        initial_balance = test_wallet.balance

        svc = PaymentService(db)
        result = await svc.process_refund(
            transaction_id=str(original.id),
            amount=3000.0,
            reason="Customer requested refund",
        )

        assert result.success is True
        assert result.amount == 3000.0
        await db.refresh(test_wallet)
        assert test_wallet.balance == initial_balance + 3000.0

    @pytest.mark.asyncio
    async def test_process_refund_not_found_raises(self, db: AsyncSession):
        """process_refund raises ValueError for unknown transaction_id."""
        from app.services.payment_service import PaymentService

        svc = PaymentService(db)
        with pytest.raises(ValueError, match="not found"):
            await svc.process_refund(
                transaction_id=str(uuid.uuid4()),
                amount=1000.0,
                reason="Test",
            )

    @pytest.mark.asyncio
    async def test_process_refund_partial(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """process_refund caps refund amount at original transaction amount."""
        from app.services.payment_service import PaymentService

        original = await _make_payment_txn(db, test_user.id, amount=500.0)
        svc = PaymentService(db)
        result = await svc.process_refund(
            transaction_id=str(original.id),
            amount=9999.0,
            reason="Over-refund attempt",
        )

        # Should be capped at 500.0 (original amount)
        assert result.amount == 500.0

    @pytest.mark.asyncio
    async def test_process_refund_with_staff_logs_activity(self, db: AsyncSession, test_user: User, admin_user: User, test_wallet: Wallet):
        """process_refund with staff_id creates an ActivityLog entry."""
        from app.services.payment_service import PaymentService
        from app.models.user import ActivityLog

        original = await _make_payment_txn(db, test_user.id, amount=1000.0)
        svc = PaymentService(db)
        await svc.process_refund(
            transaction_id=str(original.id),
            amount=1000.0,
            reason="Approved by admin",
            staff_id=str(admin_user.id),
        )

        logs = (await db.execute(
            select(ActivityLog).where(
                ActivityLog.user_id == admin_user.id,
                ActivityLog.action == "process_refund",
            )
        )).scalars().all()
        assert len(logs) >= 1


# ===========================================================================
# ─── 4. SavingsService ──────────────────────────────────────────────────────
# ===========================================================================

class TestSavingsServiceGoalCRUD:
    """Tests for goal CRUD — lines 102, 108-114, 119-121."""

    @pytest.mark.asyncio
    async def test_get_goal_success(self, db: AsyncSession, test_user: User):
        """get_goal returns the correct savings goal."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Get Test", target_amount=20000.0))
        fetched = await svc.get_goal(test_user.id, goal.id)
        assert fetched.id == goal.id
        assert fetched.name == "Get Test"

    @pytest.mark.asyncio
    async def test_get_goal_wrong_user_raises(self, db: AsyncSession, test_user: User, test_user2: User):
        """get_goal raises SavingsError when goal belongs to another user."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Private", target_amount=10000.0))

        with pytest.raises(SavingsError, match="not found"):
            await svc.get_goal(test_user2.id, goal.id)

    @pytest.mark.asyncio
    async def test_update_goal(self, db: AsyncSession, test_user: User):
        """update_goal modifies specified fields."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, UpdateGoalRequest

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Old Name", target_amount=10000.0))
        updated = await svc.update_goal(
            test_user.id, goal.id,
            UpdateGoalRequest(name="New Name", target_amount=25000.0),
        )

        assert updated.name == "New Name"
        assert updated.target_amount == 25000.0

    @pytest.mark.asyncio
    async def test_delete_goal(self, db: AsyncSession, test_user: User):
        """delete_goal removes the goal from the database."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="To Delete", target_amount=5000.0))
        await svc.delete_goal(test_user.id, goal.id)

        with pytest.raises(SavingsError):
            await svc.get_goal(test_user.id, goal.id)

    @pytest.mark.asyncio
    async def test_list_goals_completed_only(self, db: AsyncSession, test_user: User):
        """list_goals with completed_only=True returns only completed goals."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        await svc.create_goal(test_user.id, CreateGoalRequest(name="Active", target_amount=10000.0))

        completed_goal = SavingsGoal(
            user_id=test_user.id,
            name="Completed",
            target_amount=1000.0,
            current_amount=1000.0,
            currency="KES",
            is_completed=True,
        )
        db.add(completed_goal)
        await db.flush()

        rows, total = await svc.list_goals(test_user.id, completed_only=True)
        assert all(g.is_completed for g in rows)


class TestSavingsServiceDepositWithdraw:
    """Tests for deposit/withdraw edge cases — lines 135, 141-145, 163, 169, 218, 224."""

    @pytest.mark.asyncio
    async def test_deposit_zero_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """deposit raises SavingsError for zero amount."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Zero", target_amount=10000.0))
        with pytest.raises(SavingsError, match="positive"):
            await svc.deposit(test_user.id, goal.id, 0.0)

    @pytest.mark.asyncio
    async def test_deposit_negative_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """deposit raises SavingsError for negative amount."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Negative", target_amount=10000.0))
        with pytest.raises(SavingsError, match="positive"):
            await svc.deposit(test_user.id, goal.id, -100.0)

    @pytest.mark.asyncio
    async def test_deposit_insufficient_wallet_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """deposit raises SavingsError when wallet has insufficient balance."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        test_wallet.balance = 50.0
        await db.flush()

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="Insufficient", target_amount=10000.0))
        with pytest.raises(SavingsError, match="Insufficient"):
            await svc.deposit(test_user.id, goal.id, 5000.0)

    @pytest.mark.asyncio
    async def test_withdraw_zero_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """withdraw raises SavingsError for zero amount."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="WithdrawZero", target_amount=10000.0))
        await svc.deposit(test_user.id, goal.id, 1000.0)
        with pytest.raises(SavingsError, match="positive"):
            await svc.withdraw(test_user.id, goal.id, 0.0)

    @pytest.mark.asyncio
    async def test_withdraw_more_than_saved_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """withdraw raises SavingsError when savings balance is too low."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="OverWithdraw", target_amount=50000.0))
        await svc.deposit(test_user.id, goal.id, 500.0)
        with pytest.raises(SavingsError, match="Insufficient"):
            await svc.withdraw(test_user.id, goal.id, 1000.0)

    @pytest.mark.asyncio
    async def test_deposit_no_wallet_raises(self, db: AsyncSession, test_user2: User):
        """deposit raises SavingsError when user has no wallet."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = SavingsGoal(
            user_id=test_user2.id,
            name="No Wallet",
            target_amount=10000.0,
            currency="KES",
        )
        db.add(goal)
        await db.flush()

        with pytest.raises(SavingsError, match="Wallet not found"):
            await svc.deposit(test_user2.id, goal.id, 1000.0)


class TestSavingsServiceAutoSave:
    """Tests for enable/disable auto-save — lines 275, 278, 291-294."""

    @pytest.mark.asyncio
    async def test_enable_auto_save(self, db: AsyncSession, test_user: User):
        """enable_auto_save sets auto_save_enabled=True on the goal."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="AutoSave", target_amount=30000.0))
        updated = await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=2000.0, frequency="weekly")

        assert updated.auto_save_enabled is True
        assert updated.auto_save_amount == 2000.0
        assert updated.auto_save_frequency == "weekly"

    @pytest.mark.asyncio
    async def test_enable_auto_save_invalid_frequency_raises(self, db: AsyncSession, test_user: User):
        """enable_auto_save raises SavingsError for unsupported frequency."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="BadFreq", target_amount=10000.0))
        with pytest.raises(SavingsError, match="Invalid frequency"):
            await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=500.0, frequency="yearly")

    @pytest.mark.asyncio
    async def test_enable_auto_save_zero_amount_raises(self, db: AsyncSession, test_user: User):
        """enable_auto_save raises SavingsError for zero amount."""
        from app.services.savings_service import SavingsService, CreateGoalRequest, SavingsError

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="ZeroAuto", target_amount=10000.0))
        with pytest.raises(SavingsError, match="positive"):
            await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=0.0)

    @pytest.mark.asyncio
    async def test_disable_auto_save(self, db: AsyncSession, test_user: User):
        """disable_auto_save clears auto_save_enabled on the goal."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="DisableAuto", target_amount=10000.0))
        await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=500.0)
        updated = await svc.disable_auto_save(test_user.id, goal.id)

        assert updated.auto_save_enabled is False


class TestSavingsServiceSummaryAndTransactions:
    """Tests for get_user_savings_summary and get_goal_transactions — lines 319-323, 407-416, 420-429, 451, 458."""

    @pytest.mark.asyncio
    async def test_get_user_savings_summary(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_user_savings_summary returns correct aggregate figures."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        await svc.create_goal(test_user.id, CreateGoalRequest(name="S1", target_amount=10000.0))
        goal2 = await svc.create_goal(test_user.id, CreateGoalRequest(name="S2", target_amount=20000.0))
        await svc.deposit(test_user.id, goal2.id, 5000.0)

        summary = await svc.get_user_savings_summary(test_user.id)

        assert summary["total_goals"] >= 2
        assert summary["total_saved"] >= 5000.0
        assert summary["total_target"] >= 30000.0
        assert 0.0 <= summary["overall_progress"] <= 100.0

    @pytest.mark.asyncio
    async def test_get_goal_transactions(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_goal_transactions returns deposits for the goal."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="TxnTest", target_amount=50000.0))
        await svc.deposit(test_user.id, goal.id, 1000.0)
        await svc.deposit(test_user.id, goal.id, 2000.0)

        txns = await svc.get_goal_transactions(test_user.id, goal.id)
        assert len(txns) == 2
        assert all(t.savings_goal_id == goal.id for t in txns)

    @pytest.mark.asyncio
    async def test_process_auto_saves_skips_insufficient(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """process_auto_saves increments skipped when wallet balance is too low."""
        from app.services.savings_service import SavingsService, CreateGoalRequest

        test_wallet.balance = 0.0
        await db.flush()

        svc = SavingsService(db)
        goal = await svc.create_goal(test_user.id, CreateGoalRequest(name="SkipAuto", target_amount=100000.0))
        await svc.enable_auto_save(test_user.id, goal.id, auto_save_amount=5000.0)

        result = await svc.process_auto_saves()
        assert result["skipped"] >= 1


# ===========================================================================
# ─── 5. CommunicationService ────────────────────────────────────────────────
# ===========================================================================

class TestCommunicationServiceSend:
    """Tests for send, send_transactional — lines 202-203, 230, 252, 274, 293, 303-310."""

    @pytest.mark.asyncio
    async def test_send_transactional_booking_confirmed(self, db: AsyncSession, test_user: User):
        """send_transactional for BOOKING_CONFIRMED dispatches all default channels."""
        from app.services.communication_service import CommunicationService, MessageTemplate

        svc = CommunicationService(db)
        results = await svc.send_transactional(
            user_id=str(test_user.id),
            template=MessageTemplate.BOOKING_CONFIRMED,
            data={
                "name": "Test User",
                "destination": "Maasai Mara",
                "booking_ref": "BK-001",
                "start_date": "2026-07-01",
                "end_date": "2026-07-07",
                "amount": 50000,
            },
        )
        # BOOKING_CONFIRMED channels: email, sms, push, in_app
        assert "in_app" in results
        assert results["in_app"]["sent"] is True

    @pytest.mark.asyncio
    async def test_send_password_reset_email_only(self, db: AsyncSession, test_user: User):
        """Password reset template uses only the email channel."""
        from app.services.communication_service import CommunicationService, MessageTemplate

        svc = CommunicationService(db)
        results = await svc.send_transactional(
            user_id=str(test_user.id),
            template=MessageTemplate.PASSWORD_RESET,
            data={"name": "Test User"},
        )
        assert "email" in results
        assert "in_app" not in results

    @pytest.mark.asyncio
    async def test_render_template_missing_keys_graceful(self, db: AsyncSession, test_user: User):
        """send does not raise when template data keys are missing."""
        from app.services.communication_service import CommunicationService, SendMessageRequest, Channel, MessageTemplate

        svc = CommunicationService(db)
        req = SendMessageRequest(
            user_id=str(test_user.id),
            template=MessageTemplate.BOOKING_CONFIRMED,
            channels=[Channel.EMAIL],
            data={},  # missing all keys
        )
        results = await svc.send(req)
        # Should not raise; falls back gracefully
        assert "email" in results

    @pytest.mark.asyncio
    async def test_send_unknown_template_uses_fallback(self, db: AsyncSession, test_user: User):
        """Templates not in TEMPLATES dict render with fallback dict."""
        from app.services.communication_service import CommunicationService, SendMessageRequest, Channel, MessageTemplate

        svc = CommunicationService(db)
        # TRAVEL_TIPS is not in TEMPLATES, should still work
        req = SendMessageRequest(
            user_id=str(test_user.id),
            template=MessageTemplate.TRAVEL_TIPS,
            channels=[Channel.IN_APP],
            data={"tip": "Pack light!"},
        )
        results = await svc.send(req)
        assert "in_app" in results


class TestCommunicationServiceChatMessages:
    """Tests for chat message and session retrieval — lines 318-328, 334-338."""

    @pytest.mark.asyncio
    async def test_get_chat_messages_empty(self, db: AsyncSession, test_user: User):
        """get_chat_messages returns empty list for new session."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        session = await svc.get_or_create_chat_session(test_user.id)
        messages = await svc.get_chat_messages(session.id)
        assert messages == []

    @pytest.mark.asyncio
    async def test_get_chat_messages_ordered(self, db: AsyncSession, test_user: User):
        """get_chat_messages returns messages in creation order."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        session = await svc.get_or_create_chat_session(test_user.id)
        await svc.send_chat_message(session.id, test_user.id, "First message")
        await svc.send_chat_message(session.id, test_user.id, "Second message")

        messages = await svc.get_chat_messages(session.id)
        assert len(messages) == 2
        assert messages[0].content == "First message"
        assert messages[1].content == "Second message"

    @pytest.mark.asyncio
    async def test_send_chat_message_invalid_session_raises(self, db: AsyncSession, test_user: User):
        """send_chat_message raises ValueError for unknown session_id."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        with pytest.raises(ValueError, match="not found"):
            await svc.send_chat_message(uuid.uuid4(), test_user.id, "Hello!")

    @pytest.mark.asyncio
    async def test_get_or_create_returns_existing(self, db: AsyncSession, test_user: User):
        """get_or_create_chat_session returns existing active session, not a new one."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        session1 = await svc.get_or_create_chat_session(test_user.id)
        session2 = await svc.get_or_create_chat_session(test_user.id)
        assert session1.id == session2.id

    @pytest.mark.asyncio
    async def test_close_chat_session_invalid_raises(self, db: AsyncSession):
        """close_chat_session raises ValueError for unknown session_id."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        with pytest.raises(ValueError, match="not found"):
            await svc.close_chat_session(uuid.uuid4())

    @pytest.mark.asyncio
    async def test_accept_chat_session_invalid_raises(self, db: AsyncSession, staff_user: User):
        """accept_chat_session raises ValueError for unknown session_id."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        with pytest.raises(ValueError, match="not found"):
            await svc.accept_chat_session(uuid.uuid4(), staff_user.id)


class TestCommunicationServicePreferences:
    """Tests for get_preferences, update_preferences — lines 352-366, 411-412."""

    @pytest.mark.asyncio
    async def test_get_preferences_creates_if_missing(self, db: AsyncSession, test_user2: User):
        """get_preferences auto-creates preferences for a new user."""
        from app.services.communication_service import CommunicationService

        svc = CommunicationService(db)
        prefs = await svc.get_preferences(test_user2.id)

        assert prefs.user_id == test_user2.id
        assert prefs.email_enabled is True  # default

    @pytest.mark.asyncio
    async def test_update_preferences(self, db: AsyncSession, test_user: User):
        """update_preferences modifies specified fields."""
        from app.services.communication_service import CommunicationService, PreferencesUpdate

        svc = CommunicationService(db)
        updated = await svc.update_preferences(
            test_user.id,
            PreferencesUpdate(email_enabled=False, marketing_enabled=False),
        )

        assert updated.email_enabled is False
        assert updated.marketing_enabled is False

    @pytest.mark.asyncio
    async def test_get_communication_history(self, db: AsyncSession, test_user: User):
        """get_communication_history returns paginated log entries."""
        from app.services.communication_service import CommunicationService, SendMessageRequest, Channel, MessageTemplate

        svc = CommunicationService(db)
        for _ in range(3):
            await svc.send(SendMessageRequest(
                user_id=str(test_user.id),
                template=MessageTemplate.WELCOME,
                channels=[Channel.IN_APP],
                data={"name": "History Test"},
            ))

        rows, total = await svc.get_communication_history(test_user.id, page=1, limit=2)
        assert total >= 3
        assert len(rows) <= 2

    @pytest.mark.asyncio
    async def test_get_communication_history_page2(self, db: AsyncSession, test_user: User):
        """get_communication_history returns a different page of results."""
        from app.services.communication_service import CommunicationService, SendMessageRequest, Channel, MessageTemplate

        svc = CommunicationService(db)
        for _ in range(4):
            await svc.send(SendMessageRequest(
                user_id=str(test_user.id),
                template=MessageTemplate.WELCOME,
                channels=[Channel.IN_APP],
                data={"name": "Page Test"},
            ))

        rows_p1, total = await svc.get_communication_history(test_user.id, page=1, limit=2)
        rows_p2, _ = await svc.get_communication_history(test_user.id, page=2, limit=2)
        ids_p1 = {r.id for r in rows_p1}
        ids_p2 = {r.id for r in rows_p2}
        assert ids_p1.isdisjoint(ids_p2)


# ===========================================================================
# ─── 6. WalletService ───────────────────────────────────────────────────────
# ===========================================================================

class TestWalletServiceGetOrCreate:
    """Tests for get_or_create_wallet and get_wallet — lines 100-102, 111."""

    @pytest.mark.asyncio
    async def test_get_or_create_creates_new_wallet(self, db: AsyncSession, test_user2: User):
        """get_or_create_wallet creates a wallet when none exists."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        wallet = await svc.get_or_create_wallet(test_user2.id)

        assert wallet.user_id == test_user2.id
        assert wallet.balance == 0.0
        assert wallet.is_active is True

    @pytest.mark.asyncio
    async def test_get_or_create_returns_existing(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_or_create_wallet returns existing wallet without creating a duplicate."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        wallet = await svc.get_or_create_wallet(test_user.id)
        assert wallet.id == test_wallet.id

    @pytest.mark.asyncio
    async def test_get_wallet_not_found_raises(self, db: AsyncSession, test_user2: User):
        """get_wallet raises WalletError when wallet does not exist."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="not found"):
            await svc.get_wallet(test_user2.id)


class TestWalletServiceBalance:
    """Tests for get_balance — line 117."""

    @pytest.mark.asyncio
    async def test_get_balance_returns_snapshot(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_balance returns the current balance, currency, and status flags."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        bal = await svc.get_balance(test_user.id)

        assert bal["balance"] == test_wallet.balance
        assert bal["currency"] == "KES"
        assert bal["is_active"] is True
        assert bal["is_frozen"] is False

    @pytest.mark.asyncio
    async def test_get_balance_creates_wallet_if_missing(self, db: AsyncSession, test_user2: User):
        """get_balance auto-creates wallet when user has none."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        bal = await svc.get_balance(test_user2.id)
        assert bal["balance"] == 0.0


class TestWalletServiceTopUp:
    """Tests for top_up edge cases — line 140."""

    @pytest.mark.asyncio
    async def test_topup_zero_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """top_up raises WalletError for zero amount."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="positive"):
            await svc.top_up(test_user.id, 0.0)

    @pytest.mark.asyncio
    async def test_topup_negative_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """top_up raises WalletError for negative amount."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="positive"):
            await svc.top_up(test_user.id, -500.0)

    @pytest.mark.asyncio
    async def test_topup_custom_reference(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """top_up uses provided reference when given."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        wallet, txn = await svc.top_up(test_user.id, 1000.0, reference="CUSTOM-REF-123")
        assert txn.reference == "CUSTOM-REF-123"


class TestWalletServiceTransfer:
    """Tests for transfer edge cases — lines 223, 229-231, 234."""

    @pytest.mark.asyncio
    async def test_transfer_zero_raises(self, db: AsyncSession, test_user: User, test_user2: User, test_wallet: Wallet, test_wallet2: Wallet):
        """transfer raises WalletError for zero amount."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="positive"):
            await svc.transfer(test_user.id, recipient_id=test_user2.id, amount=0.0)

    @pytest.mark.asyncio
    async def test_transfer_to_self_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """transfer raises WalletError when sending to yourself."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="yourself"):
            await svc.transfer(test_user.id, recipient_id=test_user.id, amount=500.0)

    @pytest.mark.asyncio
    async def test_transfer_no_recipient_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """transfer raises WalletError when no recipient is specified."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="Provide recipient"):
            await svc.transfer(test_user.id, amount=500.0)

    @pytest.mark.asyncio
    async def test_transfer_by_email(self, db: AsyncSession, test_user: User, test_user2: User, test_wallet: Wallet, test_wallet2: Wallet):
        """transfer resolves recipient by email address."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        sender_init = test_wallet.balance
        amount = 3000.0

        sender_txn, recipient_txn = await svc.transfer(
            test_user.id,
            recipient_email=test_user2.email,
            amount=amount,
        )
        await db.refresh(test_wallet)
        assert test_wallet.balance == sender_init - amount
        assert recipient_txn.amount == amount

    @pytest.mark.asyncio
    async def test_transfer_email_not_found_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """transfer raises WalletError when email doesn't match any user."""
        from app.services.wallet_service import WalletService, WalletError

        svc = WalletService(db)
        with pytest.raises(WalletError, match="No user found"):
            await svc.transfer(test_user.id, recipient_email="nobody@unknown.com", amount=500.0)


class TestWalletServiceCreditRefund:
    """Tests for credit_refund — lines 313-328."""

    @pytest.mark.asyncio
    async def test_credit_refund_increases_balance(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """credit_refund credits funds and records a REFUND transaction."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        initial_balance = test_wallet.balance

        txn = await svc.credit_refund(
            test_user.id, 2000.0, "Order refund", "REF-TXN-001"
        )

        await db.refresh(test_wallet)
        assert test_wallet.balance == initial_balance + 2000.0
        assert txn.type == WalletTransactionType.REFUND
        assert txn.reference == "REF-TXN-001"


class TestWalletServiceAdminActions:
    """Tests for freeze_wallet and unfreeze_wallet — line 380, 426."""

    @pytest.mark.asyncio
    async def test_freeze_wallet_sets_flag(self, db: AsyncSession, test_user: User, admin_user: User, test_wallet: Wallet):
        """freeze_wallet sets is_frozen=True."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        wallet = await svc.freeze_wallet(test_user.id, admin_user.id)
        assert wallet.is_frozen is True

    @pytest.mark.asyncio
    async def test_unfreeze_wallet_clears_flag(self, db: AsyncSession, test_user: User, admin_user: User, test_wallet: Wallet):
        """unfreeze_wallet sets is_frozen=False."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        await svc.freeze_wallet(test_user.id, admin_user.id)
        wallet = await svc.unfreeze_wallet(test_user.id, admin_user.id)
        assert wallet.is_frozen is False


class TestWalletServiceLimitHelpers:
    """Tests for get_daily_spent and get_monthly_spent — line 177."""

    @pytest.mark.asyncio
    async def test_get_daily_spent_counts_only_debits(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_daily_spent only counts negative amounts (debits) from today."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        # Do a payment to generate a debit transaction
        await svc.pay(test_user.id, 500.0, description="daily test")

        daily = await svc.get_daily_spent(test_wallet)
        assert daily >= 500.0

    @pytest.mark.asyncio
    async def test_get_monthly_spent_positive(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_monthly_spent returns a non-negative float."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        await svc.pay(test_user.id, 1000.0, description="monthly test")

        monthly = await svc.get_monthly_spent(test_wallet)
        assert monthly >= 1000.0

    @pytest.mark.asyncio
    async def test_transaction_history_filter_by_type(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """get_transaction_history filters by transaction type."""
        from app.services.wallet_service import WalletService

        svc = WalletService(db)
        await svc.top_up(test_user.id, 500.0, reference="TYPE-TEST-1")
        await svc.pay(test_user.id, 200.0, description="type test payment")

        top_ups, total = await svc.get_transaction_history(test_user.id, transaction_type="top_up")
        assert all(t.type == WalletTransactionType.TOP_UP for t in top_ups)

    @pytest.mark.asyncio
    async def test_pay_inactive_wallet_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """pay raises WalletInactiveError when wallet is inactive."""
        from app.services.wallet_service import WalletService, WalletInactiveError

        test_wallet.is_active = False
        await db.flush()

        svc = WalletService(db)
        with pytest.raises(WalletInactiveError, match="inactive"):
            await svc.pay(test_user.id, 100.0)

    @pytest.mark.asyncio
    async def test_topup_frozen_wallet_raises(self, db: AsyncSession, test_user: User, test_wallet: Wallet):
        """top_up raises WalletInactiveError when wallet is frozen."""
        from app.services.wallet_service import WalletService, WalletInactiveError

        test_wallet.is_frozen = True
        await db.flush()

        svc = WalletService(db)
        with pytest.raises(WalletInactiveError, match="frozen"):
            await svc.top_up(test_user.id, 1000.0)
