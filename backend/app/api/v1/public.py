"""Public endpoints — no authentication required. Newsletter, contact form."""
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel, EmailStr
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc

from app.core.database import get_db
from app.models.enterprise import NewsletterSubscription, ContactSubmission
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.api.v1.utils import to_dict

router = APIRouter(tags=["public"])


# ── Schemas ──────────────────────────────────────────────────────────────

class NewsletterRequest(BaseModel):
    email: EmailStr
    source: str = "website"


class ContactRequest(BaseModel):
    name: str
    email: EmailStr
    subject: str
    message: str


# ── Newsletter ───────────────────────────────────────────────────────────

@router.post("/newsletter/subscribe", status_code=status.HTTP_201_CREATED)
async def newsletter_subscribe(data: NewsletterRequest, db: AsyncSession = Depends(get_db)):
    """Subscribe to the newsletter. Public endpoint."""
    existing = await db.execute(
        select(NewsletterSubscription).where(NewsletterSubscription.email == data.email)
    )
    sub = existing.scalars().first()
    if sub:
        if sub.is_active:
            return {"message": "Already subscribed", "email": data.email}
        sub.is_active = True
        await db.commit()
        return {"message": "Re-subscribed successfully", "email": data.email}

    sub = NewsletterSubscription(email=data.email, source=data.source)
    db.add(sub)
    await db.commit()
    return {"message": "Subscribed successfully", "email": data.email}


@router.post("/newsletter/unsubscribe")
async def newsletter_unsubscribe(data: NewsletterRequest, db: AsyncSession = Depends(get_db)):
    """Unsubscribe from newsletter."""
    result = await db.execute(
        select(NewsletterSubscription).where(NewsletterSubscription.email == data.email)
    )
    sub = result.scalars().first()
    if sub:
        sub.is_active = False
        await db.commit()
    return {"message": "Unsubscribed", "email": data.email}


@router.get("/admin/newsletter/subscribers")
async def list_subscribers(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    active_only: bool = True,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.CONTENT_MANAGER)),
):
    """List newsletter subscribers (admin only)."""
    stmt = select(NewsletterSubscription).order_by(desc(NewsletterSubscription.created_at))
    if active_only:
        stmt = stmt.where(NewsletterSubscription.is_active == True)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar() or 0

    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    subs = result.scalars().all()
    return {
        "items": [to_dict(s) for s in subs],
        "total": total,
    }


# ── Contact Form ─────────────────────────────────────────────────────────

@router.post("/contact", status_code=status.HTTP_201_CREATED)
async def submit_contact(data: ContactRequest, db: AsyncSession = Depends(get_db)):
    """Submit a contact form. Public endpoint — no auth required."""
    submission = ContactSubmission(
        name=data.name,
        email=data.email,
        subject=data.subject,
        message=data.message,
    )
    db.add(submission)
    await db.commit()
    return {"message": "Message received. We'll get back to you shortly.", "id": str(submission.id)}


@router.get("/admin/contact-submissions")
async def list_contact_submissions(
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    status_filter: Optional[str] = Query(None, alias="status"),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUPPORT_AGENT)),
):
    """List contact form submissions (admin only)."""
    stmt = select(ContactSubmission).order_by(desc(ContactSubmission.created_at))
    if status_filter:
        stmt = stmt.where(ContactSubmission.status == status_filter)

    count_stmt = select(func.count()).select_from(stmt.subquery())
    total = (await db.execute(count_stmt)).scalar() or 0

    stmt = stmt.offset(skip).limit(limit)
    result = await db.execute(stmt)
    subs = result.scalars().all()
    return {
        "items": [to_dict(s) for s in subs],
        "total": total,
    }


@router.put("/admin/contact-submissions/{submission_id}")
async def update_contact_submission(
    submission_id: str,
    status_update: str = Query(..., alias="status"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUPPORT_AGENT)),
):
    """Update contact submission status (admin only)."""
    stmt = select(ContactSubmission).where(ContactSubmission.id == uuid.UUID(submission_id))
    result = await db.execute(stmt)
    sub = result.scalars().first()
    if not sub:
        raise HTTPException(status_code=404, detail="Submission not found")
    sub.status = status_update
    sub.replied_by = current_user.id
    await db.commit()
    return to_dict(sub)
