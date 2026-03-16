from fastapi import APIRouter

router = APIRouter()

@router.get("/")
async def list_destinations(skip: int = 0, limit: int = 20):
    """List all destinations."""
    return {"destinations": [], "total": 0}

@router.get("/{destination_id}")
async def get_destination(destination_id: str):
    """Get destination details."""
    return {"destination_id": destination_id, "name": "Example Destination"}

@router.post("/")
async def create_destination(data: dict):
    """Create new destination."""
    return {"destination_id": "dest_123", "status": "created"}
