from fastapi import APIRouter

router = APIRouter()

@router.get("/goals")
async def list_savings_goals():
    """List savings goals."""
    return {"goals": [], "total": 0}

@router.post("/goals")
async def create_savings_goal(data: dict):
    """Create new savings goal."""
    return {"goal_id": "goal_123", "status": "created"}

@router.get("/dashboard")
async def get_savings_dashboard():
    """Get savings dashboard."""
    return {"total_saved": 0, "goals": [], "progress": 0}
