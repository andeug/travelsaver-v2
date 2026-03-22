"""Enterprise support endpoints: tickets, FAQs, live chat."""
import uuid
from datetime import datetime
from typing import Optional
from uuid import UUID

import os
import aiofiles
from fastapi import APIRouter, Depends, HTTPException, status, Query, UploadFile, File
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, desc, and_, or_

from app.core.database import get_db
from app.models.support import (
    Ticket,
    TicketMessage,
    TicketStatus,
    TicketPriority,
    TicketCategory,
    FAQ,
    LiveChatSession,
    ChatMessage,
)
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.api.v1.utils import to_dict

router = APIRouter(prefix="/support", tags=["support"])




# Request/Response Schemas
class TicketCreate(BaseModel):
    subject: str
    description: str
    priority: str = "medium"
    category: str = "general"


class TicketUpdate(BaseModel):
    status: Optional[str] = None
    priority: Optional[str] = None
    assigned_to: Optional[UUID] = None


class TicketMessageCreate(BaseModel):
    content: str
    is_internal_note: bool = False
    attachment_url: Optional[str] = None


class TicketMessageResponse(BaseModel):
    id: UUID
    ticket_id: UUID
    sender_id: UUID
    content: str
    is_internal_note: bool
    attachment_url: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class TicketResponse(BaseModel):
    id: UUID
    user_id: UUID
    assigned_to: Optional[UUID]
    subject: str
    description: str
    status: str
    priority: str
    category: str
    ticket_number: str
    resolved_at: Optional[datetime]
    closed_at: Optional[datetime]
    satisfaction_rating: Optional[int]
    created_at: datetime
    messages: Optional[list[TicketMessageResponse]]

    class Config:
        from_attributes = True


class FAQResponse(BaseModel):
    id: UUID
    question: str
    answer: str
    category: str
    sort_order: int
    is_published: bool
    view_count: int
    helpful_count: int
    created_at: datetime

    class Config:
        from_attributes = True


class LiveChatMessageCreate(BaseModel):
    content: str
    message_type: str = "text"


class ChatMessageResponse(BaseModel):
    id: UUID
    session_id: UUID
    sender_id: UUID
    content: str
    message_type: str
    created_at: datetime

    class Config:
        from_attributes = True


class LiveChatSessionResponse(BaseModel):
    id: UUID
    user_id: UUID
    agent_id: Optional[UUID]
    status: str
    started_at: datetime
    ended_at: Optional[datetime]
    satisfaction_rating: Optional[int]
    messages: Optional[list[ChatMessageResponse]]

    class Config:
        from_attributes = True


class PaginatedResponse(BaseModel):
    total: int
    skip: int
    limit: int
    items: list


# Endpoints - Tickets
@router.post("/tickets", status_code=status.HTTP_201_CREATED)
async def create_ticket(
    ticket_data: TicketCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a support ticket."""
    # Generate ticket number
    ticket_num = f"TK{datetime.now().strftime('%Y%m%d')}{uuid.uuid4().hex[:6].upper()}"

    ticket = Ticket(
        user_id=current_user.id,
        subject=ticket_data.subject,
        description=ticket_data.description,
        priority=ticket_data.priority,
        category=ticket_data.category,
        ticket_number=ticket_num,
        status=TicketStatus.OPEN,
    )
    db.add(ticket)
    await db.commit()
    await db.refresh(ticket)

    return to_dict(ticket)


@router.get("/tickets")
async def list_tickets(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    priority: Optional[str] = None,
    category: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List support tickets."""
    stmt = select(Ticket)

    # Users can only see their own tickets unless they're staff
    if not current_user.is_staff:
        stmt = stmt.where(Ticket.user_id == current_user.id)

    if status:
        stmt = stmt.where(Ticket.status == status)

    if priority:
        stmt = stmt.where(Ticket.priority == priority)

    if category:
        stmt = stmt.where(Ticket.category == category)

    # Count total (apply same user filter)
    count_stmt = select(func.count(Ticket.id))
    if not current_user.is_staff:
        count_stmt = count_stmt.where(Ticket.user_id == current_user.id)
    if status:
        count_stmt = count_stmt.where(Ticket.status == status)
    if priority:
        count_stmt = count_stmt.where(Ticket.priority == priority)
    if category:
        count_stmt = count_stmt.where(Ticket.category == category)
    count_result = await db.execute(count_stmt)
    total = count_result.scalar()

    stmt = stmt.order_by(desc(Ticket.created_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    tickets = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(t) for t in tickets],
    }


@router.get("/tickets/{ticket_id}")
async def get_ticket(
    ticket_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get ticket details."""
    stmt = select(Ticket).where(Ticket.id == ticket_id)
    result = await db.execute(stmt)
    ticket = result.scalars().first()

    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )

    # Check permissions
    if ticket.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this ticket",
        )

    return to_dict(ticket)


@router.put("/tickets/{ticket_id}")
async def update_ticket(
    ticket_id: UUID,
    update: TicketUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update ticket (staff only)."""
    stmt = select(Ticket).where(Ticket.id == ticket_id)
    result = await db.execute(stmt)
    ticket = result.scalars().first()

    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )

    # Only staff can update
    if not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only support staff can update tickets",
        )

    update_data = update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(ticket, field, value)

    await db.commit()
    await db.refresh(ticket)

    return to_dict(ticket)


