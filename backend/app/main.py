from contextlib import asynccontextmanager
from typing import Any
import logging
import time

import os
from fastapi import FastAPI, HTTPException, Query, WebSocket
from fastapi.staticfiles import StaticFiles
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from prometheus_client import Counter, generate_latest, CONTENT_TYPE_LATEST
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

APP_START_TIME = time.time()

from sqlalchemy import text
from app.core.database import init_db
from app.core.config import settings

from app.middleware.security_headers import SecurityHeadersMiddleware
from app.middleware.validation import InputValidationMiddleware
from app.middleware.audit_log import AuditLogMiddleware

logger = logging.getLogger(__name__)

# Prometheus metrics
request_counter = Counter(
    "travelsaver_requests_total",
    "Total number of HTTP requests",
    ["method", "endpoint", "status"]
)


class PrometheusMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        request_counter.labels(
            method=request.method,
            endpoint=request.url.path,
            status=response.status_code
        ).inc()
        return response


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting up TravelSaver V2 application...")
    try:
        await init_db()
        logger.info("Database initialized and seeded successfully")
    except Exception as e:
        logger.error(f"Error initializing database: {e}")
        raise

    # Start event bus
    from app.events.event_bus import event_bus
    from app.events.handlers import register_all_handlers
    from app.websocket.event_handlers import register_websocket_event_handlers

    register_all_handlers(event_bus)
    register_websocket_event_handlers(event_bus)
    try:
        await event_bus.start_listening()
        logger.info("Event bus started successfully")
    except Exception as e:
        logger.error(f"Error starting event bus: {e}")
        # Non-fatal — the app can run without the event bus if Redis is down

    # Start WebSocket heartbeat loop
    from app.websocket import ws_manager

    await ws_manager.start_heartbeat()
    logger.info("WebSocket heartbeat started")

    yield

    # Shutdown WebSocket heartbeat
    await ws_manager.stop_heartbeat()
    logger.info("WebSocket heartbeat stopped")

    # Shutdown event bus
    try:
        await event_bus.stop()
        logger.info("Event bus stopped")
    except Exception as e:
        logger.error(f"Error stopping event bus: {e}")
    logger.info("Shutting down TravelSaver V2 application...")


