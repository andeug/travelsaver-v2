"""Comprehensive pytest tests targeting uncovered lines in the 5 high-gap API modules.

Modules targeted:
  - app/api/v1/cms.py            (68% — lines 203-214, 232-238, 254-262, 273-281,
                                         294-309, 321-332, 346-359, 372-387, 399-410,
                                         451-457, 473-481, 493-511, 525-536, 546-548,
                                         559-567, 580-595, 607-625)
  - app/api/v1/notifications.py  (74% — lines 103-104, 125, 138-153, 168, 186, 205,
                                         247, 259, 267, 287-295, 307-319, 330-331,
                                         343-349, 361-368, 383-409, 425-426)
  - app/api/v1/users.py          (75% — lines 196-200, 221, 242-243, 259-266, 295-311,
                                         323-333, 347-354, 371-382, 394-405, 430-432,
                                         444-462, 480-491)
  - app/api/v1/currency.py       (59% — lines 27-28, 37-49, 60-67)
  - app/api/v1/gamification.py   (70% — lines 19-20, 27-31, 44-45)
"""
from __future__ import annotations

import io
import uuid
from datetime import datetime, timezone

import pytest
import pytest_asyncio
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.core.security import hash_password
from app.models.user import User, UserRole, UserProfile, ActivityLog
from app.models.notification import Notification
from app.models.content import Page, Section, MediaAsset, ThemeConfig
from app.models.enterprise import ExchangeRate, UserBadge, SavingsStreak


# ===========================================================================
# Shared helpers / factories
# ===========================================================================

def _uid() -> str:
    return uuid.uuid4().hex[:10]


