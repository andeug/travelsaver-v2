"""Tests for community endpoints: posts, comments, likes, moderation."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


def _post_payload(**overrides) -> dict:
    base = {
        "title": "Best safari lodges in Mara",
        "content": "Here are my top picks after visiting 12 lodges in Maasai Mara.",
    }
    base.update(overrides)
    return base


# ── Create post ──────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_create_post(client: AsyncClient, test_user: User):
    """POST /community/posts creates a post and returns 201."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/community/posts",
        json=_post_payload(),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Best safari lodges in Mara"
    assert data["user_id"] == str(test_user.id)
    assert data["is_approved"] is True
    assert data["likes_count"] == 0


@pytest.mark.asyncio
async def test_create_post_unauthenticated(client: AsyncClient):
    """POST /community/posts without auth returns 401."""
    resp = await client.post(
        "/api/v1/community/posts", json=_post_payload()
    )
    assert resp.status_code == 401


# ── List posts ───────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_list_posts(client: AsyncClient, test_user: User):
    """GET /community/posts returns paginated posts."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/community/posts",
        json=_post_payload(title="Post A"),
        headers=headers,
    )
    await client.post(
        "/api/v1/community/posts",
        json=_post_payload(title="Post B"),
        headers=headers,
    )

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2


# ── Get single post ─────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_get_post(client: AsyncClient, test_user: User):
    """GET /community/posts/{id} returns the post."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.get(f"/api/v1/community/posts/{post_id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == post_id


@pytest.mark.asyncio
async def test_get_post_not_found(client: AsyncClient):
    """GET /community/posts/{non-existent-id} returns 404."""
    resp = await client.get(f"/api/v1/community/posts/{uuid.uuid4()}")
    assert resp.status_code == 404


# ── Update post ──────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_update_own_post(client: AsyncClient, test_user: User):
    """PUT /community/posts/{id} updates the post when called by the owner."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/community/posts/{post_id}",
        json={"title": "Updated title"},
        headers=headers,
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "Updated title"


@pytest.mark.asyncio
async def test_cannot_update_others_post(
    client: AsyncClient, test_user: User, test_user2: User
):
    """User2 cannot update User1's post (returns 403)."""
    h1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=h1
    )
    post_id = create_resp.json()["id"]

    h2 = auth_headers(test_user2)
    resp = await client.put(
        f"/api/v1/community/posts/{post_id}",
        json={"title": "Hijacked"},
        headers=h2,
    )
    assert resp.status_code == 403


# ── Delete post ──────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_delete_own_post(client: AsyncClient, test_user: User):
    """DELETE /community/posts/{id} removes the post (owner, 204)."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.delete(
        f"/api/v1/community/posts/{post_id}", headers=headers
    )
    assert resp.status_code == 204

    # Confirm deletion
    get_resp = await client.get(f"/api/v1/community/posts/{post_id}")
    assert get_resp.status_code == 404


# ── Like post ────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_like_post(client: AsyncClient, test_user: User):
    """POST /community/posts/{id}/like increments the like count."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/community/posts/{post_id}/like", headers=headers
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["likes_count"] == 1


# ── Comments ─────────────────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_add_comment(client: AsyncClient, test_user: User):
    """POST /community/posts/{id}/comments adds a comment (201)."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.post(
        f"/api/v1/community/posts/{post_id}/comments",
        json={"content": "Great recommendations!"},
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Great recommendations!"
    assert data["post_id"] == post_id


@pytest.mark.asyncio
async def test_list_comments(client: AsyncClient, test_user: User):
    """GET /community/posts/{id}/comments returns comments for the post."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    # Add two comments
    await client.post(
        f"/api/v1/community/posts/{post_id}/comments",
        json={"content": "Comment one"},
        headers=headers,
    )
    await client.post(
        f"/api/v1/community/posts/{post_id}/comments",
        json={"content": "Comment two"},
        headers=headers,
    )

    resp = await client.get(f"/api/v1/community/posts/{post_id}/comments")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 2


# ── Moderation: approve ─────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_approve_post_staff(
    client: AsyncClient, test_user: User, admin_user: User
):
    """PUT /community/posts/{id}/approve succeeds for admin/content-manager."""
    h_user = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=h_user
    )
    post_id = create_resp.json()["id"]

    h_admin = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/community/posts/{post_id}/approve", headers=h_admin
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post approved"


@pytest.mark.asyncio
async def test_approve_post_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """PUT /community/posts/{id}/approve by a regular user returns 403."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/community/posts/{post_id}/approve", headers=headers
    )
    assert resp.status_code == 403


# ── Moderation: feature ─────────────────────────────────────────────────────


@pytest.mark.asyncio
async def test_feature_post_admin(
    client: AsyncClient, test_user: User, admin_user: User
):
    """PUT /community/posts/{id}/feature succeeds for admin."""
    h_user = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=h_user
    )
    post_id = create_resp.json()["id"]

    h_admin = auth_headers(admin_user)
    resp = await client.put(
        f"/api/v1/community/posts/{post_id}/feature", headers=h_admin
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post featured"


@pytest.mark.asyncio
async def test_feature_post_regular_user_forbidden(
    client: AsyncClient, test_user: User
):
    """PUT /community/posts/{id}/feature by a regular user returns 403."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/community/posts", json=_post_payload(), headers=headers
    )
    post_id = create_resp.json()["id"]

    resp = await client.put(
        f"/api/v1/community/posts/{post_id}/feature", headers=headers
    )
    assert resp.status_code == 403
