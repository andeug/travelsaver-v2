from fastapi import APIRouter

router = APIRouter()

@router.get("/")
async def list_guides(skip: int = 0, limit: int = 20):
    """List travel guides."""
    return {"guides": [], "total": 0}

@router.get("/{guide_id}")
async def get_guide(guide_id: str):
    """Get guide details."""
    return {"guide_id": guide_id, "title": "Guide Title", "content": ""}
