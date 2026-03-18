"""Enterprise community endpoints: posts, comments, moderation."""
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, outerjoin

from app.core.database import get_db
from app.models.community import Post, Comment
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/community", tags=["community"])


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
class PostCreate(BaseModel):
    title: str
    content: str
    image_url: Optional[str] = None
    destination_id: Optional[UUID] = None


class PostUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    image_url: Optional[str] = None


class CommentCreate(BaseModel):
    content: str


class CommentResponse(BaseModel):
    id: UUID
    post_id: UUID
    user_id: UUID
    content: str
    likes_count: int
    is_approved: bool
    created_at: datetime

    class Config:
        from_attributes = True


class PostResponse(BaseModel):
    id: UUID
    user_id: UUID
    title: str
    content: str
    image_url: Optional[str]
    destination_id: Optional[UUID]
    likes_count: int
    comments_count: int
    is_approved: bool
    is_featured: bool
    is_flagged: bool
    created_at: datetime
    comments: Optional[list[CommentResponse]]

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Posts
@router.post("/posts", status_code=status.HTTP_201_CREATED)
async def create_post(
    post_data: PostCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a community post."""
    post = Post(
        user_id=current_user.id,
        **post_data.model_dump(),
        is_approved=True,  # Auto-approve for now
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)

    return to_dict(post)


@router.get("/posts")
async def list_posts(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    destination_id: Optional[UUID] = None,
    featured_only: bool = False,
    approved_only: bool = True,
    sort_by: str = "recent",
    db: AsyncSession = Depends(get_db),
):
    """List community posts."""
    stmt = select(Post, User.first_name, User.last_name).join(
        User, Post.user_id == User.id, isouter=True
    )

    if approved_only:
        stmt = stmt.where(Post.is_approved == True)

    if destination_id:
        stmt = stmt.where(Post.destination_id == destination_id)

    if featured_only:
        stmt = stmt.where(Post.is_featured == True)

    # Count total (matching filters)
    count_stmt = select(func.count(Post.id))
    if approved_only:
        count_stmt = count_stmt.where(Post.is_approved == True)
    if destination_id:
        count_stmt = count_stmt.where(Post.destination_id == destination_id)
    if featured_only:
        count_stmt = count_stmt.where(Post.is_featured == True)
    count_result = await db.execute(count_stmt)
    total = count_result.scalar() or 0

    # Sort
    if sort_by == "likes":
        stmt = stmt.order_by(desc(Post.likes_count))
    elif sort_by == "comments":
        stmt = stmt.order_by(desc(Post.comments_count))
    else:
        stmt = stmt.order_by(desc(Post.created_at))

    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    rows = result.all()

    items = []
    for post, first_name, last_name in rows:
        d = to_dict(post)
        full_name = f"{first_name or ''} {last_name or ''}".strip()
        d["user_name"] = full_name or "Community Member"
        items.append(d)

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": items,
    }


@router.get("/posts/{post_id}")
async def get_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get post details with comments."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    return to_dict(post)


@router.put("/posts/{post_id}")
async def update_post(
    post_id: UUID,
    update: PostUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update post (owner only)."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    # Check ownership
    if post.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to update this post",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(post, field, value)

    await db.commit()
    await db.refresh(post)

    return to_dict(post)


@router.delete("/posts/{post_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete post (owner or staff only)."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    # Check ownership
    if post.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to delete this post",
        )

    await db.delete(post)
    await db.commit()

    return None


@router.post("/posts/{post_id}/like", status_code=status.HTTP_200_OK)
async def like_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Like a post."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    post.likes_count = (post.likes_count or 0) + 1
    await db.commit()

    return {"message": "Post liked successfully", "likes_count": post.likes_count}


@router.post("/posts/{post_id}/flag", status_code=status.HTTP_200_OK)
async def flag_post(
    post_id: UUID,
    reason: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Flag post for moderation."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    post.is_flagged = True
    await db.commit()

    return {"message": "Post flagged for review", "reason": reason}


# Endpoints - Comments
@router.post("/posts/{post_id}/comments", status_code=status.HTTP_201_CREATED)
async def create_comment(
    post_id: UUID,
    comment_data: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create comment on post."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    comment = Comment(
        post_id=post_id,
        user_id=current_user.id,
        **comment_data.model_dump(),
        is_approved=True,  # Auto-approve for now
    )
    db.add(comment)

    # Update post comment count
    post.comments_count = (post.comments_count or 0) + 1

    await db.commit()
    await db.refresh(comment)

    return to_dict(comment)


@router.get("/posts/{post_id}/comments")
async def get_post_comments(
    post_id: UUID,
    limit: int = Query(50, ge=1, le=200),
    db: AsyncSession = Depends(get_db),
):
    """Get comments for a post."""
    stmt = (
        select(Comment, User.first_name, User.last_name)
        .join(User, Comment.user_id == User.id, isouter=True)
        .where(
            and_(
                Comment.post_id == post_id,
                Comment.is_approved == True,
            )
        )
        .order_by(desc(Comment.created_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    rows = result.all()

    items = []
    for comment, first_name, last_name in rows:
        d = to_dict(comment)
        full_name = f"{first_name or ''} {last_name or ''}".strip()
        d["user_name"] = full_name or "Community Member"
        items.append(d)

    return items


@router.put("/comments/{comment_id}")
async def update_comment(
    comment_id: UUID,
    update: CommentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update comment (owner only)."""
    stmt = select(Comment).where(Comment.id == comment_id)
    result = await db.execute(stmt)
    comment = result.scalars().first()

    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    # Check ownership
    if comment.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to update this comment",
        )

    comment.content = update.content
    await db.commit()
    await db.refresh(comment)

    return to_dict(comment)