@router.post("/tickets/{ticket_id}/messages", status_code=status.HTTP_201_CREATED)
async def add_ticket_message(
    ticket_id: UUID,
    message_data: TicketMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add message to ticket."""
    stmt = select(Ticket).where(Ticket.id == ticket_id)
    result = await db.execute(stmt)
    ticket = result.scalars().first()

    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )

    # Check permissions
    if ticket.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this ticket",
        )

    message = TicketMessage(
        ticket_id=ticket_id,
        sender_id=current_user.id,
        content=message_data.content,
        is_internal_note=message_data.is_internal_note,
        attachment_url=message_data.attachment_url,
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)

    return to_dict(message)


@router.get("/tickets/{ticket_id}/messages")
async def get_ticket_messages(
    ticket_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get messages for a ticket."""
    stmt = select(Ticket).where(Ticket.id == ticket_id)
    result = await db.execute(stmt)
    ticket = result.scalars().first()

    if not ticket:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Ticket not found",
        )

    # Check permissions
    if ticket.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this ticket",
        )

    msg_stmt = (
        select(TicketMessage)
        .where(TicketMessage.ticket_id == ticket_id)
        .order_by(TicketMessage.created_at)
    )
    msg_result = await db.execute(msg_stmt)
    messages = msg_result.scalars().all()

    # Enrich with sender_name, sender_type (user vs agent)
    sender_ids = list({m.sender_id for m in messages})
    sender_info: dict = {}
    if sender_ids:
        users_stmt = select(User).where(User.id.in_(sender_ids))
        users_result = await db.execute(users_stmt)
        for u in users_result.scalars().all():
            sender_info[u.id] = {
                "name": f"{u.first_name} {u.last_name}",
                "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            }

    result_items = []
    for m in messages:
        d = to_dict(m)
        info = sender_info.get(m.sender_id, {"name": "Unknown", "role": "user"})
        is_customer = m.sender_id == ticket.user_id
        d["sender_name"] = info["name"]
        d["sender_type"] = "user" if is_customer else "agent"
        d["sender_role"] = info["role"]
        result_items.append(d)

    return result_items


# Endpoints - File Upload
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "uploads", "support")
ALLOWED_TYPES = {"image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf", "text/plain"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_support_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """Upload a file for support tickets or chat.

    Returns the file URL that can be passed as attachment_url in messages.
    Supports images (JPEG, PNG, GIF, WebP), PDFs, and text files up to 10MB.
    """
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File type not allowed. Supported: images, PDF, text.",
        )

    content = await file.read()
    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File too large. Maximum size is 10MB.",
        )

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    ext = os.path.splitext(file.filename or "file")[1] or ".bin"
    safe_name = f"{uuid.uuid4().hex}{ext}"
    file_path = os.path.join(UPLOAD_DIR, safe_name)

    async with aiofiles.open(file_path, "wb") as f:
        await f.write(content)

    from app.core.config import settings
    file_url = f"{settings.BACKEND_URL}/uploads/support/{safe_name}"

    return {"url": file_url, "filename": file.filename, "size": len(content), "content_type": file.content_type}


# Endpoints - FAQs
@router.get("/faqs")
async def list_faqs(
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    category: Optional[str] = None,
    search: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
):
    """List FAQs."""
    stmt = select(FAQ).where(FAQ.is_published == True)

    if category:
        stmt = stmt.where(FAQ.category.ilike(f"%{category}%"))

    if search:
        stmt = stmt.where(
            or_(
                FAQ.question.ilike(f"%{search}%"),
                FAQ.answer.ilike(f"%{search}%"),
            )
        )

    # Count total
    count_result = await db.execute(select(func.count(FAQ.id)))
    total = count_result.scalar()

    stmt = (
        stmt
        .order_by(FAQ.sort_order, desc(FAQ.created_at))
        .offset(skip)
        .limit(limit)
    )
    result = await db.execute(stmt)
    faqs = result.scalars().all()

    return {
        "total": total,
        "skip": skip,
        "limit": limit,
        "items": [to_dict(f) for f in faqs],
    }


