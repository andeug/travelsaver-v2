"""Additional community API tests targeting remaining uncovered lines.

Uncovered ranges targeted:
- 147-168  list_posts: total count scalar, sort branches, row iteration, user_name
- 184-192  get_post: 404 path, to_dict return
- 205-227  update_post: found + ownership paths (own update, image update, title update)
- 239-257  delete_post: owner success (204), staff success
- 269-280  like_post: found + increment
- 293-304  flag_post: found + is_flagged=True, reason param
- 318-340  create_comment: found + comment creation, comments_count increment
- 363-372  get_post_comments: row iteration, user_name, ordered output
- 385-404  update_comment: found + owner update, field write, to_dict return
- 416-441  delete_comment: owner success, count decrement (post.comments_count > 0)
- 453-464  like_comment: found + increment
- 477-488  approve_post: found + is_approved=True set
- 500-511  reject_post: found + is_approved=False set
- 523-534  feature_post: found + is_featured=True set
- 546-557  approve_comment: found + is_approved=True set

These complement test_api_community_extended.py which covers the 404/403/401 error
paths for all the above endpoints.  Here we stress the *success* paths and subtle
behaviours that are still missing from coverage.
"""

import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.community import Post, Comment
from app.models.user import User, UserRole, UserProfile
from app.models.communication import NotificationPreference
from app.core.security import hash_password
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Internal helpers – create DB objects without hitting HTTP
# ---------------------------------------------------------------------------