@router.delete("/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_comment(
    comment_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete comment (owner or staff only)."""
    stmt = select(Comment).where(Comment.id == comment_id)
    result = await db.execute(stmt)
    comment = result.scalars().first()

    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    # Check ownership
    if comment.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have permission to delete this comment",
        )

    # Update post comment count
    post_stmt = select(Post).where(Post.id == comment.post_id)
    post_result = await db.execute(post_stmt)
    post = post_result.scalars().first()
    if post:
        post.comments_count = max(0, (post.comments_count or 0) - 1)

    await db.delete(comment)
    await db.commit()

    return None


@router.post("/comments/{comment_id}/like", status_code=status.HTTP_200_OK)
async def like_comment(
    comment_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Like a comment."""
    stmt = select(Comment).where(Comment.id == comment_id)
    result = await db.execute(stmt)
    comment = result.scalars().first()

    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    comment.likes_count = (comment.likes_count or 0) + 1
    await db.commit()

    return {"message": "Comment liked successfully", "likes_count": comment.likes_count}


# Endpoints - Moderation
@router.put("/posts/{post_id}/approve", status_code=status.HTTP_200_OK)
async def approve_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Approve post (staff only)."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    post.is_approved = True
    await db.commit()

    return {"message": "Post approved"}


@router.put("/posts/{post_id}/reject", status_code=status.HTTP_200_OK)
async def reject_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Reject post (staff only) — sets is_approved=False."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    post.is_approved = False
    await db.commit()

    return {"message": "Post rejected"}


@router.put("/posts/{post_id}/feature", status_code=status.HTTP_200_OK)
async def feature_post(
    post_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Feature a post (staff only)."""
    stmt = select(Post).where(Post.id == post_id)
    result = await db.execute(stmt)
    post = result.scalars().first()

    if not post:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Post not found",
        )

    post.is_featured = True
    await db.commit()

    return {"message": "Post featured"}


@router.put("/comments/{comment_id}/approve", status_code=status.HTTP_200_OK)
async def approve_comment(
    comment_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.CONTENT_MANAGER, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Approve comment (staff only)."""
    stmt = select(Comment).where(Comment.id == comment_id)
    result = await db.execute(stmt)
    comment = result.scalars().first()

    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Comment not found",
        )

    comment.is_approved = True
    await db.commit()

    return {"message": "Comment approved"}
