from contextlib import asynccontextmanager
from typing import Any
import logging

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import Counter, generate_latest, CONTENT_TYPE_LATEST
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.core.database import init_db
from app.core.config import settings
from app.core.security import decode_token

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

    register_all_handlers(event_bus)
    try:
        await event_bus.start_listening()
        logger.info("Event bus started successfully")
    except Exception as e:
        logger.error(f"Error starting event bus: {e}")
        # Non-fatal — the app can run without the event bus if Redis is down

    yield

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

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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


# Health check endpoint
@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "travelsaver-v2",
        "version": "2.0.0"
    }


# Metrics endpoint
@app.get("/metrics")
async def metrics(token: str = Query(None)):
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


# WebSocket for live chat
connected_clients = {}


@app.websocket("/ws/chat/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str, token: str = Query(None)):
    # Verify authentication
    if not token:
        await websocket.close(code=4001, reason="Authentication required")
        return
    try:
        payload = decode_token(token)
        user_id = payload.get("sub")
        if not user_id:
            await websocket.close(code=4001, reason="Invalid token")
            return
    except Exception:
        await websocket.close(code=4001, reason="Invalid token")
        return

    await websocket.accept()
    if session_id not in connected_clients:
        connected_clients[session_id] = []
    connected_clients[session_id].append(websocket)

    try:
        while True:
            data = await websocket.receive_text()
            # Broadcast message to all clients in session
            for client in connected_clients[session_id]:
                if client != websocket:
                    try:
                        await client.send_text(data)
                    except Exception as e:
                        logger.error(f"Error broadcasting message: {e}")
    except WebSocketDisconnect:
        connected_clients[session_id].remove(websocket)
        if not connected_clients[session_id]:
            del connected_clients[session_id]
        logger.info(f"Client disconnected from session {session_id}")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        try:
            await websocket.close(code=1000)
        except Exception:
            pass


# API v1 routers - real implementations
from app.api.v1 import (
    auth, users, destinations, bookings, savings, wallet,
    guides, support, cms, analytics, admin, rewards,
    community, notifications, ai,
    payments, communications, buddies, weather, gamification,
    group_savings, price_alerts, insurance, carbon, search,
    wishlist, currency,
)

# Core routers
app.include_router(auth.router, prefix="/api/v1", tags=["Authentication"])
app.include_router(users.router, prefix="/api/v1", tags=["Users"])
app.include_router(destinations.router, prefix="/api/v1", tags=["Destinations"])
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

logger.info("All API v1 routers included successfully")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG
    )
