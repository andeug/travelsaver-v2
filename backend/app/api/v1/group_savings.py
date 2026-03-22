"""Group savings (Chama/Harambee) endpoints."""
import uuid
import random
import string
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import GroupSavingsGoal, GroupMember

router = APIRouter(prefix="/group-savings", tags=["group-savings"])


class GroupCreate(BaseModel):
    name: str
    target: float
    destination_id: Optional[str] = None
    deadline: Optional[str] = None


class GroupDepositRequest(BaseModel):
    amount: float


@router.post("")
async def create_group(data: GroupCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    invite_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=8))
    group = GroupSavingsGoal(
        name=data.name, target=data.target, created_by=current_user.id,
        destination_id=uuid.UUID(data.destination_id) if data.destination_id else None,
        invite_code=invite_code,
    )
    db.add(group)
    await db.flush()
    member = GroupMember(group_id=group.id, user_id=current_user.id, role="admin")
    db.add(member)
    await db.commit()
    return {"id": str(group.id), "invite_code": invite_code, "name": data.name}


@router.get("")
async def list_groups(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(GroupSavingsGoal).join(GroupMember).where(GroupMember.user_id == current_user.id)
    result = await db.execute(stmt)
    groups = result.scalars().all()
    return {"items": [{"id": str(g.id), "name": g.name, "target": g.target, "current_amount": g.current_amount, "invite_code": g.invite_code, "status": g.status} for g in groups]}


@router.get("/{group_id}")
async def get_group(group_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(GroupSavingsGoal).where(GroupSavingsGoal.id == uuid.UUID(group_id))
    result = await db.execute(stmt)
    group = result.scalars().first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    member_check = await db.execute(
        select(GroupMember).where(GroupMember.group_id == group.id, GroupMember.user_id == current_user.id)
    )
    if not member_check.scalars().first():
        raise HTTPException(status_code=403, detail="Not a member of this group")
    members_stmt = select(GroupMember, User.first_name, User.last_name).join(User, GroupMember.user_id == User.id).where(GroupMember.group_id == group.id)
    members_result = await db.execute(members_stmt)
    members = [{"user_id": str(m[0].user_id), "name": f"{m[1]} {m[2]}", "role": m[0].role, "contributed": m[0].contributed_amount} for m in members_result.all()]
    return {"id": str(group.id), "name": group.name, "target": group.target, "current_amount": group.current_amount, "invite_code": group.invite_code, "members": members}


@router.post("/join")
async def join_group(invite_code: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(GroupSavingsGoal).where(GroupSavingsGoal.invite_code == invite_code)
    result = await db.execute(stmt)
    group = result.scalars().first()
    if not group:
        raise HTTPException(status_code=404, detail="Invalid invite code")
    existing = await db.execute(select(GroupMember).where(GroupMember.group_id == group.id, GroupMember.user_id == current_user.id))
    if existing.scalars().first():
        raise HTTPException(status_code=400, detail="Already a member")
    member = GroupMember(group_id=group.id, user_id=current_user.id, role="member")
    db.add(member)
    await db.commit()
    return {"message": f"Joined group: {group.name}"}


@router.post("/{group_id}/deposit")
async def group_deposit(group_id: str, data: GroupDepositRequest, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    from app.models.savings import Wallet
    group_stmt = select(GroupSavingsGoal).where(GroupSavingsGoal.id == uuid.UUID(group_id))
    group_result = await db.execute(group_stmt)
    group = group_result.scalars().first()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    wallet_stmt = select(Wallet).where(Wallet.user_id == current_user.id)
    wallet_result = await db.execute(wallet_stmt)
    wallet = wallet_result.scalars().first()
    if not wallet or wallet.balance < data.amount:
        raise HTTPException(status_code=400, detail="Insufficient wallet balance")
    wallet.balance -= data.amount
    group.current_amount += data.amount
    member_stmt = select(GroupMember).where(GroupMember.group_id == group.id, GroupMember.user_id == current_user.id)
    member_result = await db.execute(member_stmt)
    member = member_result.scalars().first()
    if member:
        member.contributed_amount += data.amount
    await db.commit()
    return {"message": f"KES {data.amount:,.0f} deposited to {group.name}", "group_total": group.current_amount}
