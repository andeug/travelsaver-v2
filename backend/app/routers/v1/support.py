from fastapi import APIRouter

router = APIRouter()

@router.post("/tickets")
async def create_support_ticket(data: dict):
    """Create support ticket."""
    return {"ticket_id": "ticket_123", "status": "open"}

@router.get("/tickets/{ticket_id}")
async def get_support_ticket(ticket_id: str):
    """Get support ticket."""
    return {"ticket_id": ticket_id, "status": "open"}

@router.get("/faq")
async def get_faq(skip: int = 0, limit: int = 20):
    """Get FAQ."""
    return {"faqs": [], "total": 0}
