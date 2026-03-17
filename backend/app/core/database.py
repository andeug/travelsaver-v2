import logging
from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import (
    create_async_engine,
    AsyncSession,
    async_sessionmaker,
    AsyncEngine
)
from sqlalchemy.orm import declarative_base

from app.core.config import settings

logger = logging.getLogger(__name__)

# Base class for all models
Base = declarative_base()

# Global engine and session factory
engine: AsyncEngine = None
async_session_maker = None


async def init_db() -> None:
    """Initialize database and create tables."""
    global engine, async_session_maker

    try:
        logger.info(f"Initializing database: {settings.DATABASE_URL}")

        # Create async engine -- pool_size/max_overflow are only valid for
        # connection-pool-capable backends (e.g. PostgreSQL).  SQLite uses
        # StaticPool internally and rejects these kwargs.
        engine_kwargs: dict = {
            "echo": settings.DATABASE_ECHO,
            "future": True,
        }
        if "sqlite" not in settings.DATABASE_URL:
            engine_kwargs.update(
                pool_size=settings.DATABASE_POOL_SIZE,
                max_overflow=settings.DATABASE_MAX_OVERFLOW,
                pool_pre_ping=settings.DATABASE_POOL_PRE_PING,
            )

        engine = create_async_engine(settings.DATABASE_URL, **engine_kwargs)

        # Create session factory
        async_session_maker = async_sessionmaker(
            engine,
            class_=AsyncSession,
            expire_on_commit=False,
            future=True,
        )

        # Import all models so they register with Base.metadata
        import app.models  # noqa: F401

        # Create all tables
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
            logger.info("Database tables created successfully")

        # Seed initial data
        await seed_database()

    except Exception as e:
        logger.error(f"Error initializing database: {e}")
        raise


async def seed_database() -> None:
    """Seed initial data into database."""
    try:
        from app.seed import seed_database as run_seed
        async with async_session_maker() as session:
            await run_seed(session)
        logger.info("Database seeding completed")
    except Exception as e:
        logger.error(f"Error seeding database: {e}")


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Get async database session.
    Use as dependency in FastAPI endpoints.
    """
    if async_session_maker is None:
        raise RuntimeError("Database not initialized. Call init_db() first.")

    async with async_session_maker() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


# Alias for backward compatibility
get_async_session = get_db


async def close_db() -> None:
    """Close database connection."""
    global engine

    if engine is not None:
        try:
            await engine.dispose()
            logger.info("Database connection closed")
        except Exception as e:
            logger.error(f"Error closing database: {e}")


# For alembic migrations
def get_db_url() -> str:
    """Get database URL for migrations."""
    return settings.DATABASE_URL
