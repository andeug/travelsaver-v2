from fastapi import APIRouter, HTTPException, status

router = APIRouter()

@router.get("/users")
async def list_admin_users(skip: int = 0, limit: int = 20):
    """List all users (admin)."""
    return {"users": [], "total": 0}

@router.get("/statistics")
async def get_admin_statistics():
    """Get admin statistics."""
    return {"total_users": 0, "total_revenue": 0}

@router.post("/maintenance")
async def trigger_maintenance(data: dict):
    """Trigger maintenance mode."""
    return {"status": "maintenance_scheduled"}
