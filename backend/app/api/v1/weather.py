"""Destination weather and travel advisory endpoints."""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, desc

from app.core.database import get_db
from app.models.enterprise import DestinationWeather, TravelAdvisory

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("/destinations/{destination_id}")
async def get_weather(destination_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(DestinationWeather).where(DestinationWeather.destination_id == uuid.UUID(destination_id)).order_by(DestinationWeather.date).limit(30)
    result = await db.execute(stmt)
    forecasts = result.scalars().all()
    items = [{"date": f.date.isoformat() if f.date else None, "temp_high": f.temp_high, "temp_low": f.temp_low, "condition": f.condition, "humidity": f.humidity, "wind_speed": f.wind_speed, "rain_chance": f.rain_chance} for f in forecasts]
    # Add summary fields for the website detail page
    today = items[0] if items else None
    return {
        "forecasts": items,
        "temperature": today["temp_high"] if today else None,
        "condition": today["condition"] if today else None,
        "humidity": today["humidity"] if today else None,
        "best_time_to_visit": "Check seasonal forecasts for the best travel window",
    }


@router.get("/destinations/{destination_id}/advisories")
async def get_advisories(destination_id: str, db: AsyncSession = Depends(get_db)):
    stmt = select(TravelAdvisory).where(TravelAdvisory.destination_id == uuid.UUID(destination_id)).order_by(desc(TravelAdvisory.created_at))
    result = await db.execute(stmt)
    advisories = result.scalars().all()
    return {"advisories": [{"id": str(a.id), "type": a.advisory_type, "title": a.title, "description": a.description, "severity": a.severity} for a in advisories]}
