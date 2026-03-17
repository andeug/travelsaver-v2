"""File and document management service.

Supports two storage backends:
  - **local**: files stored on the filesystem (default, development)
  - **s3**: S3-compatible object storage (MinIO, AWS S3)

Handles upload, download URL generation, metadata persistence,
image resizing hints, and folder management.
"""

import hashlib
import logging
import mimetypes
import os
import shutil
import uuid
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.config import settings

logger = logging.getLogger(__name__)


# ---------------------------------------------------------------------------
# DTOs
# ---------------------------------------------------------------------------

class UploadResult(BaseModel):
    """Result after a successful file upload."""
    asset_id: UUID
    filename: str
    original_filename: str
    file_path: str
    file_url: str
    file_type: str
    file_size: int
    mime_type: str
    folder: str
    width: Optional[int] = None
    height: Optional[int] = None
    checksum: Optional[str] = None


class FileMetadata(BaseModel):
    filename: str
    original_filename: str
    file_type: str
    file_size: int
    mime_type: str
    alt_text: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    folder: str = "general"


# ---------------------------------------------------------------------------
# Errors
# ---------------------------------------------------------------------------

class DocumentError(Exception):
    """Base document service error."""


class FileTooLargeError(DocumentError):
    pass


class UnsupportedFileTypeError(DocumentError):
    pass


# ---------------------------------------------------------------------------
# Constants
# ---------------------------------------------------------------------------

MAX_FILE_SIZE = 50 * 1024 * 1024  # 50 MB
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"}
ALLOWED_DOCUMENT_TYPES = {"application/pdf", "text/plain", "text/csv", "application/json"}
ALLOWED_TYPES = ALLOWED_IMAGE_TYPES | ALLOWED_DOCUMENT_TYPES

LOCAL_UPLOAD_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "uploads",
)


# ---------------------------------------------------------------------------
# Service
# ---------------------------------------------------------------------------