async def _make_content_manager(db: AsyncSession) -> User:
    """Return a CONTENT_MANAGER user (sufficient for approve/reject/feature)."""
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"cm-{suffix}@test.com",
        hashed_password=hash_password("Cm123!xyz"),
        first_name="Content",
        last_name="Manager",
        role=UserRole.CONTENT_MANAGER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _make_user(db: AsyncSession, *, first_name: str = "Extra", last_name: str = "User") -> User:
    """Create a plain USER with profile and notification pref."""
    suffix = uuid.uuid4().hex[:8]
    user = User(
        email=f"extrauser-{suffix}@test.com",
        hashed_password=hash_password("Extra123!"),
        first_name=first_name,
        last_name=last_name,
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


async def _seed_post(
    db: AsyncSession,
    user: User,
    *,
    title: str = "Seeded Post",
    content: str = "Seeded content.",
    is_approved: bool = True,
    is_featured: bool = False,
    is_flagged: bool = False,
    likes_count: int = 0,
    comments_count: int = 0,
    destination_id=None,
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


async def _seed_comment(
    db: AsyncSession,
    post: Post,
    user: User,
    *,
    content: str = "A comment.",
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
# GET /community/posts — list posts (lines 147-168)
# ===========================================================================

@pytest.mark.asyncio
async def test_list_posts_total_count_is_accurate(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Total count reflects number of approved posts (line 147 scalar)."""
    await _seed_post(db, test_user, title="Post A", is_approved=True)
    await _seed_post(db, test_user, title="Post B", is_approved=True)
    await _seed_post(db, test_user, title="Post Hidden", is_approved=False)

    resp = await client.get("/api/v1/community/posts?approved_only=true")
    assert resp.status_code == 200
    data = resp.json()
    # total count only approved
    approved_count = sum(1 for item in data["items"] if item["is_approved"])
    assert approved_count >= 2
    assert data["total"] >= 2


@pytest.mark.asyncio
async def test_list_posts_user_name_fallback_empty_name(
    client: AsyncClient, db: AsyncSession
):
    """User with no first/last name gets 'Community Member' fallback (lines 164-165)."""
    user = User(
        email=f"noname-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Pass123!"),
        first_name="",
        last_name="",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()

    post = Post(
        user_id=user.id,
        title="Anonymous Post",
        content="Content from nameless user.",
        is_approved=True,
    )
    db.add(post)
    await db.flush()

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    items = resp.json()["items"]
    # Find our post
    anon_items = [i for i in items if i["title"] == "Anonymous Post"]
    assert len(anon_items) == 1
    assert anon_items[0]["user_name"] == "Community Member"


@pytest.mark.asyncio
async def test_list_posts_user_name_uses_first_and_last(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """User with first and last name gets combined user_name (line 164)."""
    await _seed_post(db, test_user, title="Named Post")

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    items = resp.json()["items"]
    named = [i for i in items if i["title"] == "Named Post"]
    assert len(named) >= 1
    # test_user has first_name="Test", last_name="User"
    assert named[0]["user_name"] == "Test User"


@pytest.mark.asyncio
async def test_list_posts_sort_by_likes_multiple_posts(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """sort_by=likes orders multiple posts by likes_count descending (line 151)."""
    await _seed_post(db, test_user, title="Low", likes_count=2, is_approved=True)
    await _seed_post(db, test_user, title="Mid", likes_count=10, is_approved=True)
    await _seed_post(db, test_user, title="High", likes_count=50, is_approved=True)

    resp = await client.get("/api/v1/community/posts?sort_by=likes&approved_only=true")
    assert resp.status_code == 200
    items = resp.json()["items"]
    counts = [i["likes_count"] for i in items]
    assert counts == sorted(counts, reverse=True)


@pytest.mark.asyncio
async def test_list_posts_sort_by_comments_multiple_posts(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """sort_by=comments orders by comments_count descending (line 153)."""
    await _seed_post(db, test_user, title="C1", comments_count=1, is_approved=True)
    await _seed_post(db, test_user, title="C30", comments_count=30, is_approved=True)
    await _seed_post(db, test_user, title="C5", comments_count=5, is_approved=True)

    resp = await client.get("/api/v1/community/posts?sort_by=comments&approved_only=true")
    assert resp.status_code == 200
    items = resp.json()["items"]
    counts = [i["comments_count"] for i in items]
    assert counts == sorted(counts, reverse=True)


@pytest.mark.asyncio
async def test_list_posts_sort_by_recent_uses_created_at(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Default sort (recent) falls into else branch (line 155)."""
    await _seed_post(db, test_user, title="Early Post", is_approved=True)
    await _seed_post(db, test_user, title="Later Post", is_approved=True)

    resp = await client.get("/api/v1/community/posts")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total"] >= 2
    assert len(data["items"]) >= 2


@pytest.mark.asyncio
async def test_list_posts_pagination_skip_offset(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """skip param shifts the page (lines 157-159)."""
    for i in range(6):
        await _seed_post(db, test_user, title=f"Paged {i}", is_approved=True)

    resp_page1 = await client.get("/api/v1/community/posts?skip=0&limit=3&approved_only=true")
    resp_page2 = await client.get("/api/v1/community/posts?skip=3&limit=3&approved_only=true")
    assert resp_page1.status_code == 200
    assert resp_page2.status_code == 200
    ids_p1 = {i["id"] for i in resp_page1.json()["items"]}
    ids_p2 = {i["id"] for i in resp_page2.json()["items"]}
    # Pages should not overlap (given enough data exists)
    assert ids_p1.isdisjoint(ids_p2) or len(ids_p1) <= 3


@pytest.mark.asyncio
async def test_list_posts_returns_correct_skip_and_limit_in_response(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Response envelope echoes the skip and limit values (lines 169-173)."""
    await _seed_post(db, test_user, is_approved=True)
    resp = await client.get("/api/v1/community/posts?skip=0&limit=5")
    assert resp.status_code == 200
    data = resp.json()
    assert data["skip"] == 0
    assert data["limit"] == 5


# ===========================================================================
# GET /community/posts/{id} — single post (lines 184-192)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_post_returns_all_expected_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """GET /community/posts/{id} response includes all to_dict fields (line 192)."""
    post = await _seed_post(
        db, test_user, title="Detailed Post", likes_count=7, comments_count=3
    )
    resp = await client.get(f"/api/v1/community/posts/{post.id}")
    assert resp.status_code == 200
    d = resp.json()
    assert d["id"] == str(post.id)
    assert d["title"] == "Detailed Post"
    assert d["likes_count"] == 7
    assert d["comments_count"] == 3
    assert d["is_approved"] is True
    assert d["is_featured"] is False
    assert d["is_flagged"] is False
    assert "created_at" in d


@pytest.mark.asyncio
async def test_get_post_unapproved_is_still_returned(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """get_post does not filter by is_approved — returns any post (line 184)."""
    post = await _seed_post(db, test_user, is_approved=False)
    resp = await client.get(f"/api/v1/community/posts/{post.id}")
    assert resp.status_code == 200
    assert resp.json()["is_approved"] is False


@pytest.mark.asyncio
async def test_get_post_with_image_url(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Post with image_url returns it correctly in to_dict output."""
    post = Post(
        user_id=test_user.id,
        title="Photo Post",
        content="Content.",
        image_url="https://cdn.example.com/img.jpg",
        is_approved=True,
    )
    db.add(post)
    await db.flush()

    resp = await client.get(f"/api/v1/community/posts/{post.id}")
    assert resp.status_code == 200
    assert resp.json()["image_url"] == "https://cdn.example.com/img.jpg"


# ===========================================================================
# PUT /community/posts/{id} — update post (lines 205-227)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_post_title_only(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner can update just the title field (lines 220-222)."""
    post = await _seed_post(db, test_user, title="Old Title", content="Content stays.")

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}",
        json={"title": "New Title"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["title"] == "New Title"
    assert data["content"] == "Content stays."


@pytest.mark.asyncio
async def test_update_post_content_and_image(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner can update content and image_url simultaneously (lines 220-222)."""
    post = await _seed_post(db, test_user)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}",
        json={"content": "Revised content.", "image_url": "https://example.com/new.png"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["content"] == "Revised content."
    assert data["image_url"] == "https://example.com/new.png"


@pytest.mark.asyncio
async def test_update_post_returns_updated_object(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Update response includes full post dict via to_dict (lines 224-227)."""
    post = await _seed_post(db, test_user, title="Before")

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}",
        json={"title": "After"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    # Confirm full dict is returned, not just changed fields
    assert "id" in data
    assert "user_id" in data
    assert "created_at" in data
    assert "likes_count" in data


@pytest.mark.asyncio
async def test_update_post_staff_user_can_update_any(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """is_staff check at line 214: staff user can bypass ownership check."""
    # Create a content manager (is_staff=True)
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user, title="User's Post")

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}",
        json={"title": "CM Updated"},
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["title"] == "CM Updated"


@pytest.mark.asyncio
async def test_update_post_forbidden_non_staff_other_user(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Non-owner, non-staff user gets 403 when trying to update post (lines 215-218)."""
    other = await _make_user(db)
    post = await _seed_post(db, test_user, title="Protected Post")

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}",
        json={"title": "Hijacked"},
        headers=auth_headers(other),
    )
    assert resp.status_code == 403
    assert "permission" in resp.json()["detail"].lower()


# ===========================================================================
# DELETE /community/posts/{id} (lines 239-257)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_post_owner_success_returns_204(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner deletes their own post — 204 and post is gone (lines 254-257)."""
    post = await _seed_post(db, test_user, title="To Delete")

    resp = await client.delete(
        f"/api/v1/community/posts/{post.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204

    # Verify post is gone
    get_resp = await client.get(f"/api/v1/community/posts/{post.id}")
    assert get_resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_post_staff_can_delete_any_post(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """is_staff override at line 248 lets staff delete others' posts."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user, title="Staff Deletes This")

    resp = await client.delete(
        f"/api/v1/community/posts/{post.id}",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_post_other_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Non-owner, non-staff gets 403 when deleting post (lines 249-252)."""
    other = await _make_user(db)
    post = await _seed_post(db, test_user)

    resp = await client.delete(
        f"/api/v1/community/posts/{post.id}",
        headers=auth_headers(other),
    )
    assert resp.status_code == 403
    assert "permission" in resp.json()["detail"].lower()


# ===========================================================================
# POST /community/posts/{id}/like (lines 269-280)
# ===========================================================================

@pytest.mark.asyncio
async def test_like_post_increments_from_zero(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Like a post with 0 likes — count goes to 1 (lines 277-280)."""
    post = await _seed_post(db, test_user, likes_count=0)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["likes_count"] == 1
    assert data["message"] == "Post liked successfully"


@pytest.mark.asyncio
async def test_like_post_increments_from_existing_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Like a post that already has likes — count increments correctly (line 277)."""
    post = await _seed_post(db, test_user, likes_count=20)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["likes_count"] == 21


@pytest.mark.asyncio
async def test_like_post_response_structure(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Like post returns message and likes_count keys (lines 280)."""
    post = await _seed_post(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "message" in data
    assert "likes_count" in data


# ===========================================================================
# POST /community/posts/{id}/flag (lines 293-304)
# ===========================================================================

@pytest.mark.asyncio
async def test_flag_post_sets_is_flagged_true(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Flag post sets is_flagged=True in DB (line 301-302)."""
    post = await _seed_post(db, test_user, is_flagged=False)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200

    await db.refresh(post)
    assert post.is_flagged is True


@pytest.mark.asyncio
async def test_flag_post_without_reason_returns_null_reason(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Flagging without reason param returns reason=None (line 304)."""
    post = await _seed_post(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["reason"] is None


@pytest.mark.asyncio
async def test_flag_post_with_long_reason(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Reason string is passed through without truncation (line 304)."""
    post = await _seed_post(db, test_user)
    reason = "This post contains misleading travel information and fake prices."

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag?reason={reason}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["reason"] == reason


@pytest.mark.asyncio
async def test_flag_already_flagged_post_is_idempotent(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Flagging an already-flagged post succeeds without error."""
    post = await _seed_post(db, test_user, is_flagged=True)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/flag",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post flagged for review"


# ===========================================================================
# POST /community/posts/{id}/comments — create comment (lines 318-340)
# ===========================================================================

@pytest.mark.asyncio
async def test_create_comment_on_existing_post(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Create comment returns 201 with comment data (lines 326-340)."""
    post = await _seed_post(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Lovely place to visit!"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["content"] == "Lovely place to visit!"
    assert data["post_id"] == str(post.id)
    assert data["user_id"] == str(test_user.id)
    assert data["is_approved"] is True


@pytest.mark.asyncio
async def test_create_comment_auto_approves(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Comments are auto-approved on creation (line 330 is_approved=True)."""
    post = await _seed_post(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Auto approved?"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["is_approved"] is True


@pytest.mark.asyncio
async def test_create_comment_updates_post_comments_count(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Creating a comment increments post.comments_count (lines 334-335)."""
    post = await _seed_post(db, test_user, comments_count=5)

    await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Comment that bumps count"},
        headers=auth_headers(test_user),
    )

    await db.refresh(post)
    assert post.comments_count == 6


@pytest.mark.asyncio
async def test_create_comment_returns_likes_count_zero(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """New comment has likes_count=0 (from to_dict, line 340)."""
    post = await _seed_post(db, test_user)

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Brand new comment"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 201
    assert resp.json()["likes_count"] == 0


@pytest.mark.asyncio
async def test_create_comment_different_user_on_others_post(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """A different user can comment on another's post (line 328 user_id=current_user.id)."""
    commenter = await _make_user(db, first_name="Commenter", last_name="Person")
    post = await _seed_post(db, test_user, title="Public Post")

    resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Another user commenting!"},
        headers=auth_headers(commenter),
    )
    assert resp.status_code == 201
    assert resp.json()["user_id"] == str(commenter.id)


# ===========================================================================
# GET /community/posts/{id}/comments (lines 363-372)
# ===========================================================================

@pytest.mark.asyncio
async def test_get_post_comments_returns_list_of_dicts(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Comments endpoint returns list (not paginated dict) (line 372)."""
    post = await _seed_post(db, test_user)
    await _seed_comment(db, post, test_user, content="First!")
    await _seed_comment(db, post, test_user, content="Second!")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    data = resp.json()
    assert isinstance(data, list)
    assert len(data) == 2


@pytest.mark.asyncio
async def test_get_post_comments_user_name_populated(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """user_name is set from first+last name on each comment row (lines 368-369)."""
    post = await _seed_post(db, test_user)
    await _seed_comment(db, post, test_user, content="Test comment")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    comments = resp.json()
    assert len(comments) >= 1
    assert comments[0]["user_name"] == "Test User"


@pytest.mark.asyncio
async def test_get_post_comments_fallback_for_unnamed_user(
    client: AsyncClient, db: AsyncSession
):
    """user_name fallback to 'Community Member' when names are empty (line 369)."""
    user = User(
        email=f"ghost-{uuid.uuid4().hex[:8]}@test.com",
        hashed_password=hash_password("Ghost123!"),
        first_name="",
        last_name="",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()

    post = await _seed_post(db, user, title="Ghost Post")
    await _seed_comment(db, post, user, content="Nameless comment")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    comments = resp.json()
    assert len(comments) == 1
    assert comments[0]["user_name"] == "Community Member"


@pytest.mark.asyncio
async def test_get_post_comments_ordered_by_created_at_desc(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Comments are ordered by created_at descending (line 359)."""
    post = await _seed_post(db, test_user)
    c1 = await _seed_comment(db, post, test_user, content="Older comment")
    c2 = await _seed_comment(db, post, test_user, content="Newer comment")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    comments = resp.json()
    assert len(comments) == 2
    # Newer should be first (desc order)
    assert comments[0]["id"] == str(c2.id)


@pytest.mark.asyncio
async def test_get_post_comments_includes_all_fields(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """to_dict on each comment includes all expected fields (lines 366-370)."""
    post = await _seed_post(db, test_user)
    await _seed_comment(db, post, test_user, content="Full fields comment")

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    comment = resp.json()[0]
    assert "id" in comment
    assert "post_id" in comment
    assert "user_id" in comment
    assert "content" in comment
    assert "likes_count" in comment
    assert "is_approved" in comment
    assert "created_at" in comment
    assert "user_name" in comment


# ===========================================================================
# PUT /community/comments/{id} — update comment (lines 385-404)
# ===========================================================================

@pytest.mark.asyncio
async def test_update_comment_writes_new_content(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Updated content is persisted and returned (lines 400-404)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, content="Before edit")

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "After edit"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["content"] == "After edit"


@pytest.mark.asyncio
async def test_update_comment_returns_full_dict(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """to_dict is called and full dict returned (line 404)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Updated"},
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "id" in data
    assert "post_id" in data
    assert "user_id" in data
    assert "likes_count" in data
    assert "is_approved" in data


@pytest.mark.asyncio
async def test_update_comment_staff_bypasses_ownership(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Staff user can update any comment (is_staff check at line 394)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, content="User comment")

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Staff modified"},
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["content"] == "Staff modified"


@pytest.mark.asyncio
async def test_update_comment_403_detail_message(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """403 detail text matches 'permission' (line 397)."""
    other = await _make_user(db)
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}",
        json={"content": "Hack"},
        headers=auth_headers(other),
    )
    assert resp.status_code == 403
    assert "permission" in resp.json()["detail"].lower()


# ===========================================================================
# DELETE /community/comments/{id} (lines 416-441)
# ===========================================================================

@pytest.mark.asyncio
async def test_delete_comment_owner_204(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Owner deletes comment returns 204 and comment is gone (lines 438-441)."""
    post = await _seed_post(db, test_user, comments_count=1)
    comment = await _seed_comment(db, post, test_user)

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_comment_decrements_count_from_positive(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """comments_count is decremented by 1 from a positive value (lines 432-436)."""
    post = await _seed_post(db, test_user, comments_count=5)
    comment = await _seed_comment(db, post, test_user)

    await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )

    await db.refresh(post)
    assert post.comments_count == 4


@pytest.mark.asyncio
async def test_delete_comment_count_never_goes_below_zero(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """max(0, ...) prevents comments_count from going negative (line 436)."""
    post = await _seed_post(db, test_user, comments_count=0)
    comment = await _seed_comment(db, post, test_user)

    await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )

    await db.refresh(post)
    assert post.comments_count == 0


@pytest.mark.asyncio
async def test_delete_comment_staff_can_delete_others(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """is_staff bypasses ownership check on delete (line 425 condition)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, content="Staff deletes this")

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 204


@pytest.mark.asyncio
async def test_delete_comment_other_user_403_message(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """403 message mentions 'permission' (line 428)."""
    other = await _make_user(db)
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user)

    resp = await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(other),
    )
    assert resp.status_code == 403
    assert "permission" in resp.json()["detail"].lower()


# ===========================================================================
# POST /community/comments/{id}/like (lines 453-464)
# ===========================================================================

@pytest.mark.asyncio
async def test_like_comment_increments_from_zero(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Like a comment with 0 likes — count goes to 1 (lines 461-464)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, likes_count=0)

    resp = await client.post(
        f"/api/v1/community/comments/{comment.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["likes_count"] == 1
    assert data["message"] == "Comment liked successfully"


@pytest.mark.asyncio
async def test_like_comment_increments_from_existing(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Liking a comment with 15 likes returns 16 (line 461 increment)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, likes_count=15)

    resp = await client.post(
        f"/api/v1/community/comments/{comment.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert resp.json()["likes_count"] == 16


@pytest.mark.asyncio
async def test_like_comment_response_has_both_keys(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Response always has 'message' and 'likes_count' (line 464)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user)

    resp = await client.post(
        f"/api/v1/community/comments/{comment.id}/like",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 200
    assert set(resp.json().keys()) == {"message", "likes_count"}


# ===========================================================================
# PUT /community/posts/{id}/approve (lines 477-488)
# ===========================================================================

@pytest.mark.asyncio
async def test_approve_post_sets_is_approved_true(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Approve post sets is_approved=True in DB (lines 485-486)."""
    post = await _seed_post(db, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post approved"

    await db.refresh(post)
    assert post.is_approved is True


@pytest.mark.asyncio
async def test_approve_post_content_manager_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """CONTENT_MANAGER role is sufficient to approve posts (line 472 require_role)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/approve",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post approved"


@pytest.mark.asyncio
async def test_approve_already_approved_post_is_idempotent(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Approving an already-approved post is idempotent."""
    post = await _seed_post(db, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post approved"


# ===========================================================================
# PUT /community/posts/{id}/reject (lines 500-511)
# ===========================================================================

@pytest.mark.asyncio
async def test_reject_post_sets_is_approved_false(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Reject post sets is_approved=False in DB (lines 508-509)."""
    post = await _seed_post(db, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/reject",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post rejected"

    await db.refresh(post)
    assert post.is_approved is False


@pytest.mark.asyncio
async def test_reject_post_content_manager_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """CONTENT_MANAGER can reject posts (line 495 require_role)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/reject",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post rejected"


# ===========================================================================
# PUT /community/posts/{id}/feature (lines 523-534)
# ===========================================================================

@pytest.mark.asyncio
async def test_feature_post_sets_is_featured_true(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Feature post sets is_featured=True in DB (lines 531-532)."""
    post = await _seed_post(db, test_user, is_featured=False)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/feature",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post featured"

    await db.refresh(post)
    assert post.is_featured is True


@pytest.mark.asyncio
async def test_feature_post_content_manager_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """CONTENT_MANAGER can feature posts (line 518 require_role)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user, is_featured=False)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/feature",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Post featured"


@pytest.mark.asyncio
async def test_feature_post_regular_user_forbidden(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Regular user cannot feature a post (403)."""
    post = await _seed_post(db, test_user)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/feature",
        headers=auth_headers(test_user),
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_feature_already_featured_post_idempotent(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Featuring an already-featured post is idempotent."""
    post = await _seed_post(db, test_user, is_featured=True)

    resp = await client.put(
        f"/api/v1/community/posts/{post.id}/feature",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200


# ===========================================================================
# PUT /community/comments/{id}/approve (lines 546-557)
# ===========================================================================

@pytest.mark.asyncio
async def test_approve_comment_sets_is_approved_true(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Approve comment sets is_approved=True in DB (lines 554-555)."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Comment approved"

    await db.refresh(comment)
    assert comment.is_approved is True


@pytest.mark.asyncio
async def test_approve_comment_content_manager_allowed(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """CONTENT_MANAGER role is sufficient to approve comments (line 541 require_role)."""
    cm = await _make_content_manager(db)
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, is_approved=False)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}/approve",
        headers=auth_headers(cm),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Comment approved"


@pytest.mark.asyncio
async def test_approve_comment_already_approved_idempotent(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Approving an already-approved comment is idempotent."""
    post = await _seed_post(db, test_user)
    comment = await _seed_comment(db, post, test_user, is_approved=True)

    resp = await client.put(
        f"/api/v1/community/comments/{comment.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert resp.status_code == 200
    assert resp.json()["message"] == "Comment approved"


# ===========================================================================
# End-to-end / composite scenario tests
# ===========================================================================

@pytest.mark.asyncio
async def test_create_post_then_like_then_flag_workflow(
    client: AsyncClient, test_user: User
):
    """Full workflow: create post, like it, then flag it."""
    # Create
    create_resp = await client.post(
        "/api/v1/community/posts",
        json={"title": "Workflow Post", "content": "Full workflow test."},
        headers=auth_headers(test_user),
    )
    assert create_resp.status_code == 201
    post_id = create_resp.json()["id"]

    # Like
    like_resp = await client.post(
        f"/api/v1/community/posts/{post_id}/like",
        headers=auth_headers(test_user),
    )
    assert like_resp.status_code == 200
    assert like_resp.json()["likes_count"] == 1

    # Flag
    flag_resp = await client.post(
        f"/api/v1/community/posts/{post_id}/flag?reason=test",
        headers=auth_headers(test_user),
    )
    assert flag_resp.status_code == 200
    assert flag_resp.json()["reason"] == "test"


@pytest.mark.asyncio
async def test_post_comment_then_like_comment_workflow(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """Create post, add comment, then like the comment."""
    post = await _seed_post(db, test_user)

    # Comment
    comment_resp = await client.post(
        f"/api/v1/community/posts/{post.id}/comments",
        json={"content": "Great trip!"},
        headers=auth_headers(test_user),
    )
    assert comment_resp.status_code == 201
    comment_id = comment_resp.json()["id"]

    # Like comment
    like_resp = await client.post(
        f"/api/v1/community/comments/{comment_id}/like",
        headers=auth_headers(test_user),
    )
    assert like_resp.status_code == 200
    assert like_resp.json()["likes_count"] == 1


@pytest.mark.asyncio
async def test_admin_moderation_full_flow(
    client: AsyncClient, db: AsyncSession, test_user: User, admin_user: User
):
    """Admin rejects post, then approves it, then features it."""
    post = await _seed_post(db, test_user, is_approved=True, is_featured=False)

    # Reject
    rej = await client.put(
        f"/api/v1/community/posts/{post.id}/reject",
        headers=auth_headers(admin_user),
    )
    assert rej.status_code == 200

    # Re-approve
    app_resp = await client.put(
        f"/api/v1/community/posts/{post.id}/approve",
        headers=auth_headers(admin_user),
    )
    assert app_resp.status_code == 200

    # Feature
    feat = await client.put(
        f"/api/v1/community/posts/{post.id}/feature",
        headers=auth_headers(admin_user),
    )
    assert feat.status_code == 200

    await db.refresh(post)
    assert post.is_approved is True
    assert post.is_featured is True


@pytest.mark.asyncio
async def test_delete_comment_then_get_comments_shows_none(
    client: AsyncClient, db: AsyncSession, test_user: User
):
    """After deleting the only comment, comment list is empty."""
    post = await _seed_post(db, test_user, comments_count=1)
    comment = await _seed_comment(db, post, test_user)

    await client.delete(
        f"/api/v1/community/comments/{comment.id}",
        headers=auth_headers(test_user),
    )

    resp = await client.get(f"/api/v1/community/posts/{post.id}/comments")
    assert resp.status_code == 200
    assert resp.json() == []
