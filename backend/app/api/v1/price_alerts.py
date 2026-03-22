"""Price alerts and price history endpoints."""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import PriceAlert, PriceHistory

router = APIRouter(prefix="/price-alerts", tags=["price-alerts"])


class PriceAlertCreate(BaseModel):
    destination_id: str
    target_price: float


@router.post("")
async def create_alert(data: PriceAlertCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    alert = PriceAlert(user_id=current_user.id, destination_id=uuid.UUID(data.destination_id), target_price=data.target_price)
    db.add(alert)
    await db.flush()
    await db.commit()
    return {"id": str(alert.id), "message": "Price alert created"}


@router.get("")
async def list_alerts(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PriceAlert).where(PriceAlert.user_id == current_user.id).order_by(desc(PriceAlert.created_at))
    result = await db.execute(stmt)
    alerts = result.scalars().all()
    return {"items": [{"id": str(a.id), "destination_id": str(a.destination_id), "target_price": a.target_price, "current_price": a.current_price, "is_triggered": a.is_triggered} for a in alerts]}


@router.delete("/{alert_id}")
async def delete_alert(alert_id: str, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(PriceAlert).where(PriceAlert.id == uuid.UUID(alert_id), PriceAlert.user_id == current_user.id)
    result = await db.execute(stmt)
    alert = result.scalars().first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    await db.delete(alert)
    await db.commit()
    return {"message": "Alert deleted"}


@router.get("/price-history/{destination_id}")
async def get_price_history(destination_id: str, days: int = 90, db: AsyncSession = Depends(get_db)):
    stmt = select(PriceHistory).where(PriceHistory.destination_id == uuid.UUID(destination_id)).order_by(desc(PriceHistory.date)).limit(days)
    result = await db.execute(stmt)
    history = result.scalars().all()
    return {"history": [{"date": h.date.isoformat() if h.date else None, "price": h.price, "season_modifier": h.season_modifier, "demand_modifier": h.demand_modifier} for h in history]}
