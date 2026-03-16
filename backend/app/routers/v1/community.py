from fastapi import APIRouter

router = APIRouter()

@router.get("/posts")
async def list_community_posts(skip: int = 0, limit: int = 20):
    """List community posts."""
    return {"posts": [], "total": 0}

@router.post("/posts")
async def create_community_post(data: dict):
    """Create community post."""
    return {"post_id": "post_123", "status": "published"}

@router.get("/users")
async def list_community_users(skip: int = 0, limit: int = 20):
    """List community users."""
    return {"users": [], "total": 0}
