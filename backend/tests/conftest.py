import asyncio
import os
from typing import AsyncGenerator

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.config import settings
from app.db.base import Base
from app.main import app
from app.models.user import User
from app.models.wallet import Wallet
from app.core.security import hash_password, create_access_token


# Use test database URL
TEST_DATABASE_URL = os.getenv(
    "TEST_DATABASE_URL",
    "sqlite+aiosqlite:///:memory:"
)


@pytest.fixture(scope="session")
def event_loop():
    """Create an event loop for the test session."""
    loop = asyncio.get_event_loop_policy().new_event_loop()
    yield loop
    loop.close()


@pytest.fixture(scope="session")
async def engine():
    """Create async SQLAlchemy engine for tests."""
    engine = create_async_engine(
        TEST_DATABASE_URL,
        echo=False,
        poolclass=NullPool,
        future=True,
    )

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    yield engine

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)

    await engine.dispose()


@pytest.fixture
async def db_session(engine) -> AsyncGenerator[AsyncSession, None]:
    """Create a database session for each test."""
    async with AsyncSession(engine, expire_on_commit=False) as session:
        yield session
        await session.rollback()


@pytest.fixture
async def test_user(db_session: AsyncSession) -> User:
    """Create a test user."""
    user = User(
        email="test@example.com",
        password_hash=hash_password("TestPassword123!"),
        first_name="Test",
        last_name="User",
        phone="+1234567890",
        is_email_verified=True,
        is_active=True,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def test_user_2(db_session: AsyncSession) -> User:
    """Create a second test user."""
    user = User(
        email="test2@example.com",
        password_hash=hash_password("TestPassword123!"),
        first_name="Test",
        last_name="User2",
        phone="+1987654321",
        is_email_verified=True,
        is_active=True,
    )
    db_session.add(user)
    await db_session.commit()
    await db_session.refresh(user)
    return user


@pytest.fixture
async def test_user_wallet(db_session: AsyncSession, test_user: User) -> Wallet:
    """Create a wallet for the test user."""
    wallet = Wallet(
        user_id=test_user.id,
        balance=5000.00,
        currency="USD",
    )
    db_session.add(wallet)
    await db_session.commit()
    await db_session.refresh(wallet)
    return wallet


@pytest.fixture
def auth_headers(test_user: User) -> dict:
    """Generate authorization headers with test user token."""
    access_token = create_access_token(test_user.id)
    return {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }


@pytest.fixture
def auth_headers_2(test_user_2: User) -> dict:
    """Generate authorization headers with second test user token."""
    access_token = create_access_token(test_user_2.id)
    return {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
    }


@pytest.fixture
async def async_client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """Create an async HTTP client for testing."""
    async with AsyncClient(app=app, base_url="http://test") as client:
        yield client


@pytest.fixture
async def seed_destinations(db_session: AsyncSession):
    """Seed test destinations."""
    from app.models.destination import Destination

    destinations = [
        Destination(
            name="Paris, France",
            slug="paris-france",
            description="The City of Light",
            location="Paris, France",
            latitude=48.8566,
            longitude=2.3522,
            country="FR",
            category="city",
            rating=4.8,
            image_url="https://example.com/paris.jpg",
        ),
        Destination(
            name="Bali, Indonesia",
            slug="bali-indonesia",
            description="Tropical Island Paradise",
            location="Bali, Indonesia",
            latitude=-8.6705,
            longitude=115.2126,
            country="ID",
            category="beach",
            rating=4.6,
            image_url="https://example.com/bali.jpg",
        ),
        Destination(
            name="Tokyo, Japan",
            slug="tokyo-japan",
            description="Electric Capital",
            location="Tokyo, Japan",
            latitude=35.6762,
            longitude=139.6503,
            country="JP",
            category="city",
            rating=4.7,
            image_url="https://example.com/tokyo.jpg",
        ),
    ]

    for destination in destinations:
        db_session.add(destination)

    await db_session.commit()
    return destinations


@pytest.fixture
async def seed_bookings(db_session: AsyncSession, test_user: User, seed_destinations):
    """Seed test bookings."""
    from app.models.booking import Booking
    from datetime import datetime, timedelta

    destinations = seed_destinations
    check_in = datetime.now().date() + timedelta(days=30)
    check_out = check_in + timedelta(days=7)

    bookings = [
        Booking(
            user_id=test_user.id,
            destination_id=destinations[0].id,
            check_in=check_in,
            check_out=check_out,
            total_price=1500.00,
            currency="USD",
            status="CONFIRMED",
            payment_method="WALLET",
        ),
        Booking(
            user_id=test_user.id,
            destination_id=destinations[1].id,
            check_in=check_in + timedelta(days=60),
            check_out=check_in + timedelta(days=67),
            total_price=2000.00,
            currency="USD",
            status="PENDING",
            payment_method=None,
        ),
    ]

    for booking in bookings:
        db_session.add(booking)

    await db_session.commit()
    return bookings


@pytest.fixture(autouse=True)
async def reset_db(engine):
    """Reset database before each test."""
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)


# Markers for test categorization
def pytest_configure(config):
    config.addinivalue_line("markers", "unit: Mark test as a unit test")
    config.addinivalue_line("markers", "integration: Mark test as an integration test")
    config.addinivalue_line("markers", "auth: Mark test as related to authentication")
    config.addinivalue_line("markers", "booking: Mark test as related to bookings")
    config.addinivalue_line("markers", "wallet: Mark test as related to wallet")
    config.addinivalue_line("markers", "destination: Mark test as related to destinations")
