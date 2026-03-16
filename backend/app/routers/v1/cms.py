from fastapi import APIRouter

router = APIRouter()

@router.get("/pages")
async def list_pages(skip: int = 0, limit: int = 20):
    """List CMS pages."""
    return {"pages": [], "total": 0}

@router.get("/pages/{page_id}")
async def get_page(page_id: str):
    """Get page content."""
    return {"page_id": page_id, "title": "Page Title", "content": ""}

@router.post("/pages")
async def create_page(data: dict):
    """Create CMS page."""
    return {"page_id": "page_123", "status": "created"}
