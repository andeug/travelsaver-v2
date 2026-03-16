from fastapi import APIRouter

router = APIRouter()

@router.get("/profile")
async def get_profile():
    """Get user profile."""
    return {"user_id": "user_123", "email": "user@example.com"}

@router.put("/profile")
async def update_profile(data: dict):
    """Update user profile."""
    return {"status": "updated"}
