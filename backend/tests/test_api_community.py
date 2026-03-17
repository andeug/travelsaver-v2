"""HTTP-level tests for the community API."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.community import Post
from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _seed_post(db: AsyncSession, user: User, **overrides) -> Post:
    defaults = dict(
        user_id=user.id,
        title="Test Post",
        content="This is a test community post.",
        is_approved=True,
    )
    defaults.update(overrides)
    post = Post(**defaults)
    db.add(post)
    await db.flush()
    return post


# ---------------------------------------------------------------------------
# Tests
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_list_posts(client: AsyncClient, db: AsyncSession, test_user: User):
    """GET /community/posts returns paginated list."""
    await _seed_post(db, test_user)
    await db.commit()

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    data = resp.json()
    assert "items" in data
    assert "total" in data
    assert data["total"] >= 1


@pytest.mark.asyncio
async def test_create_post(client: AsyncClient, test_user: User):
    """POST /community/posts creates a new post."""
    headers = auth_headers(test_user)
    payload = {
        "title": "My Travel Story",
        "content": "I visited the Serengeti and it was amazing!",
    }
    resp = await client.post("/api/v1/community/posts", json=payload, headers=headers)
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "My Travel Story"
    assert str(data["user_id"]) == str(test_user.id)


@pytest.mark.asyncio
async def test_like_post(client: AsyncClient, db: AsyncSession, test_user: User):
    """POST /community/posts/{id}/like increments likes_count."""
    post = await _seed_post(db, test_user, likes_count=0)
    await db.commit()

    headers = auth_headers(test_user)
    resp = await client.post(f"/api/v1/community/posts/{post.id}/like", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["likes_count"] >= 1


@pytest.mark.asyncio
async def test_add_comment(client: AsyncClient, db: AsyncSession, test_user: User):
    """POST /community/posts/{id}/comments adds a comment."""
    post = await _seed_post(db, test_user)
    await db.commit()

    headers = auth_headers(test_user)
    payload = {"content": "Great post, thanks for sharing!"}
    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json=payload,
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Great post, thanks for sharing!"
    assert str(data["post_id"]) == str(post.id)


@pytest.mark.asyncio
async def test_moderation_requires_staff(client: AsyncClient, db: AsyncSession, test_user: User):
    """PUT /community/posts/{id}/approve returns 403 for regular users."""
    post = await _seed_post(db, test_user, is_approved=False)
    await db.commit()

    headers = auth_headers(test_user)
    resp = await client.put(f"/api/v1/community/posts/{post.id}/approve", headers=headers)
    assert resp.status_code == 403
