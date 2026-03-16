from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr

router = APIRouter()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


@router.post("/login", response_model=TokenResponse)
async def login(request: LoginRequest):
    """User login endpoint."""
    return {
        "access_token": "mock_access_token",
        "refresh_token": "mock_refresh_token"
    }


@router.post("/logout")
async def logout():
    """User logout endpoint."""
    return {"message": "Logged out successfully"}
