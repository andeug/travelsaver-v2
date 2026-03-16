from fastapi import APIRouter

router = APIRouter()

@router.get("/balance")
async def get_wallet_balance():
    """Get wallet balance."""
    return {"balance": 0, "currency": "USD"}

@router.post("/fund")
async def fund_wallet(data: dict):
    """Fund wallet."""
    return {"transaction_id": "txn_123", "status": "completed"}

@router.get("/transactions")
async def get_wallet_transactions(skip: int = 0, limit: int = 20):
    """Get wallet transactions."""
    return {"transactions": [], "total": 0}