@router.get("/faqs/{faq_id}")
async def get_faq(
    faq_id: UUID,
    db: AsyncSession = Depends(get_db),
):
    """Get FAQ details."""
    stmt = select(FAQ).where(FAQ.id == faq_id)
    result = await db.execute(stmt)
    faq = result.scalars().first()

    if not faq:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="FAQ not found",
        )

    faq.view_count = (faq.view_count or 0) + 1
    await db.commit()

    return to_dict(faq)


@router.post("/faqs", status_code=status.HTTP_201_CREATED)
async def create_faq(
    question: str = Query(...),
    answer: str = Query(...),
    category: str = "general",
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPPORT_AGENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Create FAQ (staff only)."""
    faq = FAQ(
        question=question,
        answer=answer,
        category=category,
        is_published=False,
    )
    db.add(faq)
    await db.commit()
    await db.refresh(faq)

    return to_dict(faq)


@router.put("/faqs/{faq_id}")
async def update_faq(
    faq_id: UUID,
    question: Optional[str] = None,
    answer: Optional[str] = None,
    category: Optional[str] = None,
    is_published: Optional[bool] = None,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPPORT_AGENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Update FAQ (staff only)."""
    stmt = select(FAQ).where(FAQ.id == faq_id)
    result = await db.execute(stmt)
    faq = result.scalars().first()
    if not faq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="FAQ not found")
    if question is not None:
        faq.question = question
    if answer is not None:
        faq.answer = answer
    if category is not None:
        faq.category = category
    if is_published is not None:
        faq.is_published = is_published
    await db.commit()
    await db.refresh(faq)
    return to_dict(faq)


@router.delete("/faqs/{faq_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_faq(
    faq_id: UUID,
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """Delete FAQ (admin only)."""
    stmt = select(FAQ).where(FAQ.id == faq_id)
    result = await db.execute(stmt)
    faq = result.scalars().first()
    if not faq:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="FAQ not found")
    await db.delete(faq)
    await db.commit()
    return None


@router.get("/chat/my-sessions")
async def list_my_chat_sessions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List current user's own chat sessions (most recent first)."""
    stmt = (
        select(LiveChatSession)
        .where(LiveChatSession.user_id == current_user.id)
        .order_by(desc(LiveChatSession.started_at))
        .limit(20)
    )
    result = await db.execute(stmt)
    sessions = result.scalars().all()

    items = []
    for s in sessions:
        d = to_dict(s)
        if "started_at" in d:
            d["created_at"] = d["started_at"]
        msg_count_stmt = select(func.count(ChatMessage.id)).where(ChatMessage.session_id == s.id)
        msg_count = (await db.execute(msg_count_stmt)).scalar() or 0
        d["message_count"] = msg_count
        items.append(d)

    return {"items": items}


# Endpoints - Live Chat
@router.get("/chat/sessions")
async def list_chat_sessions(
    status_filter: Optional[str] = Query(None, alias="status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
    _: User = Depends(require_role(UserRole.SUPPORT_AGENT, UserRole.ADMIN, UserRole.SUPER_ADMIN)),
):
    """List live chat sessions (staff only)."""
    from sqlalchemy.orm import selectinload as sl

    stmt = select(LiveChatSession)
    if status_filter:
        stmt = stmt.where(LiveChatSession.status == status_filter)

    count_stmt = select(func.count(LiveChatSession.id))
    if status_filter:
        count_stmt = count_stmt.where(LiveChatSession.status == status_filter)
    total = (await db.execute(count_stmt)).scalar() or 0

    stmt = stmt.options(sl(LiveChatSession.user)).order_by(desc(LiveChatSession.started_at)).offset(skip).limit(limit)
    result = await db.execute(stmt)
    sessions = result.scalars().all()

    items = []
    for s in sessions:
        d = to_dict(s)
        # Add created_at alias for started_at (frontend expects created_at)
        if "started_at" in d:
            d["created_at"] = d["started_at"]
        if s.user:
            d["user_name"] = f"{s.user.first_name} {s.user.last_name}"
            d["user_email"] = s.user.email
        # Count messages for this session
        msg_count_stmt = select(func.count(ChatMessage.id)).where(ChatMessage.session_id == s.id)
        msg_count = (await db.execute(msg_count_stmt)).scalar() or 0
        d["message_count"] = msg_count
        items.append(d)

    return {"total": total, "skip": skip, "limit": limit, "items": items}


@router.post("/chat/sessions", status_code=status.HTTP_201_CREATED)
async def create_chat_session(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get or create a live chat session. Each user gets one continuous conversation."""
    # Look for existing active or waiting session
    existing_stmt = (
        select(LiveChatSession)
        .where(
            LiveChatSession.user_id == current_user.id,
            LiveChatSession.status.in_(["active", "waiting"]),
        )
        .order_by(desc(LiveChatSession.started_at))
        .limit(1)
    )
    existing = (await db.execute(existing_stmt)).scalars().first()
    if existing:
        d = to_dict(existing)
        if "started_at" in d:
            d["created_at"] = d["started_at"]
        return d

    # No active session — create a new one
    session = LiveChatSession(
        user_id=current_user.id,
        status="waiting",
    )
    db.add(session)
    await db.commit()
    await db.refresh(session)

    d = to_dict(session)
    if "started_at" in d:
        d["created_at"] = d["started_at"]
    return d


@router.get("/chat/sessions/{session_id}")
async def get_chat_session(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get live chat session details."""
    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        )

    # Check permissions
    if session.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this chat session",
        )

    return to_dict(session)


