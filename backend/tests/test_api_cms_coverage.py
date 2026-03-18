"""Extended pytest tests for app/api/v1/cms.py — targeting uncovered lines.

Covers:
  - Page create: duplicate slug conflict 409, regular user 403 (203-214)
  - Page list: published_only filter, pagination (228, 232-238)
  - Page get by ID: 404 (254-262)
  - Page get by slug: 404 (273-281)
  - Page update: 404, field updates (294-309)
  - Page delete: 404, forbidden for non-super-admin (321-332)
  - Section create: 404 on missing page, success (344-359)
  - Section update: 404, field update (370-387)
  - Section delete: 404, success (397-410)
  - Media asset create: success with auth (421-429)
  - Media list: folder filter, file_type filter (441-457)
  - Media asset get: 404 (471-481)
  - Media asset delete: 404, 403, success (491-511)
  - Theme create: duplicate name conflict (525-536), 403 (546-548)
  - Theme list: public (557-567)
  - Theme get: 404 (578-595)
  - Theme update: 404, field update (605-625)
  - Theme activate: deactivates others, 404 (605-625)
"""
import uuid

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole, UserProfile
from app.models.content import Page, Section, MediaAsset, ThemeConfig
from app.core.security import hash_password


# ---------------------------------------------------------------------------
# Helpers / shared factories
# ---------------------------------------------------------------------------

def _unique_slug(prefix: str = "page") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


async def _create_page(db: AsyncSession, **kwargs) -> Page:
    page = Page(
        title=kwargs.get("title", f"Page {uuid.uuid4().hex[:6]}"),
        slug=kwargs.get("slug", _unique_slug()),
        content=kwargs.get("content", "<p>Content here.</p>"),
        meta_title=kwargs.get("meta_title", "Meta Title"),
        meta_description=kwargs.get("meta_description", "Meta description."),
        template=kwargs.get("template", "default"),
        is_published=kwargs.get("is_published", False),
    )
    db.add(page)
    await db.flush()
    return page


async def _create_section(db: AsyncSession, page: Page, **kwargs) -> Section:
    section = Section(
        page_id=page.id,
        title=kwargs.get("title", "Section Title"),
        content=kwargs.get("content", "<p>Section content.</p>"),
        section_type=kwargs.get("section_type", "text"),
        sort_order=kwargs.get("sort_order", 0),
        is_visible=kwargs.get("is_visible", True),
    )
    db.add(section)
    await db.flush()
    return section


async def _create_media(db: AsyncSession, user: User, **kwargs) -> MediaAsset:
    asset = MediaAsset(
        filename=kwargs.get("filename", f"file-{uuid.uuid4().hex[:8]}.jpg"),
        original_filename=kwargs.get("original_filename", "original.jpg"),
        file_path=kwargs.get("file_path", f"/uploads/{uuid.uuid4().hex}.jpg"),
        file_type=kwargs.get("file_type", "image"),
        file_size=kwargs.get("file_size", 102400),
        mime_type=kwargs.get("mime_type", "image/jpeg"),
        alt_text=kwargs.get("alt_text", "Test image"),
        folder=kwargs.get("folder", "general"),
        uploaded_by=user.id,
    )
    db.add(asset)
    await db.flush()
    return asset


async def _create_theme(db: AsyncSession, **kwargs) -> ThemeConfig:
    theme = ThemeConfig(
        name=kwargs.get("name", f"theme-{uuid.uuid4().hex[:8]}"),
        display_name=kwargs.get("display_name", "Test Theme"),
        primary_color=kwargs.get("primary_color", "#1A73E8"),
        secondary_color=kwargs.get("secondary_color", "#34A853"),
        accent_color=kwargs.get("accent_color", "#FBBC04"),
        background_color=kwargs.get("background_color", "#FFFFFF"),
        text_color=kwargs.get("text_color", "#202124"),
        font_family=kwargs.get("font_family", "Inter"),
        border_radius=kwargs.get("border_radius", "8px"),
        is_active=kwargs.get("is_active", False),
        is_default=kwargs.get("is_default", False),
    )
    db.add(theme)
    await db.flush()
    return theme


def _page_payload(**overrides) -> dict:
    base = {
        "title": f"My Page {uuid.uuid4().hex[:6]}",
        "slug": _unique_slug("my-page"),
        "content": "<p>Page content.</p>",
        "meta_title": "SEO Title",
        "meta_description": "SEO description",
        "template": "default",
        "is_published": False,
    }
    base.update(overrides)
    return base


