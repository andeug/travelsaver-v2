"""Enterprise security: JWT, password hashing, role-based access control."""
import re
import string
import secrets
import uuid
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, List
from functools import wraps

import httpx
from jose import JWTError, jwt, jwk
from jose.utils import base64url_decode
from passlib.context import CryptContext
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer

from app.core.config import settings

logger = logging.getLogger(__name__)

# bcrypt with explicit rounds for consistent cost factor across environments
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=12)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl=f"{settings.API_V1_PREFIX}/auth/login")


def validate_password_strength(password: str) -> None:
    """Enforce minimum password complexity beyond the 8-char Pydantic check.

    Raises ValueError with a descriptive message if the password is too weak.
    """
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long")
    if not re.search(r"[A-Z]", password):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", password):
        raise ValueError("Password must contain at least one lowercase letter")
    if not re.search(r"\d", password):
        raise ValueError("Password must contain at least one digit")


def hash_password(password: str) -> str:
    validate_password_strength(password)
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.setdefault("type", "access")
    to_encode["exp"] = expire
    to_encode["iat"] = datetime.now(timezone.utc)
    to_encode.setdefault("jti", str(uuid.uuid4()))
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(data: dict, expires_delta: timedelta | None = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    )
    to_encode.update({
        "exp": expire,
        "type": "refresh",
        "iat": datetime.now(timezone.utc),
        "jti": str(uuid.uuid4()),
    })
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
        return payload
    except JWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_roles(allowed_roles: List[str]):
    """Decorator for role-based access control."""
    def decorator(func):
        @wraps(func)
        async def wrapper(*args, **kwargs):
            user = kwargs.get("current_user")
            if user and user.role.value not in allowed_roles:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Insufficient permissions"
                )
            return await func(*args, **kwargs)
        return wrapper
    return decorator


# ── Social Auth Token Verification ───────────────────────────────────────

# Cache for provider JWKS (public keys) to avoid fetching on every request
_jwks_cache: dict[str, dict] = {}

GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs"
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"
GOOGLE_ISSUERS = ("https://accounts.google.com", "accounts.google.com")
APPLE_ISSUER = "https://appleid.apple.com"


async def _fetch_jwks(url: str) -> dict:
    """Fetch JSON Web Key Set from a provider URL, with in-memory caching."""
    if url in _jwks_cache:
        return _jwks_cache[url]
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            _jwks_cache[url] = resp.json()
            return _jwks_cache[url]
    except Exception as exc:
        logger.warning("Failed to fetch JWKS from %s: %s", url, exc)
        return {}


def _find_jwk(jwks: dict, kid: str) -> Optional[dict]:
    """Find a specific key by kid in a JWKS."""
    for key in jwks.get("keys", []):
        if key.get("kid") == kid:
            return key
    return None


async def verify_social_id_token(provider: str, id_token: str) -> dict:
    """Verify a social provider id_token and return its claims.

    For Google and Apple, fetches the provider's public JWKS and verifies
    the token signature, issuer, and expiry. If provider client IDs are not
    configured (development mode), falls back to unverified decoding with a
    warning.

    Returns the decoded claims dict on success.
    Raises HTTPException on failure.
    """
    import base64
    import json as _json

    # Determine if we can do full verification
    if provider == "google":
        client_id = settings.GOOGLE_OAUTH_CLIENT_ID
        jwks_url = GOOGLE_JWKS_URL
    elif provider == "apple":
        client_id = settings.APPLE_CLIENT_ID
        jwks_url = APPLE_JWKS_URL
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported provider.",
        )

    # If client ID is configured, do full cryptographic verification
    if client_id:
        try:
            jwks = await _fetch_jwks(jwks_url)
            if not jwks:
                raise ValueError("Could not fetch provider public keys")

            # Extract kid from token header
            header_b64 = id_token.split(".")[0]
            padding = 4 - len(header_b64) % 4
            if padding != 4:
                header_b64 += "=" * padding
            header = _json.loads(base64.urlsafe_b64decode(header_b64))
            kid = header.get("kid")

            key_data = _find_jwk(jwks, kid)
            if not key_data:
                # Invalidate cache and retry once (keys may have rotated)
                _jwks_cache.pop(jwks_url, None)
                jwks = await _fetch_jwks(jwks_url)
                key_data = _find_jwk(jwks, kid)
                if not key_data:
                    raise ValueError(f"No matching key found for kid={kid}")

            # Verify signature + claims
            claims = jwt.decode(
                id_token,
                key_data,
                algorithms=["RS256"],
                audience=client_id,
                issuer=GOOGLE_ISSUERS if provider == "google" else APPLE_ISSUER,
            )
            return claims

        except JWTError as exc:
            logger.warning("Social token verification failed for %s: %s", provider, exc)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired social authentication token.",
            )
        except Exception as exc:
            logger.warning("Social token verification error for %s: %s", provider, exc)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Could not verify social authentication token.",
            )
    else:
        # Development fallback: decode without verification
        logger.warning(
            "Social auth for %s: No client ID configured — decoding token WITHOUT "
            "signature verification. Set %s in environment for production.",
            provider,
            "GOOGLE_OAUTH_CLIENT_ID" if provider == "google" else "APPLE_CLIENT_ID",
        )
        try:
            parts = id_token.split(".")
            if len(parts) < 2:
                raise ValueError("Malformed JWT")
            payload_b64 = parts[1]
            padding = 4 - len(payload_b64) % 4
            if padding != 4:
                payload_b64 += "=" * padding
            return _json.loads(base64.urlsafe_b64decode(payload_b64))
        except Exception as exc:
            logger.warning("Failed to decode social id_token: %s", exc)
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or malformed id_token.",
            )


def generate_social_auth_password() -> str:
    """Generate a random password that satisfies validate_password_strength().

    Guarantees at least one uppercase, one lowercase, one digit, then fills
    the rest with random choices from all allowed characters.
    """
    # Ensure at least one of each required character type
    required = [
        secrets.choice(string.ascii_uppercase),
        secrets.choice(string.ascii_lowercase),
        secrets.choice(string.digits),
    ]
    # Fill remaining 29 chars from full alphabet
    pool = string.ascii_letters + string.digits
    remaining = [secrets.choice(pool) for _ in range(29)]
    # Combine and shuffle
    password_chars = required + remaining
    # Fisher-Yates shuffle via secrets
    for i in range(len(password_chars) - 1, 0, -1):
        j = secrets.randbelow(i + 1)
        password_chars[i], password_chars[j] = password_chars[j], password_chars[i]
    return "".join(password_chars)
