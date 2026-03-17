"""Enterprise CMS endpoints: pages, sections, media assets, themes."""
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.content import Page, Section, MediaAsset, ThemeConfig
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/cms", tags=["cms"])


def to_dict(obj):
    """Convert SQLAlchemy ORM object to dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if hasattr(val, 'isoformat'):
            val = val.isoformat()
        elif hasattr(val, 'value'):  # Enum
            val = val.value
        elif isinstance(val, uuid.UUID):
            val = str(val)
        d[c.name] = val
    return d


# Request/Response Schemas
class PageCreate(BaseModel):
    title: str
    slug: str
    content: Optional[str] = None
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None
    template: str = "default"
    is_published: bool = False


class PageUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None
    is_published: Optional[bool] = None


class SectionCreate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    section_type: str = "text"
    sort_order: int = 0
    settings_json: Optional[str] = None
    is_visible: bool = True


class SectionUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    section_type: Optional[str] = None
    sort_order: Optional[int] = None
    is_visible: Optional[bool] = None


class MediaAssetCreate(BaseModel):
    filename: str
    original_filename: str
    file_path: str
    file_type: str
    file_size: int
    mime_type: str
    alt_text: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    folder: str = "general"


class ThemeConfigCreate(BaseModel):
    name: str
    display_name: str
    primary_color: str
    secondary_color: str
    accent_color: str
    background_color: str
    text_color: str
    sidebar_color: Optional[str] = None
    header_color: Optional[str] = None
    font_family: str = "Inter"
    border_radius: str = "8px"
    logo_url: Optional[str] = None
    favicon_url: Optional[str] = None
    custom_css: Optional[str] = None


class ThemeConfigUpdate(BaseModel):
    primary_color: Optional[str] = None
    secondary_color: Optional[str] = None
    accent_color: Optional[str] = None
    background_color: Optional[str] = None
    text_color: Optional[str] = None
    custom_css: Optional[str] = None
    is_active: Optional[bool] = None


class SectionResponse(BaseModel):
    id: UUID
    page_id: UUID
    title: Optional[str]
    content: Optional[str]
    section_type: str
    sort_order: int
    is_visible: bool

    class Config:
        from_attributes = True


class PageResponse(BaseModel):
    id: UUID
    title: str
    slug: str
    content: Optional[str]
    meta_title: Optional[str]
    meta_description: Optional[str]
    template: str
    is_published: bool
    published_at: Optional[datetime]
    author_id: Optional[UUID]
    sort_order: int
    created_at: datetime
    updated_at: datetime
    sections: Optional[list[SectionResponse]]

    class Config:
        from_attributes = True


class MediaAssetResponse(BaseModel):
    id: UUID
    filename: str
    file_path: str
    file_type: str
    file_size: int
    mime_type: str
    alt_text: Optional[str]
    width: Optional[int]
    height: Optional[int]
    folder: str
    created_at: datetime

    class Config:
        from_attributes = True


class ThemeConfigResponse(BaseModel):
    id: UUID
    name: str
    display_name: str
    primary_color: str
    secondary_color: str
    accent_color: str
    background_color: str
    text_color: str
    font_family: str
    border_radius: str
    logo_url: Optional[str]
    favicon_url: Optional[str]
    is_active: bool
    is_default: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Pages
@router.post("/pages", status_code=status.HTTP_201_CREATED)
async def create_page(
    page_data: PageCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create a new page."""
    # Check if slug exists
    stmt = select(Page).where(Page.slug == page_data.slug)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Page with this slug already exists",
        )

    page = Page(**page_data.model_dump())
    db.add(page)
    await db.commit()
    await db.refresh(page)

    return to_dict(page)