class DocumentService:
    """Manages file uploads, storage, and metadata persistence.

    Storage backend is chosen by ``settings.AWS_ACCESS_KEY_ID``:
    if credentials are present, S3 is used; otherwise local filesystem.
    """

    def __init__(self, db: AsyncSession):
        self.db = db
        self._use_s3 = bool(settings.AWS_ACCESS_KEY_ID and settings.AWS_SECRET_ACCESS_KEY)
        self._s3_client: Any = None

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    async def upload_file(
        self,
        file_content: bytes,
        original_filename: str,
        *,
        folder: str = "general",
        alt_text: Optional[str] = None,
        uploaded_by: Optional[UUID] = None,
    ) -> UploadResult:
        """Upload a file and persist its metadata.

        Args:
            file_content: Raw bytes of the file.
            original_filename: Client-provided filename.
            folder: Logical folder for organization.
            alt_text: Alt-text for images.
            uploaded_by: User ID of the uploader.

        Returns:
            An :class:`UploadResult` with the stored path and URL.
        """
        # Validate
        mime_type = self._detect_mime_type(original_filename)
        file_size = len(file_content)

        if file_size > MAX_FILE_SIZE:
            raise FileTooLargeError(
                f"File size ({file_size / 1024 / 1024:.1f} MB) exceeds "
                f"limit ({MAX_FILE_SIZE / 1024 / 1024:.0f} MB)"
            )

        if mime_type not in ALLOWED_TYPES:
            raise UnsupportedFileTypeError(f"File type {mime_type} is not supported")

        # Generate unique filename
        ext = Path(original_filename).suffix.lower() or ""
        unique_name = f"{uuid.uuid4().hex}{ext}"
        checksum = hashlib.sha256(file_content).hexdigest()

        file_type = self._classify_type(mime_type)

        # Detect image dimensions
        width, height = self._detect_dimensions(file_content, mime_type)

        # Store file
        if self._use_s3:
            stored_path = await self._upload_to_s3(file_content, unique_name, folder, mime_type)
            file_url = self._get_s3_url(stored_path)
        else:
            stored_path = await self._upload_to_local(file_content, unique_name, folder)
            file_url = f"/uploads/{folder}/{unique_name}"

        # Persist metadata
        from app.models.content import MediaAsset

        asset = MediaAsset(
            filename=unique_name,
            original_filename=original_filename,
            file_path=stored_path,
            file_type=file_type,
            file_size=file_size,
            mime_type=mime_type,
            alt_text=alt_text,
            width=width,
            height=height,
            uploaded_by=uploaded_by,
            folder=folder,
        )
        self.db.add(asset)
        await self.db.flush()

        logger.info(
            "File uploaded: %s (%s, %d bytes) -> %s",
            original_filename, mime_type, file_size, stored_path,
        )

        return UploadResult(
            asset_id=asset.id,
            filename=unique_name,
            original_filename=original_filename,
            file_path=stored_path,
            file_url=file_url,
            file_type=file_type,
            file_size=file_size,
            mime_type=mime_type,
            folder=folder,
            width=width,
            height=height,
            checksum=checksum,
        )

    async def get_file(self, asset_id: UUID) -> dict[str, Any]:
        """Retrieve file metadata by asset ID."""
        from app.models.content import MediaAsset

        asset = (await self.db.execute(
            select(MediaAsset).where(MediaAsset.id == asset_id)
        )).scalars().first()

        if not asset:
            raise DocumentError("File not found")

        file_url = (
            self._get_s3_url(asset.file_path)
            if self._use_s3
            else f"/uploads/{asset.folder}/{asset.filename}"
        )

        return {
            "id": str(asset.id),
            "filename": asset.filename,
            "original_filename": asset.original_filename,
            "file_path": asset.file_path,
            "file_url": file_url,
            "file_type": asset.file_type,
            "file_size": asset.file_size,
            "mime_type": asset.mime_type,
            "alt_text": asset.alt_text,
            "width": asset.width,
            "height": asset.height,
            "folder": asset.folder,
            "uploaded_by": str(asset.uploaded_by) if asset.uploaded_by else None,
            "created_at": asset.created_at.isoformat() if asset.created_at else None,
        }

    async def delete_file(
        self,
        asset_id: UUID,
        *,
        user_id: Optional[UUID] = None,
        is_admin: bool = False,
    ) -> None:
        """Delete a file from storage and its database metadata.

        Non-admin users can only delete their own uploads.
        """
        from app.models.content import MediaAsset

        asset = (await self.db.execute(
            select(MediaAsset).where(MediaAsset.id == asset_id)
        )).scalars().first()

        if not asset:
            raise DocumentError("File not found")

        if not is_admin and user_id and asset.uploaded_by != user_id:
            raise DocumentError("Permission denied: you can only delete your own files")

        # Remove from storage
        if self._use_s3:
            await self._delete_from_s3(asset.file_path)
        else:
            self._delete_from_local(asset.file_path)

        await self.db.delete(asset)
        await self.db.flush()

        logger.info("File deleted: %s (%s)", asset.original_filename, asset_id)

    async def list_files(
        self,
        *,
        folder: Optional[str] = None,
        file_type: Optional[str] = None,
        uploaded_by: Optional[UUID] = None,
        skip: int = 0,
        limit: int = 20,
    ) -> tuple[list, int]:
        """List media assets with optional filters."""
        from app.models.content import MediaAsset

        base = select(MediaAsset)

        if folder:
            base = base.where(MediaAsset.folder == folder)
        if file_type:
            base = base.where(MediaAsset.file_type.ilike(f"%{file_type}%"))
        if uploaded_by:
            base = base.where(MediaAsset.uploaded_by == uploaded_by)

        total = (await self.db.execute(
            select(func.count()).select_from(base.subquery())
        )).scalar() or 0

        rows = (await self.db.execute(
            base.order_by(desc(MediaAsset.created_at)).offset(skip).limit(limit)
        )).scalars().all()

        return list(rows), total

    async def move_file(
        self, asset_id: UUID, new_folder: str,
    ) -> dict[str, str]:
        """Move a file to a different logical folder."""
        from app.models.content import MediaAsset

        asset = (await self.db.execute(
            select(MediaAsset).where(MediaAsset.id == asset_id)
        )).scalars().first()

        if not asset:
            raise DocumentError("File not found")

        old_folder = asset.folder

        if self._use_s3:
            new_path = await self._move_in_s3(asset.file_path, new_folder, asset.filename)
        else:
            new_path = await self._move_in_local(asset.file_path, new_folder, asset.filename)

        asset.folder = new_folder
        asset.file_path = new_path
        await self.db.flush()

        return {"old_folder": old_folder, "new_folder": new_folder, "new_path": new_path}

    async def generate_presigned_url(
        self, asset_id: UUID, expires_in: int = 3600,
    ) -> str:
        """Generate a pre-signed download URL (S3 only).

        Falls back to the static file URL for local storage.
        """
        from app.models.content import MediaAsset

        asset = (await self.db.execute(
            select(MediaAsset).where(MediaAsset.id == asset_id)
        )).scalars().first()

        if not asset:
            raise DocumentError("File not found")

        if self._use_s3:
            client = self._get_s3_client()
            url = client.generate_presigned_url(
                "get_object",
                Params={
                    "Bucket": settings.AWS_S3_BUCKET,
                    "Key": asset.file_path,
                },
                ExpiresIn=expires_in,
            )
            return url

        return f"/uploads/{asset.folder}/{asset.filename}"

    async def get_storage_stats(self) -> dict[str, Any]:
        """Return aggregate storage statistics."""
        from app.models.content import MediaAsset

        total_files = (await self.db.execute(
            select(func.count(MediaAsset.id))
        )).scalar() or 0

        total_size = float((await self.db.execute(
            select(func.coalesce(func.sum(MediaAsset.file_size), 0))
        )).scalar() or 0)

        by_type = {}
        stmt = select(
            MediaAsset.file_type,
            func.count(),
            func.sum(MediaAsset.file_size),
        ).group_by(MediaAsset.file_type)
        rows = (await self.db.execute(stmt)).all()
        for ftype, count, size in rows:
            by_type[ftype] = {"count": count, "total_size": int(size or 0)}

        return {
            "total_files": total_files,
            "total_size_bytes": int(total_size),
            "total_size_mb": round(total_size / 1024 / 1024, 2),
            "by_type": by_type,
            "storage_backend": "s3" if self._use_s3 else "local",
        }

    # ------------------------------------------------------------------
    # Local storage helpers
    # ------------------------------------------------------------------

    async def _upload_to_local(
        self, content: bytes, filename: str, folder: str,
    ) -> str:
        folder_path = os.path.join(LOCAL_UPLOAD_DIR, folder)
        os.makedirs(folder_path, exist_ok=True)

        file_path = os.path.join(folder_path, filename)
        with open(file_path, "wb") as f:
            f.write(content)

        return file_path

    def _delete_from_local(self, file_path: str) -> None:
        try:
            if os.path.exists(file_path):
                os.remove(file_path)
        except OSError as exc:
            logger.warning("Failed to delete local file %s: %s", file_path, exc)

    async def _move_in_local(
        self, old_path: str, new_folder: str, filename: str,
    ) -> str:
        new_dir = os.path.join(LOCAL_UPLOAD_DIR, new_folder)
        os.makedirs(new_dir, exist_ok=True)
        new_path = os.path.join(new_dir, filename)

        if os.path.exists(old_path):
            shutil.move(old_path, new_path)

        return new_path

    # ------------------------------------------------------------------
    # S3 storage helpers
    # ------------------------------------------------------------------

    def _get_s3_client(self) -> Any:
        if self._s3_client is None:
            try:
                import boto3  # type: ignore[import-untyped]

                self._s3_client = boto3.client(
                    "s3",
                    aws_access_key_id=settings.AWS_ACCESS_KEY_ID,
                    aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY,
                    region_name=settings.AWS_REGION,
                )
            except ImportError:
                raise DocumentError("boto3 is required for S3 storage")
        return self._s3_client

    async def _upload_to_s3(
        self, content: bytes, filename: str, folder: str, mime_type: str,
    ) -> str:
        client = self._get_s3_client()
        key = f"{folder}/{filename}"

        client.put_object(
            Bucket=settings.AWS_S3_BUCKET,
            Key=key,
            Body=content,
            ContentType=mime_type,
        )
        return key

    async def _delete_from_s3(self, key: str) -> None:
        try:
            client = self._get_s3_client()
            client.delete_object(Bucket=settings.AWS_S3_BUCKET, Key=key)
        except Exception as exc:
            logger.warning("Failed to delete S3 object %s: %s", key, exc)

    async def _move_in_s3(
        self, old_key: str, new_folder: str, filename: str,
    ) -> str:
        client = self._get_s3_client()
        new_key = f"{new_folder}/{filename}"

        client.copy_object(
            Bucket=settings.AWS_S3_BUCKET,
            CopySource={"Bucket": settings.AWS_S3_BUCKET, "Key": old_key},
            Key=new_key,
        )
        client.delete_object(Bucket=settings.AWS_S3_BUCKET, Key=old_key)
        return new_key

    def _get_s3_url(self, key: str) -> str:
        return f"https://{settings.AWS_S3_BUCKET}.s3.{settings.AWS_REGION}.amazonaws.com/{key}"

    # ------------------------------------------------------------------
    # Utility helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _detect_mime_type(filename: str) -> str:
        mime, _ = mimetypes.guess_type(filename)
        return mime or "application/octet-stream"

    @staticmethod
    def _classify_type(mime_type: str) -> str:
        if mime_type.startswith("image/"):
            return "image"
        elif mime_type == "application/pdf":
            return "document"
        elif mime_type.startswith("video/"):
            return "video"
        elif mime_type.startswith("audio/"):
            return "audio"
        else:
            return "file"

    @staticmethod
    def _detect_dimensions(
        content: bytes, mime_type: str,
    ) -> tuple[Optional[int], Optional[int]]:
        """Try to detect image dimensions.  Returns (width, height) or (None, None)."""
        if not mime_type.startswith("image/"):
            return None, None

        try:
            from PIL import Image  # type: ignore[import-untyped]

            img = Image.open(BytesIO(content))
            return img.size
        except Exception:
            return None, None