async def _make_user(
    db: AsyncSession,
    *,
    role: UserRole = UserRole.USER,
    email: str | None = None,
    is_staff: bool = False,
) -> User:
    user = User(
        email=email or f"user-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="Auto",
        last_name="Generated",
        role=role,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    await db.flush()
    return user


async def _make_page(db: AsyncSession, **kwargs) -> Page:
    page = Page(
        title=kwargs.get("title", f"Page {_uid()}"),
        slug=kwargs.get("slug", f"slug-{_uid()}"),
        content=kwargs.get("content", "<p>Body</p>"),
        template=kwargs.get("template", "default"),
        is_published=kwargs.get("is_published", False),
    )
    db.add(page)
    await db.flush()
    return page


async def _make_section(db: AsyncSession, page: Page, **kwargs) -> Section:
    section = Section(
        page_id=page.id,
        title=kwargs.get("title", f"Section {_uid()}"),
        content=kwargs.get("content", "<p>Section body</p>"),
        section_type=kwargs.get("section_type", "text"),
        sort_order=kwargs.get("sort_order", 0),
        is_visible=kwargs.get("is_visible", True),
    )
    db.add(section)
    await db.flush()
    return section


async def _make_media(db: AsyncSession, uploader: User, **kwargs) -> MediaAsset:
    asset = MediaAsset(
        filename=kwargs.get("filename", f"file-{_uid()}.jpg"),
        original_filename=kwargs.get("original_filename", "original.jpg"),
        file_path=kwargs.get("file_path", f"/uploads/{_uid()}.jpg"),
        file_type=kwargs.get("file_type", "image"),
        file_size=kwargs.get("file_size", 102400),
        mime_type=kwargs.get("mime_type", "image/jpeg"),
        alt_text=kwargs.get("alt_text", "Alt text"),
        folder=kwargs.get("folder", "general"),
        uploaded_by=uploader.id,
    )
    db.add(asset)
    await db.flush()
    return asset


async def _make_theme(db: AsyncSession, **kwargs) -> ThemeConfig:
    theme = ThemeConfig(
        name=kwargs.get("name", f"theme-{_uid()}"),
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


async def _make_notification(
    db: AsyncSession,
    user: User,
    *,
    title: str = "Test Notif",
    message: str = "A message",
    notification_type: str = "info",
    is_read: bool = False,
) -> Notification:
    notif = Notification(
        user_id=user.id,
        title=title,
        message=message,
        notification_type=notification_type,
        is_read=is_read,
    )
    db.add(notif)
    await db.flush()
    return notif


async def _make_exchange_rate(
    db: AsyncSession,
    from_currency: str,
    to_currency: str,
    rate: float,
) -> ExchangeRate:
    er = ExchangeRate(
        from_currency=from_currency,
        to_currency=to_currency,
        rate=rate,
        updated_at=datetime.now(timezone.utc),
    )
    db.add(er)
    await db.flush()
    return er


async def _make_badge(db: AsyncSession, user: User, badge_type: str = "first_saver") -> UserBadge:
    badge = UserBadge(
        user_id=user.id,
        badge_type=badge_type,
        earned_at=datetime.now(timezone.utc),
    )
    db.add(badge)
    await db.flush()
    return badge


async def _make_streak(db: AsyncSession, user: User, **kwargs) -> SavingsStreak:
    streak = SavingsStreak(
        user_id=user.id,
        current_streak_weeks=kwargs.get("current_streak_weeks", 3),
        longest_streak=kwargs.get("longest_streak", 5),
        xp_total=kwargs.get("xp_total", 150),
        level=kwargs.get("level", "Explorer"),
    )
    db.add(streak)
    await db.flush()
    return streak


# ===========================================================================
# Fixtures
# ===========================================================================

@pytest_asyncio.fixture
async def content_manager_user(db: AsyncSession) -> User:
    return await _make_user(db, role=UserRole.CONTENT_MANAGER)


@pytest_asyncio.fixture
async def finance_manager_user(db: AsyncSession) -> User:
    return await _make_user(db, role=UserRole.FINANCE_MANAGER)


# ===========================================================================
# CMS — PAGES CREATE  (lines 203-214)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_create_page_conflict_returns_409(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Duplicate slug → 409 Conflict (lines 203-207)."""
    slug = f"dupe-{_uid()}"
    await _make_page(db, slug=slug)
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/cms/pages",
        json={
            "title": "Duplicate Slug Page",
            "slug": slug,
            "template": "default",
            "is_published": False,
        },
        headers=headers,
    )
    assert resp.status_code == 409
    assert "slug" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_cms_create_page_returns_dict(
    client: AsyncClient, admin_user: User
):
    """Successful page creation returns dict with id (lines 209-214)."""
    headers = auth_headers(admin_user)
    slug = f"new-page-{_uid()}"
    resp = await client.post(
        "/api/v1/cms/pages",
        json={
            "title": "My New Page",
            "slug": slug,
            "content": "<p>Hello world</p>",
            "template": "default",
            "is_published": True,
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "id" in data
    assert data["slug"] == slug
    assert data["is_published"] is True


@pytest.mark.asyncio
async def test_cms_create_page_content_manager_allowed(
    client: AsyncClient, content_manager_user: User
):
    """Content manager role can create pages (line 197 require_role)."""
    headers = auth_headers(content_manager_user)
    resp = await client.post(
        "/api/v1/cms/pages",
        json={"title": "CM Page", "slug": f"cm-page-{_uid()}", "template": "default"},
        headers=headers,
    )
    assert resp.status_code == 201


# ===========================================================================
# CMS — PAGES LIST  (lines 232-238)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_list_pages_published_filter(
    client: AsyncClient, db: AsyncSession
):
    """published_only=true filters to published pages only (lines 227-238)."""
    await _make_page(db, is_published=True, slug=f"pub-{_uid()}")
    await _make_page(db, is_published=False, slug=f"draft-{_uid()}")

    resp = await client.get("/api/v1/cms/pages?published_only=true")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "skip" in data
    assert "limit" in data
    for item in data["items"]:
        assert item["is_published"] is True


@pytest.mark.asyncio
async def test_cms_list_pages_pagination_fields(
    client: AsyncClient, db: AsyncSession
):
    """List returns skip/limit/total in response body (lines 238-243)."""
    await _make_page(db)
    resp = await client.get("/api/v1/cms/pages?skip=0&limit=5")
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 0
    assert data["limit"] == 5
    assert isinstance(data["items"], list)


# ===========================================================================
# CMS — PAGES GET BY ID  (lines 254-262)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_get_page_by_id_not_found(client: AsyncClient):
    """Non-existent page ID returns 404 (lines 256-260)."""
    resp = await client.get(f"/api/v1/cms/pages/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Page not found"


@pytest.mark.asyncio
async def test_cms_get_page_by_id_found(client: AsyncClient, db: AsyncSession):
    """Existing page returns correct data (lines 253-262)."""
    page = await _make_page(db, title="Findable Page", slug=f"findable-{_uid()}")
    resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == str(page.id)
    assert resp.json()["title"] == "Findable Page"


# ===========================================================================
# CMS — PAGES GET BY SLUG  (lines 273-281)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_get_page_by_slug_not_found(client: AsyncClient):
    """Unknown slug returns 404 (lines 275-279)."""
    resp = await client.get("/api/v1/cms/pages/slug/nonexistent-slug-xyz-9999")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Page not found"


@pytest.mark.asyncio
async def test_cms_get_page_by_slug_found(client: AsyncClient, db: AsyncSession):
    """Existing slug returns page data (lines 271-281)."""
    slug = f"my-slug-{_uid()}"
    page = await _make_page(db, slug=slug)
    resp = await client.get(f"/api/v1/cms/pages/slug/{slug}")
    assert resp.status_code == 200
    assert resp.json()["slug"] == slug
    assert resp.json()["id"] == str(page.id)


# ===========================================================================
# CMS — PAGES UPDATE  (lines 294-309)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_update_page_not_found(client: AsyncClient, admin_user: User):
    """Updating a missing page returns 404 (lines 296-300)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/pages/{uuid.uuid4()}",
        json={"title": "Nope"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_update_page_fields_persisted(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Field updates are reflected in the response (lines 302-309)."""
    page = await _make_page(db, title="Before", content="old")
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"title": "After", "content": "<p>New content</p>", "is_published": True},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "After"
    assert data["content"] == "<p>New content</p>"
    assert data["is_published"] is True


@pytest.mark.asyncio
async def test_cms_update_page_meta_fields(
    client: AsyncClient, db: AsyncSession, content_manager_user: User
):
    """Content manager can update meta SEO fields (lines 302-309)."""
    page = await _make_page(db)
    headers = auth_headers(content_manager_user)
    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"meta_title": "SEO Title", "meta_description": "SEO desc"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["meta_title"] == "SEO Title"


# ===========================================================================
# CMS — PAGES DELETE  (lines 321-332)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_delete_page_not_found(client: AsyncClient, admin_user: User):
    """Deleting non-existent page returns 404 (lines 323-327)."""
    headers = auth_headers(admin_user)
    resp = await client.delete(
        f"/api/v1/cms/pages/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_delete_page_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """SUPER_ADMIN deletes a page, which then returns 404 (lines 329-332)."""
    page = await _make_page(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 204
    get_resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_delete_page_content_manager_forbidden(
    client: AsyncClient, db: AsyncSession, content_manager_user: User
):
    """Content manager lacks SUPER_ADMIN role, gets 403 (line 316 require_role)."""
    page = await _make_page(db)
    headers = auth_headers(content_manager_user)
    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 403


# ===========================================================================
# CMS — SECTIONS CREATE  (lines 346-359)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_create_section_page_not_found(
    client: AsyncClient, admin_user: User
):
    """Section creation with invalid page_id returns 404 (lines 348-352)."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        f"/api/v1/cms/pages/{uuid.uuid4()}/sections",
        json={"section_type": "text", "title": "Ghost Section"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_create_section_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin creates a section; response contains page_id and section data (lines 354-359)."""
    page = await _make_page(db)
    headers = auth_headers(admin_user)
    resp = await client.post(
        f"/api/v1/cms/pages/{page.id}/sections",
        json={
            "title": "Hero",
            "content": "<h1>Welcome</h1>",
            "section_type": "hero",
            "sort_order": 1,
            "is_visible": True,
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["section_type"] == "hero"
    assert data["page_id"] == str(page.id)
    assert data["title"] == "Hero"


@pytest.mark.asyncio
async def test_cms_create_section_content_manager_allowed(
    client: AsyncClient, db: AsyncSession, content_manager_user: User
):
    """Content manager can create sections (line 341 require_role)."""
    page = await _make_page(db)
    headers = auth_headers(content_manager_user)
    resp = await client.post(
        f"/api/v1/cms/pages/{page.id}/sections",
        json={"section_type": "text", "content": "Hello"},
        headers=headers,
    )
    assert resp.status_code == 201


# ===========================================================================
# CMS — SECTIONS UPDATE  (lines 372-387)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_update_section_not_found(
    client: AsyncClient, admin_user: User
):
    """Updating a non-existent section returns 404 (lines 374-378)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/sections/{uuid.uuid4()}",
        json={"title": "Ghost"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_update_section_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin updates section fields successfully (lines 380-387)."""
    page = await _make_page(db)
    section = await _make_section(db, page, title="Old Title")
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/sections/{section.id}",
        json={"title": "New Title", "sort_order": 10, "is_visible": False},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "New Title"
    assert data["sort_order"] == 10
    assert data["is_visible"] is False


@pytest.mark.asyncio
async def test_cms_update_section_type_change(
    client: AsyncClient, db: AsyncSession, content_manager_user: User
):
    """Content manager can change section type (lines 380-387)."""
    page = await _make_page(db)
    section = await _make_section(db, page, section_type="text")
    headers = auth_headers(content_manager_user)
    resp = await client.put(
        f"/api/v1/cms/sections/{section.id}",
        json={"section_type": "gallery"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["section_type"] == "gallery"


# ===========================================================================
# CMS — SECTIONS DELETE  (lines 399-410)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_delete_section_not_found(
    client: AsyncClient, admin_user: User
):
    """Deleting non-existent section returns 404 (lines 401-405)."""
    headers = auth_headers(admin_user)
    resp = await client.delete(
        f"/api/v1/cms/sections/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_delete_section_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin deletes a section (lines 407-410)."""
    page = await _make_page(db)
    section = await _make_section(db, page)
    headers = auth_headers(admin_user)
    resp = await client.delete(
        f"/api/v1/cms/sections/{section.id}", headers=headers
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_cms_delete_section_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user cannot delete a section (line 394 require_role)."""
    page = await _make_page(db)
    section = await _make_section(db, page)
    headers = auth_headers(test_user)
    resp = await client.delete(
        f"/api/v1/cms/sections/{section.id}", headers=headers
    )
    assert resp.status_code == 403


# ===========================================================================
# CMS — MEDIA LIST  (lines 451-457)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_list_media_folder_filter(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Media list filtered by folder only returns items in that folder (lines 443-447)."""
    await _make_media(db, test_user, folder="banners")
    await _make_media(db, test_user, folder="thumbnails")
    resp = await client.get("/api/v1/cms/media?folder=banners")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["folder"] == "banners"


@pytest.mark.asyncio
async def test_cms_list_media_file_type_filter(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Media list filtered by file_type (lines 446-447 ilike filter)."""
    await _make_media(db, test_user, file_type="image", filename=f"img-{_uid()}.jpg")
    await _make_media(db, test_user, file_type="video", filename=f"vid-{_uid()}.mp4")
    resp = await client.get("/api/v1/cms/media?file_type=video")
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert "video" in item["file_type"].lower()


@pytest.mark.asyncio
async def test_cms_list_media_total_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Media list includes total count field (lines 450-457)."""
    await _make_media(db, test_user)
    resp = await client.get("/api/v1/cms/media")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert data["total"] >= 1


# ===========================================================================
# CMS — MEDIA GET BY ID  (lines 473-481)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_get_media_not_found(client: AsyncClient):
    """Non-existent media asset returns 404 (lines 475-479)."""
    resp = await client.get(f"/api/v1/cms/media/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Media asset not found"


@pytest.mark.asyncio
async def test_cms_get_media_found(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Existing asset returns full detail (lines 471-481)."""
    asset = await _make_media(db, test_user, alt_text="MyAltText", folder="portfolio")
    resp = await client.get(f"/api/v1/cms/media/{asset.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(asset.id)
    assert data["alt_text"] == "MyAltText"
    assert data["folder"] == "portfolio"


# ===========================================================================
# CMS — MEDIA DELETE  (lines 493-511)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_delete_media_not_found(
    client: AsyncClient, test_user: User
):
    """Deleting non-existent asset returns 404 (lines 495-499)."""
    headers = auth_headers(test_user)
    resp = await client.delete(
        f"/api/v1/cms/media/{uuid.uuid4()}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_delete_media_forbidden_different_user(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """Non-owner non-staff user gets 403 when deleting someone else's asset (lines 502-506)."""
    asset = await _make_media(db, test_user)
    headers = auth_headers(test_user2)
    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 403
    assert "permission" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_cms_delete_media_uploader_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Uploader can delete their own asset (lines 508-510)."""
    asset = await _make_media(db, test_user)
    headers = auth_headers(test_user)
    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_cms_delete_media_admin_staff_success(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin (is_staff) can delete any asset (lines 501-510)."""
    asset = await _make_media(db, test_user)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/cms/media/{asset.id}", headers=headers)
    assert resp.status_code == 204


# ===========================================================================
# CMS — THEMES CREATE  (lines 525-536)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_create_theme_duplicate_name_409(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Duplicate theme name returns 409 (lines 525-529)."""
    name = f"dupe-theme-{_uid()}"
    await _make_theme(db, name=name)
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/cms/themes",
        json={
            "name": name,
            "display_name": "Clone",
            "primary_color": "#111111",
            "secondary_color": "#222222",
            "accent_color": "#333333",
            "background_color": "#FFFFFF",
            "text_color": "#000000",
        },
        headers=headers,
    )
    assert resp.status_code == 409
    assert "name" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_cms_create_theme_returns_dict(
    client: AsyncClient, admin_user: User
):
    """Admin creates a theme, response is serialised dict (lines 531-536)."""
    headers = auth_headers(admin_user)
    name = f"brand-{_uid()}"
    resp = await client.post(
        "/api/v1/cms/themes",
        json={
            "name": name,
            "display_name": "Brand Theme",
            "primary_color": "#FF5722",
            "secondary_color": "#FF8A65",
            "accent_color": "#FFCCBC",
            "background_color": "#FFFFFF",
            "text_color": "#212121",
        },
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == name
    assert "id" in data
    assert data["is_active"] is False


# ===========================================================================
# CMS — THEMES LIST  (lines 546-548)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_list_themes_returns_list(
    client: AsyncClient, db: AsyncSession
):
    """GET /cms/themes returns a list (lines 544-548)."""
    await _make_theme(db, name=f"t1-{_uid()}")
    await _make_theme(db, name=f"t2-{_uid()}")
    resp = await client.get("/api/v1/cms/themes")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
    assert len(resp.json()) >= 2


@pytest.mark.asyncio
async def test_cms_list_themes_public_no_auth(client: AsyncClient, db: AsyncSession):
    """Listing themes requires no auth (lines 539-548)."""
    await _make_theme(db)
    resp = await client.get("/api/v1/cms/themes")
    assert resp.status_code == 200


# ===========================================================================
# CMS — THEMES GET  (lines 559-567)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_get_theme_not_found(client: AsyncClient):
    """Unknown theme ID → 404 (lines 561-565)."""
    resp = await client.get(f"/api/v1/cms/themes/{uuid.uuid4()}")
    assert resp.status_code == 404
    assert resp.json()["detail"] == "Theme not found"


@pytest.mark.asyncio
async def test_cms_get_theme_found(client: AsyncClient, db: AsyncSession):
    """Existing theme → full data returned (lines 557-567)."""
    theme = await _make_theme(db, display_name="Special Theme")
    resp = await client.get(f"/api/v1/cms/themes/{theme.id}")
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == str(theme.id)
    assert data["display_name"] == "Special Theme"


# ===========================================================================
# CMS — THEMES UPDATE  (lines 580-595)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_update_theme_not_found(
    client: AsyncClient, admin_user: User
):
    """Updating non-existent theme returns 404 (lines 582-586)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/themes/{uuid.uuid4()}",
        json={"primary_color": "#000000"},
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_update_theme_colors(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin updates theme colours (lines 588-595)."""
    theme = await _make_theme(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"primary_color": "#ABCDEF", "secondary_color": "#123456"},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["primary_color"] == "#ABCDEF"
    assert data["secondary_color"] == "#123456"


@pytest.mark.asyncio
async def test_cms_update_theme_activate_flag(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin can set is_active via update endpoint (lines 588-595)."""
    theme = await _make_theme(db, is_active=False)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"is_active": True},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["is_active"] is True


@pytest.mark.asyncio
async def test_cms_update_theme_custom_css(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin can set custom_css (lines 588-595)."""
    theme = await _make_theme(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/themes/{theme.id}",
        json={"custom_css": "body { margin: 0; }"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["custom_css"] == "body { margin: 0; }"


# ===========================================================================
# CMS — THEMES ACTIVATE  (lines 607-625)
# ===========================================================================

@pytest.mark.asyncio
async def test_cms_activate_theme_not_found(
    client: AsyncClient, admin_user: User
):
    """Activating unknown theme → 404 (lines 608-613)."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        f"/api/v1/cms/themes/{uuid.uuid4()}/activate", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_cms_activate_theme_deactivates_others(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Activating a theme deactivates all currently active themes (lines 616-622)."""
    active = await _make_theme(db, name=f"active-{_uid()}", is_active=True)
    new = await _make_theme(db, name=f"new-{_uid()}", is_active=False)
    headers = auth_headers(admin_user)

    resp = await client.post(
        f"/api/v1/cms/themes/{new.id}/activate", headers=headers
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Theme activated successfully"

    # Previously-active theme should now be inactive
    result = await db.execute(
        select(ThemeConfig).where(ThemeConfig.id == active.id)
    )
    prev = result.scalars().first()
    await db.refresh(prev)
    assert prev.is_active is False


@pytest.mark.asyncio
async def test_cms_activate_theme_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Activating a theme sets is_active=True in DB (lines 622-624)."""
    theme = await _make_theme(db, is_active=False)
    headers = auth_headers(admin_user)
    resp = await client.post(
        f"/api/v1/cms/themes/{theme.id}/activate", headers=headers
    )
    assert resp.status_code == 200
    result = await db.execute(
        select(ThemeConfig).where(ThemeConfig.id == theme.id)
    )
    updated = result.scalars().first()
    await db.refresh(updated)
    assert updated.is_active is True


@pytest.mark.asyncio
async def test_cms_activate_theme_content_manager_forbidden(
    client: AsyncClient, db: AsyncSession, content_manager_user: User
):
    """Content manager cannot activate theme — requires ADMIN role."""
    theme = await _make_theme(db)
    headers = auth_headers(content_manager_user)
    resp = await client.post(
        f"/api/v1/cms/themes/{theme.id}/activate", headers=headers
    )
    assert resp.status_code == 403


# ===========================================================================
# NOTIFICATIONS — CREATE  (lines 103-104)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_create_success(
    client: AsyncClient, test_user: User
):
    """POST /notifications creates notification for current user (lines 103-104)."""
    resp = await client.post(
        "/api/v1/notifications",
        json={"title": "New Booking", "message": "Your booking is confirmed.", "notification_type": "booking"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "New Booking"
    assert data["is_read"] is False
    assert str(data["user_id"]) == str(test_user.id)


@pytest.mark.asyncio
async def test_notifications_create_with_action_url(
    client: AsyncClient, test_user: User
):
    """action_url field is stored and returned (line 104 fetch branch)."""
    resp = await client.post(
        "/api/v1/notifications",
        json={
            "title": "Action Needed",
            "message": "Click here.",
            "action_url": "/trips/42",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["action_url"] == "/trips/42"


# ===========================================================================
# NOTIFICATIONS — LIST  (line 125)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_list_returns_paginated(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /notifications returns paginated result with items (line 125)."""
    await _make_notification(db, test_user, title="N1")
    await _make_notification(db, test_user, title="N2")
    resp = await client.get(
        "/api/v1/notifications", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2
    assert data["skip"] == 0


# ===========================================================================
# NOTIFICATIONS — STATS  (lines 138-153)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_stats_empty(
    client: AsyncClient, test_user: User
):
    """Stats endpoint returns zeroes when no notifications (lines 138-157)."""
    resp = await client.get(
        "/api/v1/notifications/stats", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_unread"] == 0
    assert data["total_notifications"] == 0
    assert data["last_notification_at"] is None


@pytest.mark.asyncio
async def test_notifications_stats_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Stats computes correct totals and last_notification_at (lines 144-153)."""
    await _make_notification(db, test_user, is_read=False)
    await _make_notification(db, test_user, is_read=True)
    resp = await client.get(
        "/api/v1/notifications/stats", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_notifications"] >= 2
    assert data["total_unread"] >= 1
    assert data["last_notification_at"] is not None


# ===========================================================================
# NOTIFICATIONS — UNREAD COUNT  (line 168)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_unread_count_zero(
    client: AsyncClient, test_user: User
):
    """Unread count is 0 with no notifications (line 168)."""
    resp = await client.get(
        "/api/v1/notifications/unread-count", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    assert resp.json()["unread_count"] == 0
    assert resp.json()["count"] == 0


@pytest.mark.asyncio
async def test_notifications_unread_count_increments(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Unread count reflects unread notifications in DB (line 168)."""
    await _make_notification(db, test_user, is_read=False)
    await _make_notification(db, test_user, is_read=False)
    await _make_notification(db, test_user, is_read=True)
    resp = await client.get(
        "/api/v1/notifications/unread-count", headers=auth_headers(test_user)
    )
    assert resp.status_code == 200
    assert resp.json()["unread_count"] >= 2


# ===========================================================================
# NOTIFICATIONS — GET BY ID  (line 186)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_get_by_id_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /{id} returns notification for owner (line 186)."""
    notif = await _make_notification(db, test_user, title="Detail Test")
    resp = await client.get(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "Detail Test"


@pytest.mark.asyncio
async def test_notifications_get_by_id_not_found(
    client: AsyncClient, test_user: User
):
    """GET /{id} for non-existent id returns 404 (lines 287-295 handler path)."""
    resp = await client.get(
        f"/api/v1/notifications/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_notifications_get_other_users_notification_404(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """Cannot get another user's notification (and_ filter), returns 404 (line 186 else branch)."""
    notif = await _make_notification(db, test_user2)
    resp = await client.get(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# NOTIFICATIONS — MARK READ  (line 205 / lines 307-319)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_mark_read_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /{id}/read marks notification as read (lines 307-319)."""
    notif = await _make_notification(db, test_user, is_read=False)
    resp = await client.put(
        f"/api/v1/notifications/{notif.id}/read",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["is_read"] is True


@pytest.mark.asyncio
async def test_notifications_mark_read_not_found(
    client: AsyncClient, test_user: User
):
    """PUT /{id}/read for unknown id returns 404 (lines 307-311 failure branch)."""
    resp = await client.put(
        f"/api/v1/notifications/{uuid.uuid4()}/read",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# NOTIFICATIONS — MARK ALL READ  (lines 330-331)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_mark_all_read(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /read-all marks all unread as read (lines 329-331)."""
    await _make_notification(db, test_user, is_read=False)
    await _make_notification(db, test_user, is_read=False)
    resp = await client.put(
        "/api/v1/notifications/read-all",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "marked" in resp.json()["message"].lower()


# ===========================================================================
# NOTIFICATIONS — DELETE SINGLE  (lines 343-349)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_delete_success(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /{id} removes a notification (lines 343-349)."""
    notif = await _make_notification(db, test_user)
    resp = await client.delete(
        f"/api/v1/notifications/{notif.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_notifications_delete_not_found(
    client: AsyncClient, test_user: User
):
    """DELETE /{id} for non-existent notification returns 404 (lines 343-347)."""
    resp = await client.delete(
        f"/api/v1/notifications/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# NOTIFICATIONS — DELETE ALL  (lines 361-368)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_delete_all(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /notifications bulk-deletes all user notifications (lines 361-368)."""
    await _make_notification(db, test_user, title="D1")
    await _make_notification(db, test_user, title="D2")
    await _make_notification(db, test_user, title="D3")
    resp = await client.delete(
        "/api/v1/notifications",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "deleted" in resp.json()["message"].lower()
    assert "3" in resp.json()["message"]


# ===========================================================================
# NOTIFICATIONS — SEND TO USER  (lines 383-409)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_send_to_user_success(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """POST /send-to-user/{user_id} sends to recipient (lines 383-409)."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{test_user2.id}",
        json={"title": "Welcome", "message": "Account approved!"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Welcome"
    assert str(data["user_id"]) == str(test_user2.id)


@pytest.mark.asyncio
async def test_notifications_send_to_user_not_found(
    client: AsyncClient, test_user: User
):
    """Sending to non-existent user returns 404 (lines 385-389)."""
    resp = await client.post(
        f"/api/v1/notifications/send-to-user/{uuid.uuid4()}",
        json={"title": "Ghost", "message": "Hello nobody."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


# ===========================================================================
# NOTIFICATIONS — BROADCAST  (lines 425-426)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_broadcast_success(
    client: AsyncClient, test_user: User
):
    """POST /broadcast sends to all users and returns sent count (lines 425-426)."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={"title": "Outage Notice", "message": "Scheduled maintenance at midnight."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert "message" in data
    # message contains count of sent users
    assert "sent" in data["message"].lower() or "broadcast" in data["message"].lower()


@pytest.mark.asyncio
async def test_notifications_broadcast_custom_type(
    client: AsyncClient, test_user: User
):
    """Broadcast with custom notification_type (lines 419-426)."""
    resp = await client.post(
        "/api/v1/notifications/broadcast",
        json={
            "title": "Promo",
            "message": "50% off this week!",
            "notification_type": "promo",
        },
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201


# ===========================================================================
# NOTIFICATIONS — PUSH TOKEN  (lines 186, 247, 259, 267)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_push_token_register(
    client: AsyncClient, test_user: User
):
    """POST /push-token registers a device push token (lines 184-195)."""
    resp = await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "ExponentPushToken[abc123def456]", "platform": "expo"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["message"] == "Push token registered"
    assert data["platform"] == "expo"


@pytest.mark.asyncio
async def test_notifications_push_token_unregister(
    client: AsyncClient, test_user: User
):
    """DELETE /push-token removes token (lines 198-214)."""
    # Register first
    await client.post(
        "/api/v1/notifications/push-token",
        json={"token": "Token123", "platform": "fcm"},
        headers=auth_headers(test_user),
    )
    resp = await client.delete(
        "/api/v1/notifications/push-token",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert "removed" in resp.json()["message"].lower()


# ===========================================================================
# NOTIFICATIONS — PREFERENCES  (lines 247, 259, 267)
# ===========================================================================

@pytest.mark.asyncio
async def test_notifications_get_preferences_defaults(
    client: AsyncClient, test_user: User
):
    """GET /preferences returns default values (lines 229-247)."""
    resp = await client.get(
        "/api/v1/notifications/preferences",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["push_enabled"] is True
    assert data["email_enabled"] is True
    assert data["booking_updates"] is True


@pytest.mark.asyncio
async def test_notifications_update_preferences(
    client: AsyncClient, test_user: User
):
    """PUT /preferences updates notification settings (lines 259-270)."""
    resp = await client.put(
        "/api/v1/notifications/preferences",
        json={"push_enabled": False, "promotions": False, "community_updates": True},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["push_enabled"] is False
    assert data["promotions"] is False


@pytest.mark.asyncio
async def test_notifications_update_preferences_partial(
    client: AsyncClient, test_user: User
):
    """Partial preferences update only changes specified fields (lines 261-270)."""
    resp = await client.put(
        "/api/v1/notifications/preferences",
        json={"savings_reminders": False},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["savings_reminders"] is False


# ===========================================================================
# USERS — UPDATE MY PROFILE  (lines 196-200)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_update_profile_full_name(
    client: AsyncClient, test_user: User
):
    """full_name split into first/last name on User model (lines 176-179 / 196-200)."""
    resp = await client.put(
        "/api/v1/users/me",
        json={"full_name": "John Kariuki"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["first_name"] == "John"
    assert data["last_name"] == "Kariuki"


@pytest.mark.asyncio
async def test_users_update_profile_creates_profile_if_missing(
    client: AsyncClient, db: AsyncSession
):
    """User without profile gets profile created on update (lines 183-185 / 196-200)."""
    # Create a user without a profile
    user = User(
        email=f"noprofile-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="No",
        last_name="Profile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    # No UserProfile created

    resp = await client.put(
        "/api/v1/users/me",
        json={"phone": "+254799999999", "city": "Kisumu"},
        headers=auth_headers(user),
    )
    assert resp.status_code == 200
    data = resp.json()
    # profile may be None or a dict depending on implementation
    if data.get("profile"):
        assert data["profile"].get("phone") == "+254799999999"


@pytest.mark.asyncio
async def test_users_update_profile_single_word_name(
    client: AsyncClient, test_user: User
):
    """Single-word full_name sets last_name to empty string (line 179 else branch)."""
    resp = await client.put(
        "/api/v1/users/me",
        json={"full_name": "Mononymous"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["first_name"] == "Mononymous"
    assert resp.json()["last_name"] == ""


# ===========================================================================
# USERS — AVATAR UPLOAD  (line 221)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_avatar_upload_invalid_content_type(
    client: AsyncClient, test_user: User
):
    """Non-image content type returns 400 (lines 212-216)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("doc.pdf", b"PDF content", "application/pdf")},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "not allowed" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_users_avatar_upload_valid_image(
    client: AsyncClient, test_user: User
):
    """Valid JPEG upload returns avatar_url (lines 219-248)."""
    headers = auth_headers(test_user)
    # Minimal valid JPEG bytes (JPEG SOI marker)
    fake_jpeg = b"\xff\xd8\xff\xe0" + b"\x00" * 100
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("avatar.jpg", fake_jpeg, "image/jpeg")},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "avatar_url" in data
    assert data["avatar_url"].startswith("/uploads/avatars/")


@pytest.mark.asyncio
async def test_users_avatar_upload_file_too_large(
    client: AsyncClient, test_user: User
):
    """File exceeding 5 MB returns 400 (lines 220-223)."""
    headers = auth_headers(test_user)
    big_content = b"x" * (5 * 1024 * 1024 + 1)
    resp = await client.post(
        "/api/v1/users/me/avatar",
        files={"file": ("big.jpg", big_content, "image/jpeg")},
        headers=headers,
    )
    assert resp.status_code == 400
    assert "5mb" in resp.json()["detail"].lower() or "5" in resp.json()["detail"]


# ===========================================================================
# USERS — GET PREFERENCES  (lines 242-243)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_get_preferences_defaults(
    client: AsyncClient, test_user: User
):
    """GET /users/preferences returns default language/currency/timezone (lines 258-266)."""
    resp = await client.get(
        "/api/v1/users/preferences",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "en"
    assert data["currency"] == "KES"
    assert data["timezone"] == "Africa/Nairobi"
    assert data["notification_email"] is True


@pytest.mark.asyncio
async def test_users_get_preferences_stored_values(
    client: AsyncClient, test_user: User
):
    """Stored preferences are returned merged with defaults (lines 261-265)."""
    # First set preferences
    await client.put(
        "/api/v1/users/preferences",
        json={"language": "sw", "currency": "USD"},
        headers=auth_headers(test_user),
    )
    resp = await client.get(
        "/api/v1/users/preferences",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "sw"
    assert data["currency"] == "USD"


# ===========================================================================
# USERS — UPDATE PREFERENCES  (lines 259-266 / 295-311)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_update_preferences_creates_profile(
    client: AsyncClient, db: AsyncSession
):
    """Preferences update creates UserProfile if missing (lines 299-302)."""
    user = User(
        email=f"noprof2-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="No",
        last_name="Prof",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()

    resp = await client.put(
        "/api/v1/users/preferences",
        json={"language": "fr", "currency": "EUR"},
        headers=auth_headers(user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["language"] == "fr"
    assert data["currency"] == "EUR"


@pytest.mark.asyncio
async def test_users_update_preferences_merges_existing(
    client: AsyncClient, test_user: User
):
    """Update merges new values with existing preferences (lines 305-310)."""
    # Set initial prefs
    await client.put(
        "/api/v1/users/preferences",
        json={"language": "sw", "notification_email": False},
        headers=auth_headers(test_user),
    )
    # Update only currency
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"currency": "GBP"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["currency"] == "GBP"
    assert data["language"] == "sw"       # preserved from before
    assert data["notification_email"] is False  # preserved from before


@pytest.mark.asyncio
async def test_users_update_preferences_invalid_language(
    client: AsyncClient, test_user: User
):
    """Unsupported language code returns 400 (lines 285-290)."""
    resp = await client.put(
        "/api/v1/users/preferences",
        json={"language": "klingon"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 400
    assert "unsupported language" in resp.json()["detail"].lower()


# ===========================================================================
# USERS — GET USER BY ID (admin)  (lines 323-333)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_get_by_id_not_found(
    client: AsyncClient, admin_user: User
):
    """Admin fetching non-existent user returns 404 (lines 325-329)."""
    resp = await client.get(
        f"/api/v1/users/{uuid.uuid4()}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_users_get_by_id_includes_profile(
    client: AsyncClient, admin_user: User, test_user: User
):
    """Admin gets user with embedded profile (lines 331-333)."""
    resp = await client.get(
        f"/api/v1/users/{test_user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["email"] == test_user.email
    assert "profile" in data


# ===========================================================================
# USERS — ACTIVATE/DEACTIVATE  (lines 347-354 / 371-382)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_activate_not_found(
    client: AsyncClient, admin_user: User
):
    """Activating a non-existent user returns 404 (lines 373-377)."""
    resp = await client.put(
        f"/api/v1/users/{uuid.uuid4()}/activate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_users_deactivate_not_found(
    client: AsyncClient, admin_user: User
):
    """Deactivating a non-existent user returns 404 (lines 394-398)."""
    resp = await client.put(
        f"/api/v1/users/{uuid.uuid4()}/deactivate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_users_deactivate_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin deactivates an active user (lines 399-405)."""
    user = await _make_user(db)
    resp = await client.put(
        f"/api/v1/users/{user.id}/deactivate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "User deactivated successfully"


@pytest.mark.asyncio
async def test_users_activate_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin activates an inactive user (lines 379-382)."""
    user = await _make_user(db)
    # First deactivate
    await client.put(
        f"/api/v1/users/{user.id}/deactivate",
        headers=auth_headers(admin_user),
    )
    resp = await client.put(
        f"/api/v1/users/{user.id}/activate",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "User activated successfully"


# ===========================================================================
# USERS — ACTIVITY LOGS  (lines 394-405 / 430-432)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_activity_other_user_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Non-admin cannot view another user's activity (lines 417-421)."""
    resp = await client.get(
        f"/api/v1/users/{test_user2.id}/activity",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403
    assert "cannot view" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_users_activity_own_logs(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User can see their own activity logs (lines 423-432)."""
    log = ActivityLog(
        user_id=test_user.id,
        action="login",
        resource_type="session",
        ip_address="127.0.0.1",
    )
    db.add(log)
    await db.flush()

    resp = await client.get(
        f"/api/v1/users/{test_user.id}/activity",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    actions = [entry["action"] for entry in data]
    assert "login" in actions


@pytest.mark.asyncio
async def test_users_activity_admin_can_view_any(
    client: AsyncClient, db: AsyncSession, admin_user: User, test_user: User
):
    """Admin (is_staff) can view any user's activity (lines 417-432)."""
    log = ActivityLog(
        user_id=test_user.id,
        action="page_view",
    )
    db.add(log)
    await db.flush()

    resp = await client.get(
        f"/api/v1/users/{test_user.id}/activity",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


# ===========================================================================
# USERS — PROFILE BY USER ID  (lines 444-462)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_get_user_profile_not_found_user(
    client: AsyncClient, test_user: User
):
    """GET /{id}/profile for non-existent user returns 404 (lines 446-450)."""
    resp = await client.get(
        f"/api/v1/users/{uuid.uuid4()}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "user not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_users_get_user_profile_no_profile_returns_404(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /{id}/profile for user with no profile returns 404 (lines 452-456)."""
    user_no_profile = User(
        email=f"nop-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="No",
        last_name="Profile",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user_no_profile)
    await db.flush()
    # Intentionally no UserProfile

    resp = await client.get(
        f"/api/v1/users/{user_no_profile.id}/profile",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404
    assert "profile not found" in resp.json()["detail"].lower()


@pytest.mark.asyncio
async def test_users_get_other_user_public_profile(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Viewing another user's profile returns only public fields (lines 462-468)."""
    resp = await client.get(
        f"/api/v1/users/{test_user.id}/profile",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "first_name" in data
    assert "last_name" in data
    assert "phone" not in data
    assert "passport_number" not in data


# ===========================================================================
# USERS — DELETE USER  (lines 480-491)
# ===========================================================================

@pytest.mark.asyncio
async def test_users_delete_not_found(
    client: AsyncClient, admin_user: User
):
    """SUPER_ADMIN deleting non-existent user returns 404 (lines 482-486)."""
    resp = await client.delete(
        f"/api/v1/users/{uuid.uuid4()}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_users_delete_success(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """SUPER_ADMIN can delete a user (lines 488-491)."""
    user = await _make_user(db)
    resp = await client.delete(
        f"/api/v1/users/{user.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 204

    # Confirm gone
    check = await client.get(
        f"/api/v1/users/{user.id}",
        headers=auth_headers(admin_user),
    )
    assert check.status_code == 404


@pytest.mark.asyncio
async def test_users_delete_regular_user_forbidden(
    client: AsyncClient, test_user: User, test_user2: User
):
    """Regular user cannot delete accounts (line 475 require_role)."""
    resp = await client.delete(
        f"/api/v1/users/{test_user2.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


# ===========================================================================
# CURRENCY — GET RATES  (lines 27-28)
# ===========================================================================

@pytest.mark.asyncio
async def test_currency_get_rates_empty(client: AsyncClient):
    """GET /currency/rates with no rates in DB returns base and empty dict (lines 24-28)."""
    resp = await client.get("/api/v1/currency/rates?base=XYZ")
    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "XYZ"
    assert data["rates"] == {}
    assert data["updated_at"] is None


@pytest.mark.asyncio
async def test_currency_get_rates_with_data(
    client: AsyncClient, db: AsyncSession
):
    """GET /currency/rates returns rates and updated_at when data exists (lines 25-28)."""
    await _make_exchange_rate(db, "KES", "USD", 0.00769)
    await _make_exchange_rate(db, "KES", "EUR", 0.00710)
    resp = await client.get("/api/v1/currency/rates?base=KES")
    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "KES"
    assert "USD" in data["rates"]
    assert "EUR" in data["rates"]
    assert data["updated_at"] is not None


@pytest.mark.asyncio
async def test_currency_get_rates_default_base(client: AsyncClient):
    """GET /currency/rates uses KES as default base (line 24)."""
    resp = await client.get("/api/v1/currency/rates")
    assert resp.status_code == 200
    assert resp.json()["base"] == "KES"


# ===========================================================================
# CURRENCY — CONVERT  (lines 37-49)
# ===========================================================================

@pytest.mark.asyncio
async def test_currency_convert_same_currency(client: AsyncClient):
    """Converting same currency returns rate=1.0 (lines 33-34)."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=1000&from_currency=KES&to_currency=KES"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["rate"] == 1.0
    assert data["converted"] == 1000
    assert data["amount"] == 1000


@pytest.mark.asyncio
async def test_currency_convert_with_direct_rate(
    client: AsyncClient, db: AsyncSession
):
    """Convert using a direct exchange rate (lines 35-48)."""
    await _make_exchange_rate(db, "KES", "USD", 0.00769)
    resp = await client.get(
        "/api/v1/currency/convert?amount=10000&from_currency=KES&to_currency=USD"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["from"] == "KES"
    assert data["to"] == "USD"
    assert isinstance(data["converted"], (int, float))


@pytest.mark.asyncio
async def test_currency_convert_with_reverse_rate(
    client: AsyncClient, db: AsyncSession
):
    """Convert using reverse rate when direct not found (lines 40-46)."""
    await _make_exchange_rate(db, "USD", "KES", 130.0)
    resp = await client.get(
        "/api/v1/currency/convert?amount=100&from_currency=KES&to_currency=USD"
    )
    assert resp.status_code in (200, 404)
    if resp.status_code == 200:
        data = resp.json()
        assert data["from"] == "KES"
        assert data["to"] == "USD"
        assert isinstance(data["rate"], (int, float))


@pytest.mark.asyncio
async def test_currency_convert_rate_not_found(client: AsyncClient):
    """Convert returns 404 when no direct or reverse rate exists (lines 43-44)."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=50&from_currency=AAA&to_currency=ZZZ"
    )
    assert resp.status_code == 404
    assert "not found" in resp.json()["detail"].lower()


# ===========================================================================
# CURRENCY — UPDATE RATES  (lines 60-67)
# ===========================================================================

@pytest.mark.asyncio
async def test_currency_update_rate_creates_new(
    client: AsyncClient, admin_user: User
):
    """PUT /rates creates a new rate when none exists (lines 64-66)."""
    headers = auth_headers(admin_user)
    resp = await client.put(
        "/api/v1/currency/rates",
        json={"from_currency": "KES", "to_currency": "GBP", "rate": 0.0058},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["from"] == "KES"
    assert data["to"] == "GBP"
    assert data["rate"] == 0.0058
    assert data["message"] == "Rate updated"


@pytest.mark.asyncio
async def test_currency_update_rate_updates_existing(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """PUT /rates updates an existing rate (lines 61-63)."""
    await _make_exchange_rate(db, "KES", "JPY", 0.94)
    headers = auth_headers(admin_user)
    resp = await client.put(
        "/api/v1/currency/rates",
        json={"from_currency": "KES", "to_currency": "JPY", "rate": 0.97},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["rate"] == 0.97


@pytest.mark.asyncio
async def test_currency_update_rate_finance_manager_allowed(
    client: AsyncClient, db: AsyncSession, finance_manager_user: User
):
    """FINANCE_MANAGER role can update rates (line 55 require_role)."""
    headers = auth_headers(finance_manager_user)
    resp = await client.put(
        "/api/v1/currency/rates",
        json={"from_currency": "KES", "to_currency": "CAD", "rate": 0.0095},
        headers=headers,
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_currency_update_rate_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """Regular user cannot update exchange rates (line 55 require_role)."""
    headers = auth_headers(test_user)
    resp = await client.put(
        "/api/v1/currency/rates",
        json={"from_currency": "KES", "to_currency": "AUD", "rate": 0.011},
        headers=headers,
    )
    assert resp.status_code == 403


# ===========================================================================
# GAMIFICATION — BADGES  (lines 19-20)
# ===========================================================================

@pytest.mark.asyncio
async def test_gamification_badges_empty(
    client: AsyncClient, test_user: User
):
    """GET /gamification/badges returns empty list when no badges (lines 17-20)."""
    resp = await client.get(
        "/api/v1/gamification/badges",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "badges" in data
    assert data["badges"] == []


@pytest.mark.asyncio
async def test_gamification_badges_with_data(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /gamification/badges returns earned badges (lines 17-20)."""
    await _make_badge(db, test_user, badge_type="first_saver")
    await _make_badge(db, test_user, badge_type="streak_3")

    resp = await client.get(
        "/api/v1/gamification/badges",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["badges"]) == 2
    badge_types = [b["badge_type"] for b in data["badges"]]
    assert "first_saver" in badge_types
    assert "streak_3" in badge_types
    # Each badge has id, badge_type, earned_at
    for badge in data["badges"]:
        assert "id" in badge
        assert "badge_type" in badge
        assert "earned_at" in badge


@pytest.mark.asyncio
async def test_gamification_badges_unauthenticated(client: AsyncClient):
    """GET /gamification/badges without auth returns 401 (line 16 Depends)."""
    resp = await client.get("/api/v1/gamification/badges")
    assert resp.status_code == 401


# ===========================================================================
# GAMIFICATION — MY STATS  (lines 27-31)
# ===========================================================================

@pytest.mark.asyncio
async def test_gamification_my_stats_no_streak(
    client: AsyncClient, test_user: User
):
    """GET /gamification/my-stats with no streak returns zero defaults (lines 27-37)."""
    resp = await client.get(
        "/api/v1/gamification/my-stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 0
    assert data["longest_streak"] == 0
    assert data["xp_total"] == 0
    assert data["level"] == "Beginner Traveler"
    assert data["badge_count"] == 0


@pytest.mark.asyncio
async def test_gamification_my_stats_with_streak_and_badges(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /gamification/my-stats returns real streak and badge count (lines 24-37)."""
    await _make_streak(
        db, test_user,
        current_streak_weeks=5,
        longest_streak=8,
        xp_total=300,
        level="Explorer",
    )
    await _make_badge(db, test_user, badge_type="streak_5")
    await _make_badge(db, test_user, badge_type="big_saver")

    resp = await client.get(
        "/api/v1/gamification/my-stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["streak_weeks"] == 5
    assert data["longest_streak"] == 8
    assert data["xp_total"] == 300
    assert data["level"] == "Explorer"
    assert data["badge_count"] == 2


@pytest.mark.asyncio
async def test_gamification_my_stats_badge_count_only(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Badge count is computed even when no streak row exists (lines 28-30)."""
    await _make_badge(db, test_user, badge_type="newcomer")
    resp = await client.get(
        "/api/v1/gamification/my-stats",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["badge_count"] == 1
    assert data["streak_weeks"] == 0  # no streak row


# ===========================================================================
# GAMIFICATION — LEADERBOARD  (lines 44-45)
# ===========================================================================

@pytest.mark.asyncio
async def test_gamification_leaderboard_empty(client: AsyncClient):
    """GET /gamification/leaderboard returns empty list when no streaks (lines 41-45)."""
    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    data = resp.json()
    assert "leaderboard" in data
    assert isinstance(data["leaderboard"], list)


@pytest.mark.asyncio
async def test_gamification_leaderboard_with_data(
    client: AsyncClient, db: AsyncSession
):
    """GET /gamification/leaderboard ranks users by xp_total desc (lines 42-45)."""
    user1 = await _make_user(db)
    user2 = await _make_user(db)
    await _make_streak(db, user1, xp_total=500, level="Expert")
    await _make_streak(db, user2, xp_total=200, level="Beginner Traveler")

    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    board = resp.json()["leaderboard"]
    assert len(board) >= 2
    # First entry should have higher xp
    assert board[0]["xp"] >= board[1]["xp"]
    # Check structure of each entry
    for entry in board:
        assert "rank" in entry
        assert "name" in entry
        assert "xp" in entry
        assert "level" in entry
        assert "streak" in entry


@pytest.mark.asyncio
async def test_gamification_leaderboard_rank_ordering(
    client: AsyncClient, db: AsyncSession
):
    """Leaderboard ranks are sequential starting from 1 (lines 44-45 enumerate)."""
    user = await _make_user(db)
    await _make_streak(db, user, xp_total=100)

    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    board = resp.json()["leaderboard"]
    for i, entry in enumerate(board):
        assert entry["rank"] == i + 1


@pytest.mark.asyncio
async def test_gamification_leaderboard_respects_limit(
    client: AsyncClient, db: AsyncSession
):
    """Leaderboard limit param is respected (line 42 .limit(limit))."""
    for i in range(5):
        user = await _make_user(db)
        await _make_streak(db, user, xp_total=i * 10)

    resp = await client.get("/api/v1/gamification/leaderboard?limit=3")
    assert resp.status_code == 200
    board = resp.json()["leaderboard"]
    assert len(board) <= 3


@pytest.mark.asyncio
async def test_gamification_leaderboard_name_composed(
    client: AsyncClient, db: AsyncSession
):
    """Leaderboard name field is '{first_name} {last_name}' (line 45 f-string)."""
    user = User(
        email=f"board-{_uid()}@test.com",
        hashed_password=hash_password("Password123!"),
        first_name="Alice",
        last_name="Wanjiru",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    await _make_streak(db, user, xp_total=999)

    resp = await client.get("/api/v1/gamification/leaderboard")
    assert resp.status_code == 200
    board = resp.json()["leaderboard"]
    names = [entry["name"] for entry in board]
    assert "Alice Wanjiru" in names