@router.get("/pages")
async def list_pages(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    published_only: bool = False,
    db: AsyncSession = Depends(get_db),
):
    """List pages."""
    stmt = select(Page)

    if published_only:
        stmt = stmt.where(Page.is_published == True)

    # Count total
    count_result = await db.execute(select(func.count(Page.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(Page.sort_order, desc(Page.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    pages = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(p) for p in pages],
    }


@router.get("/pages/{page_id}")
async def get_page(
    page_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get page details."""
    stmt = select(Page).where(Page.id == page_id)
    result = await db.execute(stmt)
    page = result.scalars().first()

    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    return to_dict(page)


@router.get("/pages/slug/{slug}")
async def get_page_by_slug(
    slug: str,
    db: AsyncSession = Depends(get_db),
):
    """Get page by slug."""
    stmt = select(Page).where(Page.slug == slug)
    result = await db.execute(stmt)
    page = result.scalars().first()

    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    return to_dict(page)


@router.put("/pages/{page_id}")
async def update_page(
    page_id: UUID,
    update: PageUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update page."""
    stmt = select(Page).where(Page.id == page_id)
    result = await db.execute(stmt)
    page = result.scalars().first()

    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(page, field, value)

    await db.commit()
    await db.refresh(page)

    return to_dict(page)


@router.delete("/pages/{page_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_page(
    page_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPER_ADMIN)),
):
    """Delete page."""
    stmt = select(Page).where(Page.id == page_id)
    result = await db.execute(stmt)
    page = result.scalars().first()

    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    await db.delete(page)
    await db.commit()

    return None


# Endpoints - Sections
@router.post("/pages/{page_id}/sections", status_code=status.HTTP_201_CREATED)
async def create_section(
    page_id: UUID,
    section_data: SectionCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create section in page."""
    stmt = select(Page).where(Page.id == page_id)
    result = await db.execute(stmt)
    page = result.scalars().first()

    if not page:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page not found",
        )

    section = Section(page_id=page_id, **section_data.model_dump())
    db.add(section)
    await db.commit()
    await db.refresh(section)

    return to_dict(section)


@router.put("/sections/{section_id}")
async def update_section(
    section_id: UUID,
    update: SectionUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update section."""
    stmt = select(Section).where(Section.id == section_id)
    result = await db.execute(stmt)
    section = result.scalars().first()

    if not section:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Section not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(section, field, value)

    await db.commit()
    await db.refresh(section)

    return to_dict(section)


@router.delete("/sections/{section_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section(
    section_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Delete section."""
    stmt = select(Section).where(Section.id == section_id)
    result = await db.execute(stmt)
    section = result.scalars().first()

    if not section:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Section not found",
        )

    await db.delete(section)
    await db.commit()

    return None


# Endpoints - Media Assets
@router.post("/media", status_code=status.HTTP_201_CREATED)
async def create_media_asset(
    asset_data: MediaAssetCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Upload media asset."""
    asset = MediaAsset(
        **asset_data.model_dump(),
        uploaded_by=current_user.id,
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)

    return to_dict(asset)


@router.get("/media")
async def list_media(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    folder: Optional[str] = None,
    file_type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """List media assets."""
    stmt = select(MediaAsset)

    if folder:
        stmt = stmt.where(MediaAsset.folder == folder)

    if file_type:
        stmt = stmt.where(MediaAsset.file_type.ilike(f"%{file_type}%"))

    # Count total
    count_result = await db.execute(select(func.count(MediaAsset.id)))
    total = count_result.scalar()

    stmt = stmt.order_by(desc(MediaAsset.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    assets = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(a) for a in assets],
    }


@router.get("/media/{asset_id}")
async def get_media_asset(
    asset_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get media asset details."""
    stmt = select(MediaAsset).where(MediaAsset.id == asset_id)
    result = await db.execute(stmt)
    asset = result.scalars().first()

    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media asset not found",
        )

    return to_dict(asset)


@router.delete("/media/{asset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_media_asset(
    asset_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete media asset."""
    stmt = select(MediaAsset).where(MediaAsset.id == asset_id)
    result = await db.execute(stmt)
    asset = result.scalars().first()

    if not asset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Media asset not found",
        )

    # Only uploader or admins can delete
    if asset.uploaded_by != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to delete this asset",
        )

    await db.delete(asset)
    await db.commit()

    return None


# Endpoints - Themes
@router.post("/themes", status_code=status.HTTP_201_CREATED)
async def create_theme(
    theme_data: ThemeConfigCreate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create theme configuration."""
    # Check if name exists
    stmt = select(ThemeConfig).where(ThemeConfig.name == theme_data.name)
    result = await db.execute(stmt)
    if result.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Theme with this name already exists",
        )

    theme = ThemeConfig(**theme_data.model_dump())
    db.add(theme)
    await db.commit()
    await db.refresh(theme)

    return to_dict(theme)


@router.get("/themes")
async def list_themes(
    db: AsyncSession = Depends(get_db),
):
    """List all themes."""
    stmt = select(ThemeConfig).order_by(ThemeConfig.created_at)
    result = await db.execute(stmt)
    themes = result.scalars().all()

    return [to_dict(t) for t in themes]


@router.get("/themes/{theme_id}")
async def get_theme(
    theme_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get theme configuration."""
    stmt = select(ThemeConfig).where(ThemeConfig.id == theme_id)
    result = await db.execute(stmt)
    theme = result.scalars().first()

    if not theme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Theme not found",
        )

    return to_dict(theme)


@router.put("/themes/{theme_id}")
async def update_theme(
    theme_id: UUID,
    update: ThemeConfigUpdate,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update theme configuration."""
    stmt = select(ThemeConfig).where(ThemeConfig.id == theme_id)
    result = await db.execute(stmt)
    theme = result.scalars().first()

    if not theme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Theme not found",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(theme, field, value)

    await db.commit()
    await db.refresh(theme)

    return to_dict(theme)


@router.post("/themes/{theme_id}/activate", status_code=status.HTTP_200_OK)
async def activate_theme(
    theme_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Activate a theme."""
    stmt = select(ThemeConfig).where(ThemeConfig.id == theme_id)
    result = await db.execute(stmt)
    theme = result.scalars().first()

    if not theme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Theme not found",
        )

    # Deactivate other themes
    stmt_all = select(ThemeConfig).where(ThemeConfig.is_active == True)
    result_all = await db.execute(stmt_all)
    active_themes = result_all.scalars().all()
    for t in active_themes:
        t.is_active = False

    theme.is_active = True
    await db.commit()

    return {"message": "Theme activated successfully"}
