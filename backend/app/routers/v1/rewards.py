from fastapi import APIRouter

router = APIRouter()

@router.get("/points")
async def get_reward_points():
    """Get user reward points."""
    return {"points": 0, "tier": "bronze"}

@router.get("/redeem")
async def get_redeemable_rewards(skip: int = 0, limit: int = 20):
    """Get redeemable rewards."""
    return {"rewards": [], "total": 0}

@router.post("/redeem/{reward_id}")
async def redeem_reward(reward_id: str):
    """Redeem reward."""
    return {"reward_id": reward_id, "status": "redeemed"}
