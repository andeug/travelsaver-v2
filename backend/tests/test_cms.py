"""Tests for CMS endpoints: pages CRUD, slug lookup, themes CRUD."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.content import Page, ThemeConfig
from app.models.user import User
from tests.conftest import auth_headers


async def _create_page(db: AsyncSession) -> Page:
    page = Page(
        title=f"About Us-{uuid.uuid4().hex[:6]}",
        slug=f"about-us-{uuid.uuid4().hex[:8]}",
        content="<p>Welcome to TravelSaver.</p>",
        meta_title="About Us",
        meta_description="Learn about TravelSaver.",
        template="default",
        is_published=True,
    )
    db.add(page)
    await db.flush()
    return page


async def _create_theme(db: AsyncSession) -> ThemeConfig:
    theme = ThemeConfig(
        name=f"ocean-{uuid.uuid4().hex[:6]}",
        display_name="Ocean Breeze",
        primary_color="#0077B6",
        secondary_color="#00B4D8",
        accent_color="#90E0EF",
        background_color="#FFFFFF",
        text_color="#333333",
        font_family="Inter",
        border_radius="8px",
    )
    db.add(theme)
    await db.flush()
    return theme


def _page_payload(**overrides) -> dict:
    base = {
        "title": f"Terms of Service-{uuid.uuid4().hex[:6]}",
        "slug": f"terms-of-service-{uuid.uuid4().hex[:8]}",
        "content": "<p>These are the terms.</p>",
        "meta_title": "Terms",
        "meta_description": "Our terms of service.",
        "template": "default",
        "is_published": False,
    }
    base.update(overrides)
    return base


def _theme_payload(**overrides) -> dict:
    base = {
        "name": f"sunset-{uuid.uuid4().hex[:6]}",
        "display_name": "Sunset Glow",
        "primary_color": "#FF6B35",
        "secondary_color": "#F7C59F",
        "accent_color": "#EFEFD0",
        "background_color": "#FFFFFF",
        "text_color": "#1A535C",
        "font_family": "Poppins",
        "border_radius": "12px",
    }
    base.update(overrides)
    return base


# ---- Page endpoints ----


@pytest.mark.asyncio
async def test_create_page_admin(client: AsyncClient, admin_user: User):
    """Admin can create a CMS page."""
    headers = auth_headers(admin_user)
    payload = _page_payload()
    resp = await client.post("/api/v1/cms/pages", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == payload["title"]
    assert data["slug"] == payload["slug"]


@pytest.mark.asyncio
async def test_create_page_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """Regular user cannot create a CMS page (403)."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/cms/pages", json=_page_payload(), headers=headers
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_list_pages(client: AsyncClient, db: AsyncSession):
    """List pages returns paginated results."""
    await _create_page(db)
    resp = await client.get("/api/v1/cms/pages")
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert "items" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_get_page_by_id(client: AsyncClient, db: AsyncSession):
    """GET /cms/pages/{id} returns the correct page."""
    page = await _create_page(db)
    resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == str(page.id)


@pytest.mark.asyncio
async def test_get_page_by_slug(client: AsyncClient, db: AsyncSession):
    """GET /cms/pages/slug/{slug} returns the correct page."""
    page = await _create_page(db)
    resp = await client.get(f"/api/v1/cms/pages/slug/{page.slug}")
    assert resp.status_code == 200
    assert resp.json()["slug"] == page.slug


@pytest.mark.asyncio
async def test_get_page_not_found(client: AsyncClient):
    """GET /cms/pages/{id} for non-existent page returns 404."""
    resp = await client.get(f"/api/v1/cms/pages/{uuid.uuid4()}")
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_page_admin(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin can update a page."""
    page = await _create_page(db)
    headers = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/cms/pages/{page.id}",
        json={"title": "Updated Page Title", "is_published": True},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "Updated Page Title"
    assert data["is_published"] is True


@pytest.mark.asyncio
async def test_delete_page_admin(
    client: AsyncClient, db: AsyncSession, admin_user: User
):
    """Admin (SUPER_ADMIN) can delete a page."""
    page = await _create_page(db)
    headers = auth_headers(admin_user)
    resp = await client.delete(f"/api/v1/cms/pages/{page.id}", headers=headers)
    assert resp.status_code == 204

    # Verify it's gone
    get_resp = await client.get(f"/api/v1/cms/pages/{page.id}")
    assert get_resp.status_code == 404


# ---- Theme endpoints ----


@pytest.mark.asyncio
async def test_list_themes(client: AsyncClient, db: AsyncSession):
    """Listing themes is publicly accessible."""
    await _create_theme(db)
    resp = await client.get("/api/v1/cms/themes")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) >= 1


@pytest.mark.asyncio
async def test_create_theme_admin(client: AsyncClient, admin_user: User):
    """Admin can create a theme."""
    headers = auth_headers(admin_user)
    payload = _theme_payload()
    resp = await client.post("/api/v1/cms/themes", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["name"] == payload["name"]
    assert data["display_name"] == "Sunset Glow"
    assert data["primary_color"] == "#FF6B35"
