"""Carbon footprint tracking endpoints."""
import uuid
import math
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.models.enterprise import CarbonFootprint
from app.models.destination import Destination

router = APIRouter(prefix="/carbon", tags=["carbon"])


class CarbonEstimateRequest(BaseModel):
    destination_id: str
    flight_distance_km: float = 0
    hotel_nights: int = 0
    car_rental_days: int = 0


@router.post("/estimate")
async def estimate_carbon(data: CarbonEstimateRequest, db: AsyncSession = Depends(get_db)):
    flight_co2 = round(data.flight_distance_km * 0.255, 2)
    hotel_co2 = round(data.hotel_nights * 21, 2)
    car_co2 = round(data.car_rental_days * 12, 2)
    total = round(flight_co2 + hotel_co2 + car_co2, 2)
    offset_cost = round(total * 50, 0)
    return {"flight_co2_kg": flight_co2, "hotel_co2_kg": hotel_co2, "car_co2_kg": car_co2, "total_co2_kg": total, "offset_cost_kes": offset_cost, "trees_equivalent": round(total / 22, 1)}


@router.get("/my-footprint")
async def my_footprint(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(func.sum(CarbonFootprint.total_co2), func.sum(CarbonFootprint.offset_amount), func.count()).where(CarbonFootprint.user_id == current_user.id)
    result = await db.execute(stmt)
    row = result.first()
    return {"total_co2_kg": row[0] or 0, "total_offset_kes": row[1] or 0, "trip_count": row[2] or 0, "offset_purchased_count": 0}
