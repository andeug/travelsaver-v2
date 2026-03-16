"""Multi-currency exchange rate endpoints."""
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.api.deps import get_current_user, require_role
from app.models.user import User, UserRole
from app.models.enterprise import ExchangeRate

router = APIRouter(prefix="/currency", tags=["currency"])


class RateUpdate(BaseModel):
    from_currency: str
    to_currency: str
    rate: float


@router.get("/rates")
async def get_rates(base: str = "KES", db: AsyncSession = Depends(get_db)):
    stmt = select(ExchangeRate).where(ExchangeRate.from_currency == base)
    result = await db.execute(stmt)
    rates = result.scalars().all()
    return {"base": base, "rates": {r.to_currency: r.rate for r in rates}, "updated_at": rates[0].updated_at.isoformat() if rates else None}


@router.get("/convert")
async def convert(amount: float, from_currency: str = "KES", to_currency: str = "USD", db: AsyncSession = Depends(get_db)):
    if from_currency == to_currency:
        return {"amount": amount, "converted": amount, "from": from_currency, "to": to_currency, "rate": 1.0}
    stmt = select(ExchangeRate).where(ExchangeRate.from_currency == from_currency, ExchangeRate.to_currency == to_currency)
    result = await db.execute(stmt)
    rate_obj = result.scalars().first()
    if not rate_obj:
        # Try reverse
        stmt2 = select(ExchangeRate).where(ExchangeRate.from_currency == to_currency, ExchangeRate.to_currency == from_currency)
        result2 = await db.execute(stmt2)
        reverse = result2.scalars().first()
        if not reverse:
            raise HTTPException(status_code=404, detail=f"Exchange rate not found for {from_currency}/{to_currency}")
        rate = 1.0 / reverse.rate
    else:
        rate = rate_obj.rate
    converted = round(amount * rate, 2)
    return {"amount": amount, "converted": converted, "from": from_currency, "to": to_currency, "rate": round(rate, 6)}


@router.put("/rates")
async def update_rate(
    data: RateUpdate,
    current_user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.FINANCE_MANAGER)),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(ExchangeRate).where(ExchangeRate.from_currency == data.from_currency, ExchangeRate.to_currency == data.to_currency)
    result = await db.execute(stmt)
    rate_obj = result.scalars().first()
    if rate_obj:
        rate_obj.rate = data.rate
        rate_obj.updated_at = datetime.now(timezone.utc)
    else:
        rate_obj = ExchangeRate(from_currency=data.from_currency, to_currency=data.to_currency, rate=data.rate)
        db.add(rate_obj)
    return {"message": "Rate updated", "from": data.from_currency, "to": data.to_currency, "rate": data.rate}