app = FastAPI(
    title="TravelSaver API",
    description=(
        "The TravelSaver API is a comprehensive travel booking and savings management platform "
        "that enables users to discover destinations, book trips (hotels, flights, cars), manage "
        "a digital wallet for payments and transfers, set savings goals, earn rewards, and connect "
        "with travel buddies.\n\n"
        "## Key Features\n\n"
        "- **Authentication** -- Register, login, JWT refresh, TOTP-based 2FA, and password management\n"
        "- **Destinations** -- Browse, search, and review travel destinations worldwide\n"
        "- **Bookings** -- Create and manage trip, hotel, flight, and car rental bookings\n"
        "- **Wallet** -- Top-up, pay, transfer funds, and view transaction history\n"
        "- **Savings** -- Set savings goals and track progress toward your next trip\n"
        "- **Rewards** -- Earn points and cashback on bookings; redeem for discounts\n"
        "- **Travel Buddies** -- Find and connect with fellow travelers\n"
        "- **AI Planner** -- AI-powered trip planning and personalized recommendations\n"
        "- **Real-time Chat** -- WebSocket-based live support and community chat\n\n"
        "## Authentication\n\n"
        "Most endpoints require a valid JWT bearer token. Obtain one via `POST /api/v1/auth/login` "
        "and include it in the `Authorization: Bearer <token>` header."
    ),
    version="2.0.0",
    contact={
        "name": "TravelSaver Engineering",
        "url": "https://travelsaver.com/support",
        "email": "api-support@travelsaver.com",
    },
    license_info={
        "name": "Proprietary",
        "url": "https://travelsaver.com/terms",
    },
    openapi_tags=[
        {
            "name": "Authentication",
            "description": "User registration, login, JWT token management, password reset, and TOTP two-factor authentication.",
        },
        {
            "name": "Users",
            "description": "User profile management, account settings, activity logs, and admin user operations.",
        },
        {
            "name": "Destinations",
            "description": "Browse, search, filter, and review travel destinations. Admin endpoints for CRUD operations.",
        },
        {
            "name": "Bookings",
            "description": "Create, list, confirm, cancel, and pay for trip, hotel, flight, and car rental bookings.",
        },
        {
            "name": "Savings",
            "description": "Manage savings goals, track progress, and automate contributions toward travel funds.",
        },
        {
            "name": "Wallet",
            "description": "Digital wallet operations including top-up, payments, peer-to-peer transfers, balance checks, and transaction history.",
        },
        {
            "name": "Guides",
            "description": "Travel guides and curated content for destinations, including tips and itineraries.",
        },
        {
            "name": "Support",
            "description": "Customer support ticket management, live chat sessions, and FAQ access.",
        },
        {
            "name": "CMS",
            "description": "Content management system for pages, media assets, and editorial content.",
        },
        {
            "name": "Analytics",
            "description": "Platform analytics, reporting dashboards, and usage statistics (admin only).",
        },
        {
            "name": "Admin",
            "description": "Administrative operations including user management, system configuration, and audit logs.",
        },
        {
            "name": "Rewards",
            "description": "Points, cashback, and loyalty reward management. Earn on bookings and redeem for perks.",
        },
        {
            "name": "Community",
            "description": "Community features including forums, posts, and content moderation.",
        },
        {
            "name": "Notifications",
            "description": "Push notifications, email alerts, and in-app notification preferences.",
        },
        {
            "name": "AI",
            "description": "AI-powered trip planning, personalized recommendations, and intelligent search.",
        },
        {
            "name": "Payments",
            "description": "Payment processing, payment method management, and transaction records.",
        },
        {
            "name": "Communications",
            "description": "Email, SMS, and in-app messaging services for transactional and marketing communications.",
        },
        {
            "name": "Travel Buddies",
            "description": "Find, match, and connect with travel companions based on preferences and itineraries.",
        },
        {
            "name": "Weather",
            "description": "Weather forecasts and climate data for travel destinations.",
        },
        {
            "name": "Gamification",
            "description": "Achievements, badges, leaderboards, and engagement challenges.",
        },
        {
            "name": "Group Savings",
            "description": "Collaborative savings pools where groups can save together toward shared trips.",
        },
        {
            "name": "Price Alerts",
            "description": "Set and manage price drop alerts for destinations, flights, and hotels.",
        },
        {
            "name": "Insurance",
            "description": "Travel insurance quotes, purchasing, and claims management.",
        },
        {
            "name": "Carbon Footprint",
            "description": "Carbon footprint estimation and offset tracking for travel activities.",
        },
        {
            "name": "Search",
            "description": "Full-text and faceted search across destinations, bookings, guides, and more.",
        },
        {
            "name": "Wishlist",
            "description": "Save and organize favorite destinations and trips for future booking.",
        },
        {
            "name": "Currency",
            "description": "Currency conversion rates and multi-currency support utilities.",
        },
    ],
    lifespan=lifespan,
)

# Static file serving for uploads
_upload_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "uploads")
os.makedirs(os.path.join(_upload_dir, "support"), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=_upload_dir), name="uploads")

# CORS middleware — always use explicit origin list, never wildcard
# Add local network origins in dev for mobile devices and Expo dev servers
_cors_origins = list(settings.CORS_ORIGINS)
if settings.DEBUG:
    _cors_origins.extend([
        "http://localhost:19006", "http://localhost:19000", "http://localhost:8081",
        "http://localhost:3010", "http://localhost:3011",
    ])
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=settings.CORS_ALLOW_METHODS,
    allow_headers=settings.CORS_ALLOW_HEADERS,
    expose_headers=[
        "X-RateLimit-Limit",
        "X-RateLimit-Remaining",
        "X-RateLimit-Reset",
        "X-Request-ID",
    ],
)

# Prometheus metrics middleware
app.add_middleware(PrometheusMiddleware)

# Audit logging middleware – logs all write operations (POST/PUT/PATCH/DELETE)
app.add_middleware(AuditLogMiddleware)

# Input validation middleware – size limits, content-type, SQLi/XSS checks
app.add_middleware(InputValidationMiddleware)

# Security headers middleware – HSTS, CSP, X-Frame-Options, X-Request-ID, etc.
app.add_middleware(SecurityHeadersMiddleware)


# Root endpoint
@app.get("/")
async def root():
    return {
        "message": "TravelSaver V2 Enterprise API",
        "version": "2.0.0",
        "status": "running"
    }


