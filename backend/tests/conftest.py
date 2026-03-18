"""Test fixtures for TravelSaver V2 backend tests."""
import asyncio
import os
import uuid
from datetime import datetime, timezone, timedelta
from typing import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from sqlalchemy.pool import NullPool

from app.core.database import Base, get_db
from app.core.security import hash_password, create_access_token
from app.models.user import User, UserRole, UserProfile
from app.models.savings import Wallet, WalletTransaction, WalletTransactionType, SavingsGoal
from app.models.destination import Destination
from app.models.booking import Booking, BookingStatus, BookingType
from app.models.support import Ticket, TicketMessage, TicketStatus, TicketPriority, TicketCategory, FAQ
from app.models.notification import Notification
from app.models.payment import PaymentTransaction, PaymentMethod
from app.models.guide import TourismGuide, GuideStatus
from app.models.community import Post, Comment
from app.models.reward import Tier
from app.models.content import Page, ThemeConfig
from app.models.communication import NotificationPreference
from app.main import app

# ---------------------------------------------------------------------------
# Disable rate limiting for the entire test session
# ---------------------------------------------------------------------------
from app.api import rate_limit as _rl
_rl.auth_limiter.max_requests = 100_000
_rl.sensitive_limiter.max_requests = 100_000
_rl.read_limiter.max_requests = 100_000
_rl.write_limiter.max_requests = 100_000
_rl.admin_limiter.max_requests = 100_000
_rl.upload_limiter.max_requests = 100_000

TEST_DATABASE_URL = os.getenv(
    "TEST_DATABASE_URL",
    "postgresql+asyncpg://travelsaver:travelsaver@localhost:5434/travelsaver_v2"
)


@pytest_asyncio.fixture(scope="session", loop_scope="session")
async def engine():
    eng = create_async_engine(TEST_DATABASE_URL, echo=False, poolclass=NullPool)
    import app.models  # noqa: F401
    async with eng.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield eng
    await eng.dispose()


@pytest_asyncio.fixture
async def db(engine) -> AsyncGenerator[AsyncSession, None]:
    """Create a session within a SAVEPOINT that rolls back after each test."""
    conn = await engine.connect()
    trans = await conn.begin()
    session = AsyncSession(bind=conn, expire_on_commit=False)

    # Start nested savepoint
    nested = await conn.begin_nested()

    yield session

    # Roll back to savepoint
    if nested.is_active:
        await nested.rollback()
    if trans.is_active:
        await trans.rollback()
    await conn.close()


@pytest_asyncio.fixture
async def client(db: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    async def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()


def _unique_email(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@test.com"


@pytest_asyncio.fixture
async def test_user(db: AsyncSession) -> User:
    user = User(
        email=_unique_email("testuser"),
        hashed_password=hash_password("Password123!"),
        first_name="Test",
        last_name="User",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, phone="+254700000001", country="Kenya", city="Nairobi", tier="silver", points_balance=500)
    db.add(profile)
    np = NotificationPreference(user_id=user.id)
    db.add(np)
    await db.flush()
    return user


@pytest_asyncio.fixture
async def test_user2(db: AsyncSession) -> User:
    user = User(
        email=_unique_email("testuser2"),
        hashed_password=hash_password("Password123!"),
        first_name="Jane",
        last_name="Doe",
        role=UserRole.USER,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, phone="+254700000002", country="Kenya", city="Mombasa")
    db.add(profile)
    await db.flush()
    return user


@pytest_asyncio.fixture
async def admin_user(db: AsyncSession) -> User:
    user = User(
        email=_unique_email("admin"),
        hashed_password=hash_password("Admin123!"),
        first_name="Admin",
        last_name="User",
        role=UserRole.SUPER_ADMIN,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    await db.flush()
    return user


@pytest_asyncio.fixture
async def staff_user(db: AsyncSession) -> User:
    user = User(
        email=_unique_email("support"),
        hashed_password=hash_password("Support123!"),
        first_name="Support",
        last_name="Agent",
        role=UserRole.SUPPORT_AGENT,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya")
    db.add(profile)
    await db.flush()
    return user


@pytest_asyncio.fixture
async def test_wallet(db: AsyncSession, test_user: User) -> Wallet:
    wallet = Wallet(user_id=test_user.id, balance=100000.0, currency="KES", total_deposited=150000.0, total_spent=50000.0)
    db.add(wallet)
    await db.flush()
    return wallet


@pytest_asyncio.fixture
async def test_wallet2(db: AsyncSession, test_user2: User) -> Wallet:
    wallet = Wallet(user_id=test_user2.id, balance=50000.0, currency="KES")
    db.add(wallet)
    await db.flush()
    return wallet


@pytest_asyncio.fixture
async def test_destination(db: AsyncSession) -> Destination:
    d = Destination(
        name="Maasai Mara Test",
        slug=f"maasai-mara-test-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="Witness the Great Migration.",
        short_description="Great Migration safari.",
        price_from=15000.0,
        rating=4.8,
        review_count=120,
        is_featured=True,
        is_active=True,
        latitude=-1.4833,
        longitude=35.1333,
        climate="tropical_savanna",
        best_season="Jul-Oct",
        safety_score=8.5,
    )
    db.add(d)
    await db.flush()
    return d


def auth_headers(user: User) -> dict:
    token = create_access_token(data={"sub": str(user.id)})
    return {"Authorization": f"Bearer {token}"}
