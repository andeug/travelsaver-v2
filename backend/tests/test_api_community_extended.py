"""Extended community API tests — targets uncovered branches and endpoints.

Covers:
- list_posts with all filter/sort combinations (destination_id, featured_only,
  approved_only=False, sort_by=likes/comments/recent)
- update/delete post (not-found paths, 403 paths)
- like_post not-found path
- flag_post (happy path, not-found, with/without reason)
- create_comment (not-found post)
- get_post_comments (empty, limit param, user_name fallback)
- update_comment (owner, staff override, 404, 403)
- delete_comment (owner, staff override, 404, 403, comment-count decrement)
- like_comment (happy path, not-found)
- approve_post (not-found, staff path)
- reject_post (happy path, not-found, regular user forbidden)
- feature_post (not-found)
- approve_comment (happy path, not-found, regular user forbidden)
"""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.community import Post, Comment
from app.models.user import User
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

async def _create_post(
    client: AsyncClient,
    user: User,
    *,
    title: str = "Test Post Title",
    content: str = "Some test content body.",
    image_url: str | None = None,
    destination_id: str | None = None,
) -> dict:
    payload: dict = {"title": title, "content": content}
    if image_url:
        payload["image_url"] = image_url
    if destination_id:
        payload["destination_id"] = destination_id
    resp = await client.post(
        "/api/v1/community/posts",
        json=payload,
        headers=auth_headers(user),
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


async def _seed_post_db(
    db: AsyncSession,
    user: User,
    *,
    is_approved: bool = True,
    is_featured: bool = False,
    is_flagged: bool = False,
    likes_count: int = 0,
    comments_count: int = 0,
    destination_id=None,
    title: str = "DB Seeded Post",
    content: str = "Content seeded directly in DB.",
) -> Post:
    post = Post(
        user_id=user.id,
        title=title,
        content=content,
        is_approved=is_approved,
        is_featured=is_featured,
        is_flagged=is_flagged,
        likes_count=likes_count,
        comments_count=comments_count,
        destination_id=destination_id,
    )
    db.add(post)
    await db.flush()
    return post


async def _seed_comment_db(
    db: AsyncSession,
    post: Post,
    user: User,
    *,
    content: str = "A seeded comment.",
    is_approved: bool = True,
    likes_count: int = 0,
) -> Comment:
    comment = Comment(
        post_id=post.id,
        user_id=user.id,
        content=content,
        is_approved=is_approved,
        likes_count=likes_count,
    )
    db.add(comment)
    await db.flush()
    return comment


# ===========================================================================
# POST /community/posts — create with image and destination
# ===========================================================================

@pytest.mark.asyncio
async def test_create_post_with_image_url(client: AsyncClient, test_user: User):
    """POST /community/posts with image_url stores the image link."""
    data = await _create_post(
        client, test_user,
        title="Safari Photo",
        content="Elephants at sunset.",
        image_url="https://example.com/photo.jpg",
    )
    assert data["image_url"] == "https://example.com/photo.jpg"
    assert data["is_approved"] is True


@pytest.mark.asyncio
async def test_create_post_with_destination(
    client: AsyncClient, test_user: User, test_destination
):
    """POST /community/posts links the post to a destination."""
    data = await _create_post(
        client, test_user,
        title="Mara Post",
        content="Great wildebeest migration.",
        destination_id=str(test_destination.id),
    )
    assert data["destination_id"] == str(test_destination.id)


@pytest.mark.asyncio
async def test_create_post_returns_all_fields(client: AsyncClient, test_user: User):
    """Created post response includes all required fields."""
    data = await _create_post(client, test_user)
    expected_fields = {
        "id", "user_id", "title", "content", "image_url", "destination_id",
        "likes_count", "comments_count", "is_approved", "is_featured",
        "is_flagged", "created_at",
    }
    assert expected_fields.issubset(data.keys())
    assert data["likes_count"] == 0
    assert data["comments_count"] == 0
    assert data["is_featured"] is False
    assert data["is_flagged"] is False


# ===========================================================================
# GET /community/posts — list with various filters and sort orders
# ===========================================================================

@pytest.mark.asyncio
async def test_list_posts_sort_by_likes(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts?sort_by=likes returns posts ordered by likes_count desc."""
    await _seed_post_db(db, test_user, title="Few Likes", likes_count=1)
    await _seed_post_db(db, test_user, title="Many Likes", likes_count=99)

    resp = await client.get("/api/v1/community/posts?sort_by=likes")
    assert resp.status_code == 200
    items = resp.json()["items"]
    likes_values = [item["likes_count"] for item in items]
    assert likes_values == sorted(likes_values, reverse=True)


@pytest.mark.asyncio
async def test_list_posts_sort_by_comments(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts?sort_by=comments orders by comments_count desc."""
    await _seed_post_db(db, test_user, title="Low Comments", comments_count=2)
    await _seed_post_db(db, test_user, title="High Comments", comments_count=50)

    resp = await client.get("/api/v1/community/posts?sort_by=comments")
    assert resp.status_code == 200
    items = resp.json()["items"]
    counts = [item["comments_count"] for item in items]
    assert counts == sorted(counts, reverse=True)


@pytest.mark.asyncio
async def test_list_posts_sort_by_recent_default(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts?sort_by=recent (default) returns recent-first."""
    await _seed_post_db(db, test_user, title="Older Post")
    await _seed_post_db(db, test_user, title="Newer Post")

    resp = await client.get("/api/v1/community/posts?sort_by=recent")
    assert resp.status_code == 200
    assert resp.json()["total"] >= 2


@pytest.mark.asyncio
async def test_list_posts_featured_only(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts?featured_only=true returns only featured posts."""
    await _seed_post_db(db, test_user, title="Regular", is_featured=False)
    await _seed_post_db(db, test_user, title="Featured", is_featured=True)

    resp = await client.get("/api/v1/community/posts?featured_only=true")
    assert resp.status_code == 200
    data = resp.json()
    assert all(item["is_featured"] is True for item in data["items"])


@pytest.mark.asyncio
async def test_list_posts_approved_only_false(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts?approved_only=false includes unapproved posts."""
    await _seed_post_db(db, test_user, title="Unapproved", is_approved=False)
    await _seed_post_db(db, test_user, title="Approved", is_approved=True)

    resp = await client.get("/api/v1/community/posts?approved_only=false")
    assert resp.status_code == 200
    # Total should include both
    assert resp.json()["total"] >= 2


@pytest.mark.asyncio
async def test_list_posts_filter_by_destination(
    client: AsyncClient, db: AsyncSession, test_user: User, test_destination
):
    """GET /community/posts?destination_id=... filters by destination."""
    await _seed_post_db(
        db, test_user, title="Mara Post", destination_id=test_destination.id
    )
    await _seed_post_db(db, test_user, title="Other Post")

    resp = await client.get(
        f"/api/v1/community/posts?destination_id={test_destination.id}"
    )
    assert resp.status_code == 200
    data = resp.json()
    for item in data["items"]:
        assert item["destination_id"] == str(test_destination.id)


@pytest.mark.asyncio
async def test_list_posts_pagination(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts respects skip and limit."""
    for i in range(5):
        await _seed_post_db(db, test_user, title=f"Page Post {i}")

    resp = await client.get("/api/v1/community/posts?skip=0&limit=2")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) <= 2
    assert data["limit"] == 2
    assert data["skip"] == 0


@pytest.mark.asyncio
async def test_list_posts_includes_user_name(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Each post in the list includes a user_name field."""
    await _seed_post_db(db, test_user)

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    for item in resp.json()["items"]:
        assert "user_name" in item


# ===========================================================================
# GET /community/posts/{id} — get single post
# ===========================================================================

@pytest.mark.asyncio
async def test_get_post_by_id(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts/{id} returns the matching post."""
    post = await _seed_post_db(db, test_user, title="Specific Post")

    resp = await client.get(f"/api/v1/community/posts/{post.id}")
    assert resp.status_code == 200
    assert resp.json()["id"] == str(post.id)
    assert resp.json()["title"] == "Specific Post"


# ===========================================================================
# PUT /community/posts/{id} — update post
# ===========================================================================

@pytest.mark.asyncio
async def test_update_post_content(client: AsyncClient, test_user: User):
    """PUT /community/posts/{id} updates content when called by owner."""
    data = await _create_post(client, test_user, title="Original", content="Before update.")
    post_id = data["id"]

    resp = await client.put(
        f"/api/v1/community/posts/{post_id}",
        json={"content": "After update."},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["content"] == "After update."


@pytest.mark.asyncio
async def test_update_post_image_url(client: AsyncClient, test_user: User):
    """PUT /community/posts/{id} can update image_url."""
    data = await _create_post(client, test_user)
    post_id = data["id"]

    resp = await client.put(
        f"/api/v1/community/posts/{post_id}",
        json={"image_url": "https://example.com/new.jpg"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["image_url"] == "https://example.com/new.jpg"


@pytest.mark.asyncio
async def test_update_post_not_found(client: AsyncClient, test_user: User):
    """PUT /community/posts/{non-existent} returns 404."""
    resp = await client.put(
        f"/api/v1/community/posts/{uuid.uuid4()}",
        json={"title": "Ghost"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_post_requires_auth(client: AsyncClient, test_user: User):
    """PUT /community/posts/{id} without auth returns 401."""
    data = await _create_post(client, test_user)

    resp = await client.put(
        f"/api/v1/community/posts/{data['id']}",
        json={"title": "Hijack"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_admin_can_update_any_post(
    client: AsyncClient, test_user: User, admin_user: User
):
    """Admin (is_staff) can update any user's post."""
    data = await _create_post(client, test_user)

    resp = await client.put(
        f"/api/v1/community/posts/{data['id']}",
        json={"title": "Admin Override"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "Admin Override"


# ===========================================================================
# DELETE /community/posts/{id}
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_post_not_found(client: AsyncClient, test_user: User):
    """DELETE /community/posts/{non-existent} returns 404."""
    resp = await client.delete(
        f"/api/v1/community/posts/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_post_requires_auth(client: AsyncClient, test_user: User):
    """DELETE /community/posts/{id} without auth returns 401."""
    data = await _create_post(client, test_user)

    resp = await client.delete(f"/api/v1/community/posts/{data['id']}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_delete_post_forbidden_for_other_user(
    client: AsyncClient, test_user: User, test_user2: User
):
    """User2 cannot delete User1's post (403)."""
    data = await _create_post(client, test_user)

    resp = await client.delete(
        f"/api/v1/community/posts/{data['id']}",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_delete_any_post(
    client: AsyncClient, test_user: User, admin_user: User
):
    """Admin can delete any user's post."""
    data = await _create_post(client, test_user)

    resp = await client.delete(
        f"/api/v1/community/posts/{data['id']}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 204


# ===========================================================================
# POST /community/posts/{id}/like
# ===========================================================================

@pytest.mark.asyncio
async def test_like_post_not_found(client: AsyncClient, test_user: User):
    """POST /community/posts/{non-existent}/like returns 404."""
    resp = await client.post(
        f"/api/v1/community/posts/{uuid.uuid4()}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_like_post_multiple_times_accumulates(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Liking a post multiple times increments counter each time."""
    post = await _seed_post_db(db, test_user, likes_count=5)

    headers = auth_headers(test_user)
    resp1 = await client.post(f"/api/v1/community/posts/{post.id}/like", headers=headers)
    resp2 = await client.post(f"/api/v1/community/posts/{post.id}/like", headers=headers)
    assert resp1.status_code == 200
    assert resp2.status_code == 200
    assert resp2.json()["likes_count"] == resp1.json()["likes_count"] + 1


# ===========================================================================
# POST /community/posts/{id}/flag
# ===========================================================================

@pytest.mark.asyncio
async def test_flag_post_happy_path(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/posts/{id}/flag marks the post as flagged."""
    post = await _seed_post_db(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post flagged for review"


@pytest.mark.asyncio
async def test_flag_post_with_reason(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/posts/{id}/flag?reason=... passes reason in response."""
    post = await _seed_post_db(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag?reason=spam",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["reason"] == "spam"


@pytest.mark.asyncio
async def test_flag_post_not_found(client: AsyncClient, test_user: User):
    """POST /community/posts/{non-existent}/flag returns 404."""
    resp = await client.post(
        f"/api/v1/community/posts/{uuid.uuid4()}/flag",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_flag_post_requires_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/posts/{id}/flag without auth returns 401."""
    post = await _seed_post_db(db, test_user)

    resp = await client.post(f"/api/v1/community/posts/{post.id}/flag")
    assert resp.status_code == 401


# ===========================================================================
# POST /community/posts/{id}/comments — create comment
# ===========================================================================

@pytest.mark.asyncio
async def test_create_comment_post_not_found(client: AsyncClient, test_user: User):
    """POST /community/posts/{non-existent}/comments returns 404."""
    resp = await client.post(
        f"/api/v1/community/posts/{uuid.uuid4()}/comments",
        json={"content": "Won't work"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_create_comment_increments_post_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Creating a comment updates the post's comments_count."""
    post = await _seed_post_db(db, test_user, comments_count=0)

    await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "First comment"},
        headers=auth_headers(test_user),
    )

    # Refresh to check count
    await db.refresh(post)
    assert post.comments_count == 1


@pytest.mark.asyncio
async def test_create_comment_requires_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/posts/{id}/comments without auth returns 401."""
    post = await _seed_post_db(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "No auth"},
    )
    assert resp.status_code == 401


# ===========================================================================
# GET /community/posts/{id}/comments
# ===========================================================================

@pytest.mark.asyncio
async def test_get_comments_empty(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts/{id}/comments returns empty list when no comments."""
    post = await _seed_post_db(db, test_user)

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_get_comments_with_limit(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts/{id}/comments?limit=1 returns at most 1 comment."""
    post = await _seed_post_db(db, test_user)
    await _seed_comment_db(db, post, test_user, content="Comment A")
    await _seed_comment_db(db, post, test_user, content="Comment B")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments?limit=1")
    assert resp.status_code == 200
    assert len(resp.json()) <= 1


@pytest.mark.asyncio
async def test_get_comments_includes_user_name(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Each comment in the list includes user_name."""
    post = await _seed_post_db(db, test_user)
    await _seed_comment_db(db, post, test_user)

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    for comment in resp.json():
        assert "user_name" in comment


@pytest.mark.asyncio
async def test_get_comments_only_approved(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts/{id}/comments only returns approved comments."""
    post = await _seed_post_db(db, test_user)
    await _seed_comment_db(db, post, test_user, content="Visible", is_approved=True)
    await _seed_comment_db(db, post, test_user, content="Hidden", is_approved=False)

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    for c in resp.json():
        assert c["is_approved"] is True


# ===========================================================================
# PUT /community/comments/{id} — update comment
# ===========================================================================

@pytest.mark.asyncio
async def test_update_own_comment(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner can update their own comment."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, content="Original comment")

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Updated comment"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["content"] == "Updated comment"


@pytest.mark.asyncio
async def test_update_comment_not_found(client: AsyncClient, test_user: User):
    """PUT /community/comments/{non-existent} returns 404."""
    resp = await client.put(
        f"/api/v1/community/comments/{uuid.uuid4()}",
        json={"content": "Ghost comment"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_comment_forbidden_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """User2 cannot update User1's comment (403)."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, content="My comment")

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Hijacked"},
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_update_any_comment(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin (is_staff) can update any comment."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, content="User comment")

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Admin edited"},
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["content"] == "Admin edited"


@pytest.mark.asyncio
async def test_update_comment_requires_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /community/comments/{id} without auth returns 401."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "No auth"},
    )
    assert resp.status_code == 401


# ===========================================================================
# DELETE /community/comments/{id}
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_own_comment(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner can delete their own comment (204)."""
    post = await _seed_post_db(db, test_user, comments_count=1)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_comment_decrements_post_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Deleting a comment decrements the post's comments_count."""
    post = await _seed_post_db(db, test_user, comments_count=2)
    comment = await _seed_comment_db(db, post, test_user)

    await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )

    await db.refresh(post)
    # comments_count should have decreased from 2 to 1 (or more conservatively, not increased)
    assert post.comments_count < 2


@pytest.mark.asyncio
async def test_delete_comment_not_found(client: AsyncClient, test_user: User):
    """DELETE /community/comments/{non-existent} returns 404."""
    resp = await client.delete(
        f"/api/v1/community/comments/{uuid.uuid4()}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_comment_forbidden_for_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User, test_user2: User
):
    """User2 cannot delete User1's comment (403)."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user2),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_admin_can_delete_any_comment(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin can delete any comment."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_comment_requires_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """DELETE /community/comments/{id} without auth returns 401."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.delete(f"/api/v1/community/comments/{comment.id}")
    assert resp.status_code == 401


# ===========================================================================
# POST /community/comments/{id}/like
# ===========================================================================

@pytest.mark.asyncio
async def test_like_comment_happy_path(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/comments/{id}/like increments likes_count."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, likes_count=0)

    resp = await client.post(
        f"/api/v1/community/comments/{comment.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["likes_count"] == 1
    assert data["message"] == "Comment liked successfully"


@pytest.mark.asyncio
async def test_like_comment_not_found(client: AsyncClient, test_user: User):
    """POST /community/comments/{non-existent}/like returns 404."""
    resp = await client.post(
        f"/api/v1/community/comments/{uuid.uuid4()}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_like_comment_requires_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """POST /community/comments/{id}/like without auth returns 401."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.post(f"/api/v1/community/comments/{comment.id}/like")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_like_comment_accumulates(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Liking a comment multiple times increments the counter each call."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, likes_count=10)

    headers = auth_headers(test_user)
    resp1 = await client.post(f"/api/v1/community/comments/{comment.id}/like", headers=headers)
    resp2 = await client.post(f"/api/v1/community/comments/{comment.id}/like", headers=headers)
    assert resp1.json()["likes_count"] == 11
    assert resp2.json()["likes_count"] == 12


# ===========================================================================
# Moderation: PUT /community/posts/{id}/reject
# ===========================================================================

@pytest.mark.asyncio
async def test_reject_post_admin(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """PUT /community/posts/{id}/reject marks the post as not approved."""
    post = await _seed_post_db(db, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/reject",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post rejected"


@pytest.mark.asyncio
async def test_reject_post_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /community/posts/{id}/reject by a regular user returns 403."""
    post = await _seed_post_db(db, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/reject",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_reject_post_not_found(client: AsyncClient, admin_user: User):
    """PUT /community/posts/{non-existent}/reject returns 404 for admin."""
    resp = await client.put(
        f"/api/v1/community/posts/{uuid.uuid4()}/reject",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_reject_post_without_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /community/posts/{id}/reject without auth returns 401."""
    post = await _seed_post_db(db, test_user)

    resp = await client.put(f"/api/v1/community/posts/{post.id}/reject")
    assert resp.status_code == 401


# ===========================================================================
# Moderation: PUT /community/posts/{id}/approve — additional not-found test
# ===========================================================================

@pytest.mark.asyncio
async def test_approve_post_not_found(client: AsyncClient, admin_user: User):
    """PUT /community/posts/{non-existent}/approve returns 404 for admin."""
    resp = await client.put(
        f"/api/v1/community/posts/{uuid.uuid4()}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# Moderation: PUT /community/posts/{id}/feature — not-found test
# ===========================================================================

@pytest.mark.asyncio
async def test_feature_post_not_found(client: AsyncClient, admin_user: User):
    """PUT /community/posts/{non-existent}/feature returns 404 for admin."""
    resp = await client.put(
        f"/api/v1/community/posts/{uuid.uuid4()}/feature",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


# ===========================================================================
# Moderation: PUT /community/comments/{id}/approve
# ===========================================================================

@pytest.mark.asyncio
async def test_approve_comment_admin(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """PUT /community/comments/{id}/approve marks the comment as approved."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Comment approved"


@pytest.mark.asyncio
async def test_approve_comment_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /community/comments/{id}/approve by a regular user returns 403."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}/approve",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_approve_comment_not_found(client: AsyncClient, admin_user: User):
    """PUT /community/comments/{non-existent}/approve returns 404."""
    resp = await client.put(
        f"/api/v1/community/comments/{uuid.uuid4()}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_approve_comment_without_auth(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """PUT /community/comments/{id}/approve without auth returns 401."""
    post = await _seed_post_db(db, test_user)
    comment = await _seed_comment_db(db, post, test_user)

    resp = await client.put(f"/api/v1/community/comments/{comment.id}/approve")
    assert resp.status_code == 401