@router.post("/chat/sessions/{session_id}/messages", status_code=status.HTTP_201_CREATED)
async def send_chat_message(
    session_id: UUID,
    message_data: LiveChatMessageCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Send message in chat session."""
    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        )

    # Check permissions
    if session.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this chat session",
        )

    message = ChatMessage(
        session_id=session_id,
        sender_id=current_user.id,
        content=message_data.content,
        message_type=message_data.message_type,
    )
    db.add(message)
    await db.commit()
    await db.refresh(message)

    d = to_dict(message)
    d["sender_name"] = f"{current_user.first_name} {current_user.last_name}"
    return d


@router.get("/chat/sessions/{session_id}/messages")
async def get_chat_messages(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get messages from chat session."""
    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        )

    # Check permissions
    if session.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this chat session",
        )

    msg_stmt = (
        select(ChatMessage)
        .where(ChatMessage.session_id == session_id)
        .order_by(ChatMessage.created_at)
    )
    msg_result = await db.execute(msg_stmt)
    messages = msg_result.scalars().all()

    # Enrich messages with sender_name and sender_type
    sender_ids = list({m.sender_id for m in messages})
    sender_map: dict[uuid.UUID, dict] = {}
    if sender_ids:
        users_stmt = select(User).where(User.id.in_(sender_ids))
        users_result = await db.execute(users_stmt)
        for u in users_result.scalars().all():
            sender_map[u.id] = {
                "name": f"{u.first_name} {u.last_name}",
                "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            }

    # The session's user_id is the customer
    session_user_id = session.user_id

    result_items = []
    for m in messages:
        d = to_dict(m)
        info = sender_map.get(m.sender_id, {"name": "Unknown", "role": "user"})
        is_customer = m.sender_id == session_user_id
        d["sender_name"] = info["name"]
        d["sender_type"] = "user" if is_customer else "agent"
        d["sender_role"] = info["role"]
        result_items.append(d)

    return result_items


@router.put("/chat/sessions/{session_id}/accept", status_code=status.HTTP_200_OK)
async def accept_chat_session(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Accept/claim a waiting chat session (staff only)."""
    if not current_user.is_staff:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only staff can accept chat sessions")

    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")

    session.status = "active"
    session.agent_id = current_user.id
    await db.commit()

    d = to_dict(session)
    if "started_at" in d:
        d["created_at"] = d["started_at"]
    return d


@router.put("/chat/sessions/{session_id}/release", status_code=status.HTTP_200_OK)
async def release_chat_session(
    session_id: UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Release a chat back to the queue so another agent can pick it up."""
    if not current_user.is_staff:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only staff can release chat sessions")

    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Chat session not found")

    session.status = "waiting"
    session.agent_id = None
    await db.commit()

    # Add system message
    msg = ChatMessage(
        session_id=session_id,
        sender_id=current_user.id,
        content=f"{current_user.first_name} has left the chat. Another agent will be with you shortly.",
        message_type="system",
    )
    db.add(msg)
    await db.commit()

    d = to_dict(session)
    if "started_at" in d:
        d["created_at"] = d["started_at"]
    return d


@router.put("/chat/sessions/{session_id}/close", status_code=status.HTTP_200_OK)
async def close_chat_session(
    session_id: UUID,
    satisfaction_rating: Optional[int] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Close a chat session."""
    stmt = select(LiveChatSession).where(LiveChatSession.id == session_id)
    result = await db.execute(stmt)
    session = result.scalars().first()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Chat session not found",
        )

    # Check permissions
    if session.user_id != current_user.id and not current_user.is_staff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You don't have access to this chat session",
        )

    session.status = "closed"
    session.ended_at = datetime.now()
    if satisfaction_rating:
        session.satisfaction_rating = satisfaction_rating

    await db.commit()

    return {"message": "Chat session closed successfully"}