def _theme_payload(**overrides) -> dict:
    base = {
        "name": f"theme-{uuid.uuid4().hex[:8]}",
        "display_name": "Brand Theme",
        "primary_color": "#FF5722",
        "secondary_color": "#FF8A65",
        "accent_color": "#FFCCBC",
        "background_color": "#FFFFFF",
        "text_color": "#212121",
        "font_family": "Roboto",
        "border_radius": "4px",
    }
    base.update(overrides)
    return base


@pytest_asyncio.fixture
async def content_manager(db: AsyncSession) -> User:
    user = User(
        email=f"cm-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="Content",
        last_name="Manager",
        role=UserRole.CONTENT_MANAGER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya")
    db.add(profile)
    await db.flush()
    return user


# ===========================================================================
# PAGES — CREATE  (lines 193-214)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_page_content_manager(client: AsyncClient, content_manager: User):
    """Content manager can create a CMS page."""
    headers = auth_headers(content_manager)
    payload = _page_payload()
    resp = await client.post("/api/v1/cms/pages", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == payload["title"]
    assert data["slug"] == payload["slug"]
    assert data["is_published"] is False


@pytest.mark.asyncio
async def test_create_page_duplicate_slug_returns_409(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Creating a page with a duplicate slug returns 409 Conflict."""
    slug = _unique_slug("conflict")
    await _create_page(db, slug=slug)

    headers = auth_headers(admin_user)
    resp = await client.post("/api/v1/cms/pages", json=_page_payload(slug=slug), headers=headers)
    assert resp.status_code == 409
    assert "slug" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_create_page_unauthenticated_returns_401(client: AsyncClient):
    """Unauthenticated page creation returns 401."""
    resp = await client.post("/api/v1/cms/pages", json=_page_payload())
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_page_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot create a CMS page."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/cms/pages", json=_page_payload(), headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_page_with_published_flag(client: AsyncClient, admin_user: User):
    """Creating a page with is_published=True stores it as published."""
    headers = auth_headers(admin_user)
    payload = _page_payload(is_published=True)
    resp = await client.post("/api/v1/cms/pages", json=payload, headers=headers)
    assert resp.status_code == 201
    assert resp.json()["is_published"] is True


# ===========================================================================
# PAGES — LIST  (lines 217-243)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_pages_returns_all(client: AsyncClient, db: AsyncSession):
    """List pages returns all pages including unpublished."""
    await _create_page(db, is_published=False)
    await _create_page(db, is_published=True)

    resp = await client.get("/api/v1/cms/pages")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert "items" in data


@pytest.mark.asyncio
async def test_list_pages_published_only(client: AsyncClient, db: AsyncSession):
    """published_only=true filter returns only published pages."""
    await _create_page(db, is_published=False)
    await _create_page(db, is_published=True)

    resp = await client.get("/api/v1/cms/pages?published_only=true")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["is_published"] is True


@pytest.mark.asyncio
async def test_list_pages_pagination(client: AsyncClient, db: AsyncSession):
    """List pages respects skip and limit parameters."""
    for i in range(5):
        await _create_page(db, title=f"Paged Page {i}")

    resp = await client.get("/api/v1/cms/pages?skip=0&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


@pytest.mark.asyncio
async def test_list_pages_is_public(client: AsyncClient, db: AsyncSession):
    """Listing pages is publicly accessible (no auth required)."""
    await _create_page(db)
    resp = await client.get("/api/v1/cms/pages")
    assert resp.status_code == 200


# ===========================================================================
# PAGES — GET BY ID  (lines 246-262)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_page_by_id_success(client: AsyncClient, db: AsyncSession):
    """GET /cms/pages/{id} returns the correct page."""
    page = await _create_page(db, title="Unique Title For ID Test")
    resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(page.id)
    assert data["title"] == "Unique Title For ID Test"


@pytest.mark.asyncio
async def test_get_page_by_id_not_found(client: AsyncClient):
    """GET /cms/pages/{id} for non-existent page returns 404."""
    resp = await client.get(f"/api/v1/cms/pages/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Page not found"


# ===========================================================================
# PAGES — GET BY SLUG  (lines 265-281)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_page_by_slug_success(client: AsyncClient, db: AsyncSession):
    """GET /cms/pages/slug/{slug} returns matching page."""
    slug = _unique_slug("about-us")
    page = await _create_page(db, slug=slug)

    resp = await client.get(f"/api/v1/cms/pages/slug/{slug}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["slug"] == slug
    assert data["id"] == str(page.id)


@pytest.mark.asyncio
async def test_get_page_by_slug_not_found(client: AsyncClient):
    """GET /cms/pages/slug/{slug} for non-existent slug returns 404."""
    resp = await client.get("/api/v1/cms/pages/slug/this-slug-does-not-exist-xyz123")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Page not found"


# ===========================================================================
# PAGES — UPDATE  (lines 284-309)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_page_title_and_content(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update page title and content."""
    page = await _create_page(db, title="Old Title", content="Old content")
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"title": "New Title", "content": "<p>New content.</p>"},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "New Title"
    assert data["content"] == "<p>New content.</p>"


@pytest.mark.asyncio
async def test_update_page_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent page returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/pages/{uuid.uuid4()}",
        json={"title": "Updated"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_page_publish(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can publish a previously unpublished page."""
    page = await _create_page(db, is_published=False)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"is_published": True},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_published"] is True


@pytest.mark.asyncio
async def test_update_page_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update a CMS page."""
    page = await _create_page(db)
    headers = auth_headers(test_user)

    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"title": "Hacked"},
        headers=headers,
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_update_page_meta_fields(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager can update SEO meta fields."""
    page = await _create_page(db)
    headers = auth_headers(content_manager)

    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={
            "meta_title": "New SEO Title",
            "meta_description": "New SEO description for search engines.",
        },
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["meta_title"] == "New SEO Title"
    assert data["meta_description"] == "New SEO description for search engines."


# ===========================================================================
# PAGES — DELETE  (lines 312-332)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_page_super_admin_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """SUPER_ADMIN can delete a page."""
    page = await _create_page(db)
    headers = auth_headers(admin_user)

    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 204

    get_resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_page_not_found(client: AsyncClient, admin_user: User):
    """Deleting a non-existent page returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/cms/pages/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_page_content_manager_forbidden(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager (not SUPER_ADMIN) cannot delete a page."""
    page = await _create_page(db)
    headers = auth_headers(content_manager)

    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_delete_page_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot delete a CMS page."""
    page = await _create_page(db)
    headers = auth_headers(test_user)

    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 403


# ===========================================================================
# SECTIONS — CREATE  (lines 336-359)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_section_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can create a section in a page."""
    page = await _create_page(db)
    headers = auth_headers(admin_user)

    resp = await client.post(
        f"/api/v1/cms/pages/{page.id}/sections",
        json={
            "title": "Hero Section",
            "content": "<h1>Welcome</h1>",
            "section_type": "hero",
            "sort_order": 1,
            "is_visible": True,
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Hero Section"
    assert data["section_type"] == "hero"
    assert data["page_id"] == str(page.id)


@pytest.mark.asyncio
async def test_create_section_page_not_found(client: AsyncClient, admin_user: User):
    """Creating a section for a non-existent page returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        f"/api/v1/cms/pages/{uuid.uuid4()}/sections",
        json={"title": "Section", "section_type": "text"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_section_content_manager(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager can create a section."""
    page = await _create_page(db)
    headers = auth_headers(content_manager)

    resp = await client.post(
        f"/api/v1/cms/pages/{page.id}/sections",
        json={"section_type": "text", "content": "Simple text section."},
        headers=headers,
    )
    assert resp.status_code == 201


@pytest.mark.asyncio
async def test_create_section_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot create a section."""
    page = await _create_page(db)
    headers = auth_headers(test_user)

    resp = await client.post(
        f"/api/v1/cms/pages/{page.id}/sections",
        json={"section_type": "text"},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# SECTIONS — UPDATE  (lines 362-387)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_section_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update a section."""
    page = await _create_page(db)
    section = await _create_section(db, page, title="Old Section Title")
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"/api/v1/cms/sections/{section.id}",
        json={"title": "New Section Title", "sort_order": 5},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "New Section Title"
    assert data["sort_order"] == 5


@pytest.mark.asyncio
async def test_update_section_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent section returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/sections/{uuid.uuid4()}",
        json={"title": "Updated"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_section_visibility(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager can hide a section."""
    page = await _create_page(db)
    section = await _create_section(db, page, is_visible=True)
    headers = auth_headers(content_manager)

    resp = await client.put(
        f"/api/v1/cms/sections/{section.id}",
        json={"is_visible": False},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_visible"] is False


@pytest.mark.asyncio
async def test_update_section_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update a section."""
    page = await _create_page(db)
    section = await _create_section(db, page)
    headers = auth_headers(test_user)

    resp = await client.put(
        f"/api/v1/cms/sections/{section.id}",
        json={"title": "Unauthorized"},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# SECTIONS — DELETE  (lines 390-410)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_section_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can delete a section."""
    page = await _create_page(db)
    section = await _create_section(db, page)
    headers = auth_headers(admin_user)

    resp = await client.delete(f"/api/v1/cms/sections/{section.id}", headers=headers)
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_section_not_found(client: AsyncClient, admin_user: User):
    """Deleting a non-existent section returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/cms/sections/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_section_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot delete a section."""
    page = await _create_page(db)
    section = await _create_section(db, page)
    headers = auth_headers(test_user)

    resp = await client.delete(f"/api/v1/cms/sections/{section.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_delete_section_content_manager_success(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager can delete a section."""
    page = await _create_page(db)
    section = await _create_section(db, page)
    headers = auth_headers(content_manager)

    resp = await client.delete(f"/api/v1/cms/sections/{section.id}", headers=headers)
    assert resp.status_code == 204


# ===========================================================================
# MEDIA ASSETS — CREATE  (lines 414-429)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_media_asset_success(client: AsyncClient, test_user: User):
    """Authenticated user can upload a media asset."""
    headers = auth_headers(test_user)
    payload = {
        "filename": "banner.jpg",
        "original_filename": "company_banner.jpg",
        "file_path": "/uploads/2025/banner.jpg",
        "file_type": "image",
        "file_size": 204800,
        "mime_type": "image/jpeg",
        "alt_text": "Company banner",
        "width": 1920,
        "height": 1080,
        "folder": "banners",
    }
    resp = await client.post("/api/v1/cms/media", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["filename"] == "banner.jpg"
    assert data["folder"] == "banners"
    assert data["file_type"] == "image"


@pytest.mark.asyncio
async def test_create_media_asset_unauthenticated(client: AsyncClient):
    """Unauthenticated media upload returns 401."""
    payload = {
        "filename": "image.jpg",
        "original_filename": "image.jpg",
        "file_path": "/uploads/image.jpg",
        "file_type": "image",
        "file_size": 1024,
        "mime_type": "image/jpeg",
        "folder": "general",
    }
    resp = await client.post("/api/v1/cms/media", json=payload)
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_media_asset_stores_uploader(client: AsyncClient, db: AsyncSession, test_user: User):
    """Media asset records the uploading user's ID."""
    headers = auth_headers(test_user)
    payload = {
        "filename": "doc.pdf",
        "original_filename": "document.pdf",
        "file_path": "/uploads/doc.pdf",
        "file_type": "document",
        "file_size": 51200,
        "mime_type": "application/pdf",
        "folder": "documents",
    }
    resp = await client.post("/api/v1/cms/media", json=payload, headers=headers)
    assert resp.status_code == 201
    asset_id = resp.json()["id"]

    result = await db.execute(select(MediaAsset).where(MediaAsset.id == uuid.UUID(asset_id)))
    asset = result.scalars().first()
    assert asset is not None
    assert asset.uploaded_by == test_user.id


# ===========================================================================
# MEDIA ASSETS — LIST  (lines 432-462)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_media_assets_public(client: AsyncClient, db: AsyncSession, test_user: User):
    """Listing media assets is publicly accessible."""
    await _create_media(db, test_user)
    resp = await client.get("/api/v1/cms/media")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data


@pytest.mark.asyncio
async def test_list_media_filter_by_folder(client: AsyncClient, db: AsyncSession, test_user: User):
    """Media list can be filtered by folder."""
    await _create_media(db, test_user, folder="heroes")
    await _create_media(db, test_user, folder="docs")

    resp = await client.get("/api/v1/cms/media?folder=heroes")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["folder"] == "heroes"


@pytest.mark.asyncio
async def test_list_media_filter_by_file_type(client: AsyncClient, db: AsyncSession, test_user: User):
    """Media list can be filtered by file_type."""
    await _create_media(db, test_user, file_type="image", filename="img.jpg")
    await _create_media(db, test_user, file_type="video", filename="vid.mp4")

    resp = await client.get("/api/v1/cms/media?file_type=image")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert "image" in item["file_type"].lower()


@pytest.mark.asyncio
async def test_list_media_pagination(client: AsyncClient, db: AsyncSession, test_user: User):
    """Media list respects limit and skip parameters."""
    for _ in range(5):
        await _create_media(db, test_user)

    resp = await client.get("/api/v1/cms/media?skip=0&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2


# ===========================================================================
# MEDIA ASSETS — GET  (lines 465-481)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_media_asset_success(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /cms/media/{id} returns the correct asset."""
    asset = await _create_media(db, test_user, alt_text="My alt text")

    resp = await client.get(f"/api/v1/cms/media/{asset.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(asset.id)
    assert data["alt_text"] == "My alt text"


@pytest.mark.asyncio
async def test_get_media_asset_not_found(client: AsyncClient):
    """GET /cms/media/{id} for non-existent asset returns 404."""
    resp = await client.get(f"/api/v1/cms/media/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Media asset not found"


# ===========================================================================
# MEDIA ASSETS — DELETE  (lines 484-511)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_media_asset_by_uploader(client: AsyncClient, db: AsyncSession, test_user: User):
    """Asset uploader can delete their own asset."""
    asset = await _create_media(db, test_user)
    headers = auth_headers(test_user)

    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 204

    get_resp = await client.get(f"/api/v1/cms/media/{asset.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_media_asset_not_found(client: AsyncClient, test_user: User):
    """Deleting a non-existent asset returns 404."""
    headers = auth_headers(test_user)
    resp = await client.delete(f"/api/v1/cms/media/{uuid.uuid4()}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_media_asset_forbidden_for_other_user(client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User):
    """Non-owner non-staff user cannot delete another user's asset."""
    asset = await _create_media(db, test_user)
    headers = auth_headers(test_user2)

    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_delete_media_asset_admin_can_delete_any(client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User):
    """Admin (staff) can delete any user's asset."""
    asset = await _create_media(db, test_user)
    headers = auth_headers(admin_user)

    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_media_asset_unauthenticated(client: AsyncClient, db: AsyncSession, test_user: User):
    """Unauthenticated delete returns 401."""
    asset = await _create_media(db, test_user)
    resp = await client.delete(f"/api/v1/cms/media/{asset.id}")
    assert resp.status_code == 401


# ===========================================================================
# THEMES — CREATE  (lines 515-536)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_theme_admin_success(client: AsyncClient, admin_user: User):
    """Admin can create a theme."""
    headers = auth_headers(admin_user)
    payload = _theme_payload()
    resp = await client.post("/api/v1/cms/themes", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["primary_color"] == payload["primary_color"]
    assert data["is_active"] is False


@pytest.mark.asyncio
async def test_create_theme_duplicate_name_returns_409(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Creating a theme with a duplicate name returns 409 Conflict."""
    existing = await _create_theme(db, name="duplicate-theme")
    headers = auth_headers(admin_user)

    resp = await client.post(
        "/api/v1/cms/themes",
        json=_theme_payload(name="duplicate-theme"),
        headers=headers,
    )
    assert resp.status_code == 409
    assert "name" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_create_theme_regular_user_forbidden(client: AsyncClient, test_user: User):
    """Regular user cannot create a theme."""
    headers = auth_headers(test_user)
    resp = await client.post("/api/v1/cms/themes", json=_theme_payload(), headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_theme_content_manager_forbidden(client: AsyncClient, content_manager: User):
    """Content manager (not admin) cannot create a theme."""
    headers = auth_headers(content_manager)
    resp = await client.post("/api/v1/cms/themes", json=_theme_payload(), headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_create_theme_unauthenticated(client: AsyncClient):
    """Unauthenticated theme creation returns 401."""
    resp = await client.post("/api/v1/cms/themes", json=_theme_payload())
    assert resp.status_code == 401


# ===========================================================================
# THEMES — LIST  (lines 539-548)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_themes_public(client: AsyncClient, db: AsyncSession):
    """Listing themes is publicly accessible."""
    await _create_theme(db)
    resp = await client.get("/api/v1/cms/themes")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_list_themes_returns_all(client: AsyncClient, db: AsyncSession):
    """List themes includes all created themes."""
    theme1 = await _create_theme(db, name=f"t1-{uuid.uuid4().hex[:8]}")
    theme2 = await _create_theme(db, name=f"t2-{uuid.uuid4().hex[:8]}")

    resp = await client.get("/api/v1/cms/themes")
    assert resp.status_code == 200
    theme_ids = [t["id"] for t in resp.json()]
    assert str(theme1.id) in theme_ids
    assert str(theme2.id) in theme_ids


# ===========================================================================
# THEMES — GET  (lines 551-567)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_theme_success(client: AsyncClient, db: AsyncSession):
    """GET /cms/themes/{id} returns the correct theme."""
    theme = await _create_theme(db, display_name="Special Theme")

    resp = await client.get(f"/api/v1/cms/themes/{theme.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(theme.id)
    assert data["display_name"] == "Special Theme"


@pytest.mark.asyncio
async def test_get_theme_not_found(client: AsyncClient):
    """GET /cms/themes/{id} for non-existent theme returns 404."""
    resp = await client.get(f"/api/v1/cms/themes/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Theme not found"


# ===========================================================================
# THEMES — UPDATE  (lines 570-595)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_theme_colors(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can update theme colors."""
    theme = await _create_theme(db)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"primary_color": "#000000", "secondary_color": "#FFFFFF"},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["primary_color"] == "#000000"
    assert data["secondary_color"] == "#FFFFFF"


@pytest.mark.asyncio
async def test_update_theme_not_found(client: AsyncClient, admin_user: User):
    """Updating a non-existent theme returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/themes/{uuid.uuid4()}",
        json={"primary_color": "#FF0000"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_theme_custom_css(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can add custom CSS to a theme."""
    theme = await _create_theme(db)
    headers = auth_headers(admin_user)

    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"custom_css": "body { font-size: 16px; }"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["custom_css"] == "body { font-size: 16px; }"


@pytest.mark.asyncio
async def test_update_theme_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot update a theme."""
    theme = await _create_theme(db)
    headers = auth_headers(test_user)

    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"primary_color": "#FF0000"},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# THEMES — ACTIVATE  (lines 598-625)
# ===========================================================================

@pytest.mark.asyncio
async def test_activate_theme_success(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Admin can activate a theme."""
    theme = await _create_theme(db, is_active=False)
    headers = auth_headers(admin_user)

    resp = await client.post(f"/api/v1/cms/themes/{theme.id}/activate", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["message"] == "Theme activated successfully"

    # Verify in DB
    result = await db.execute(select(ThemeConfig).where(ThemeConfig.id == theme.id))
    updated = result.scalars().first()
    assert updated.is_active is True


@pytest.mark.asyncio
async def test_activate_theme_deactivates_others(client: AsyncClient, db: AsyncSession, admin_user: User):
    """Activating a theme deactivates all previously active themes."""
    active_theme = await _create_theme(db, name=f"active-{uuid.uuid4().hex[:8]}", is_active=True)
    new_theme = await _create_theme(db, name=f"new-{uuid.uuid4().hex[:8]}", is_active=False)
    headers = auth_headers(admin_user)

    resp = await client.post(f"/api/v1/cms/themes/{new_theme.id}/activate", headers=headers)
    assert resp.status_code == 200

    # The previously active theme should now be inactive
    result = await db.execute(select(ThemeConfig).where(ThemeConfig.id == active_theme.id))
    # Expire and refresh
    prev = result.scalars().first()
    await db.refresh(prev)
    assert prev.is_active is False


@pytest.mark.asyncio
async def test_activate_theme_not_found(client: AsyncClient, admin_user: User):
    """Activating a non-existent theme returns 404."""
    headers = auth_headers(admin_user)
    resp = await client.post(f"/api/v1/cms/themes/{uuid.uuid4()}/activate", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_activate_theme_regular_user_forbidden(client: AsyncClient, db: AsyncSession, test_user: User):
    """Regular user cannot activate a theme."""
    theme = await _create_theme(db)
    headers = auth_headers(test_user)

    resp = await client.post(f"/api/v1/cms/themes/{theme.id}/activate", headers=headers)
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_activate_theme_content_manager_forbidden(client: AsyncClient, db: AsyncSession, content_manager: User):
    """Content manager cannot activate a theme (admin only)."""
    theme = await _create_theme(db)
    headers = auth_headers(content_manager)

    resp = await client.post(f"/api/v1/cms/themes/{theme.id}/activate", headers=headers)
    assert resp.status_code == 403