# ── Global exception handlers ─────────────────────────────────────────────
# All handlers return a consistent envelope:
#   { "success": false, "status_code": <int>, "detail": "...", ... }


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "success": False,
            "status_code": exc.status_code,
            "detail": exc.detail,
        },
        headers=getattr(exc, "headers", None),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for error in exc.errors():
        field = " -> ".join(str(loc) for loc in error.get("loc", []))
        errors.append({"field": field, "message": error.get("msg", "")})
    return JSONResponse(status_code=422, content={
        "success": False,
        "status_code": 422,
        "detail": "Validation error",
        "errors": errors,
    })


@app.exception_handler(ValueError)
async def value_error_handler(request: Request, exc: ValueError):
    return JSONResponse(status_code=400, content={
        "success": False,
        "status_code": 400,
        "detail": str(exc),
    })


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.error(f"Unhandled exception on {request.method} {request.url.path}: {exc}", exc_info=True)
    return JSONResponse(status_code=500, content={
        "success": False,
        "status_code": 500,
        "detail": "Internal server error" if not settings.DEBUG else str(exc),
        "type": type(exc).__name__,
    })


# ── Health check endpoint ─────────────────────────────────────────────

@app.get("/health")
async def health_check():
    from app.core.database import async_session_maker, get_pool_status
    from app.core.redis import redis_client

    db_ok = False
    db_latency_ms: float | None = None
    redis_ok = False
    redis_latency_ms: float | None = None
    celery_ok = False

    # Database check with latency
    try:
        t0 = time.time()
        async with async_session_maker() as session:
            await session.execute(text("SELECT 1"))
            db_ok = True
        db_latency_ms = round((time.time() - t0) * 1000, 2)
    except Exception:
        pass

    # Redis check with latency
    try:
        if redis_client:
            t0 = time.time()
            await redis_client.ping()
            redis_ok = True
            redis_latency_ms = round((time.time() - t0) * 1000, 2)
    except Exception:
        pass

    # Celery broker check (best-effort, non-blocking)
    try:
        from app.core.celery_app import celery_app as _celery
        insp = _celery.control.inspect(timeout=1.0)
        pings = insp.ping()
        celery_ok = bool(pings)
    except Exception:
        pass

    uptime = int(time.time() - APP_START_TIME)
    all_critical_ok = db_ok  # DB is the only hard requirement
    health_status = "healthy" if all_critical_ok else "degraded"

    # Connection pool diagnostics
    pool_status = get_pool_status()

    # Memory usage (RSS in MB)
    try:
        import resource
        rss_bytes = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        # macOS reports in bytes, Linux in KB
        import sys
        rss_mb = round(rss_bytes / (1024 * 1024) if sys.platform == "darwin" else rss_bytes / 1024, 2)
    except Exception:
        rss_mb = None

    result: dict[str, Any] = {
        "status": health_status,
        "service": "travelsaver-v2",
        "version": "2.0.0",
        "uptime_seconds": uptime,
        "checks": {
            "database": {"status": "ok" if db_ok else "error", "latency_ms": db_latency_ms},
            "redis": {"status": "ok" if redis_ok else "unavailable", "latency_ms": redis_latency_ms},
            "celery": "ok" if celery_ok else "unavailable",
        },
    }

    if pool_status:
        result["database_pool"] = pool_status

    if rss_mb is not None:
        result["memory_rss_mb"] = rss_mb

    return result


@app.get("/health/live")
async def liveness_probe():
    """Lightweight liveness probe — confirms the process is running."""
    return {"status": "alive", "uptime_seconds": int(time.time() - APP_START_TIME)}


@app.get("/health/ready")
async def readiness_probe():
    """Readiness probe — confirms the app can serve traffic (DB reachable)."""
    from app.core.database import async_session_maker

    try:
        async with async_session_maker() as session:
            await session.execute(text("SELECT 1"))
    except Exception:
        return JSONResponse(
            status_code=503,
            content={"status": "not_ready", "detail": "Database unavailable"},
        )
    return {"status": "ready"}


