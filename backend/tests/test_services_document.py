"""Tests for DocumentService — direct service-layer tests."""
import uuid

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.services.document_service import (
    DocumentService,
    FileTooLargeError,
    UnsupportedFileTypeError,
    MAX_FILE_SIZE,
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

SMALL_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"
    b"\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00"
    b"\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00"
    b"\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
)


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_upload_file_local(db: AsyncSession, test_user: User):
    """upload_file stores file locally and returns metadata."""
    svc = DocumentService(db)
    result = await svc.upload_file(
        SMALL_PNG,
        "test_image.png",
        folder="tests",
        uploaded_by=test_user.id,
    )
    assert result.asset_id is not None
    assert result.original_filename == "test_image.png"
    assert result.mime_type == "image/png"
    assert result.file_size == len(SMALL_PNG)
    assert result.folder == "tests"
    assert result.file_url.startswith("/uploads/")


@pytest.mark.asyncio
async def test_get_download_url(db: AsyncSession, test_user: User):
    """generate_presigned_url returns a local URL for the asset."""
    svc = DocumentService(db)
    result = await svc.upload_file(SMALL_PNG, "download_test.png", folder="tests", uploaded_by=test_user.id)
    url = await svc.generate_presigned_url(result.asset_id)
    assert "/uploads/" in url
    assert "download_test" in url or url.startswith("/uploads/")


@pytest.mark.asyncio
async def test_delete_file(db: AsyncSession, test_user: User):
    """delete_file removes the asset from database."""
    svc = DocumentService(db)
    result = await svc.upload_file(SMALL_PNG, "delete_me.png", folder="tests", uploaded_by=test_user.id)

    await svc.delete_file(result.asset_id, user_id=test_user.id)

    from app.services.document_service import DocumentError
    with pytest.raises(DocumentError, match="File not found"):
        await svc.get_file(result.asset_id)


@pytest.mark.asyncio
async def test_get_storage_stats(db: AsyncSession, test_user: User):
    """get_storage_stats returns aggregate storage info."""
    svc = DocumentService(db)
    await svc.upload_file(SMALL_PNG, "stats_test.png", folder="tests", uploaded_by=test_user.id)

    stats = await svc.get_storage_stats()
    assert stats["total_files"] >= 1
    assert stats["total_size_bytes"] > 0
    assert stats["storage_backend"] == "local"
    assert isinstance(stats["by_type"], dict)


@pytest.mark.asyncio
async def test_file_validation_rejects_oversized(db: AsyncSession):
    """upload_file raises FileTooLargeError for files over the limit."""
    svc = DocumentService(db)
    oversized = b"x" * (MAX_FILE_SIZE + 1)
    with pytest.raises(FileTooLargeError):
        await svc.upload_file(oversized, "huge.png", folder="tests")


@pytest.mark.asyncio
async def test_file_validation_rejects_bad_mime(db: AsyncSession):
    """upload_file raises UnsupportedFileTypeError for disallowed types."""
    svc = DocumentService(db)
    with pytest.raises(UnsupportedFileTypeError):
        await svc.upload_file(b"not a real file", "malware.exe", folder="tests")
