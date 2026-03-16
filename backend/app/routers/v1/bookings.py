from fastapi import APIRouter

router = APIRouter()

@router.get("/")
async def list_bookings(skip: int = 0, limit: int = 20):
    """List user bookings."""
    return {"bookings": [], "total": 0}

@router.post("/")
async def create_booking(data: dict):
    """Create new booking."""
    return {"booking_id": "booking_123", "status": "pending"}

@router.get("/{booking_id}")
async def get_booking(booking_id: str):
    """Get booking details."""
    return {"booking_id": booking_id, "status": "confirmed"}