# Metrics endpoint
async def _metrics_handler(token: str = Query(None)):
    """Prometheus metrics endpoint.

    In DEBUG mode the endpoint is open for local scraping.
    In production a valid token query parameter is required:
      GET /metrics?token=<first-16-chars-of-SECRET_KEY>
    Configure Prometheus with:
      params:
        token: ["<token>"]
    """
    expected_token = settings.SECRET_KEY[:16]
    if not settings.DEBUG and (not token or token != expected_token):
        raise HTTPException(status_code=403, detail="Forbidden")
    return Response(
        content=generate_latest(),
        media_type=CONTENT_TYPE_LATEST
    )


# Register at both /metrics (direct access) and /api/v1/metrics (Prometheus scrape path)
app.get("/metrics")(_metrics_handler)
app.get("/api/v1/metrics")(_metrics_handler)


# WebSocket routers — real-time chat, notifications, booking updates
from app.websocket.chat import router as ws_chat_router
from app.websocket.notifications import router as ws_notifications_router
from app.websocket.bookings import router as ws_bookings_router

app.include_router(ws_chat_router)
app.include_router(ws_notifications_router)
app.include_router(ws_bookings_router)

logger.info("WebSocket routers registered: /ws/chat, /ws/notifications, /ws/bookings")


# API v1 routers - real implementations
from app.api.v1 import (
    auth, users, destinations, bookings, savings, wallet,
    guides, support, cms, analytics, admin, rewards,
    community, notifications, ai,
    payments, communications, buddies, weather, gamification,
    group_savings, price_alerts, insurance, carbon, search,
    wishlist, currency, webhooks, referrals, exports, public,
)

# Core routers
app.include_router(auth.router, prefix="/api/v1", tags=["Authentication"])
app.include_router(users.router, prefix="/api/v1", tags=["Users"])
app.include_router(destinations.router, prefix="/api/v1", tags=["Destinations"])
app.include_router(destinations.reviews_router, prefix="/api/v1", tags=["Reviews"])
app.include_router(bookings.router, prefix="/api/v1", tags=["Bookings"])
app.include_router(savings.router, prefix="/api/v1", tags=["Savings"])
app.include_router(wallet.router, prefix="/api/v1", tags=["Wallet"])
app.include_router(guides.router, prefix="/api/v1", tags=["Guides"])
app.include_router(support.router, prefix="/api/v1", tags=["Support"])
app.include_router(cms.router, prefix="/api/v1", tags=["CMS"])
app.include_router(analytics.router, prefix="/api/v1", tags=["Analytics"])
app.include_router(admin.router, prefix="/api/v1", tags=["Admin"])
app.include_router(rewards.router, prefix="/api/v1", tags=["Rewards"])
app.include_router(community.router, prefix="/api/v1", tags=["Community"])
app.include_router(notifications.router, prefix="/api/v1", tags=["Notifications"])
app.include_router(ai.router, prefix="/api/v1", tags=["AI"])

# Enterprise routers
app.include_router(payments.router, prefix="/api/v1", tags=["Payments"])
app.include_router(communications.router, prefix="/api/v1", tags=["Communications"])
app.include_router(buddies.router, prefix="/api/v1", tags=["Travel Buddies"])
app.include_router(weather.router, prefix="/api/v1", tags=["Weather"])
app.include_router(gamification.router, prefix="/api/v1", tags=["Gamification"])
app.include_router(group_savings.router, prefix="/api/v1", tags=["Group Savings"])
app.include_router(price_alerts.router, prefix="/api/v1", tags=["Price Alerts"])
app.include_router(insurance.router, prefix="/api/v1", tags=["Insurance"])
app.include_router(carbon.router, prefix="/api/v1", tags=["Carbon Footprint"])
app.include_router(search.router, prefix="/api/v1", tags=["Search"])
app.include_router(wishlist.router, prefix="/api/v1", tags=["Wishlist"])
app.include_router(currency.router, prefix="/api/v1", tags=["Currency"])
app.include_router(referrals.router, prefix="/api/v1", tags=["Referrals"])
app.include_router(exports.router, prefix="/api/v1", tags=["Exports"])

# Public routers (no auth for subscribe/contact)
app.include_router(public.router, prefix="/api/v1", tags=["Public"])

# Webhook routers (no auth required -- signature-verified externally)
app.include_router(webhooks.router, prefix="/api/v1", tags=["Webhooks"])

logger.info("All API v1 routers included successfully")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG
    )
