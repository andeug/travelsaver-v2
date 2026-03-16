from contextlib import asynccontextmanager
from typing import Any
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from prometheus_client import Counter, generate_latest, CONTENT_TYPE_LATEST
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

from app.core.database import init_db, get_async_session
from app.core.config import settings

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
    yield
    logger.info("Shutting down TravelSaver V2 application...")


app = FastAPI(
    title="TravelSaver V2 Enterprise API",
    description="Advanced travel booking and savings management platform",
    version="2.0.0",
    lifespan=lifespan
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
async def metrics():
    return Response(
        content=generate_latest(),
        media_type=CONTENT_TYPE_LATEST
    )


# WebSocket for live chat
connected_clients = {}


@app.websocket("/ws/chat/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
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


# API v1 routers - placeholder imports
# These will be implemented in separate router modules
try:
    from app.routers.v1 import auth, users, destinations, bookings, savings, wallet, guides, support, cms, analytics, admin, rewards, community, notifications, ai

    # Include routers
    app.include_router(auth.router, prefix="/api/v1/auth", tags=["auth"])
    app.include_router(users.router, prefix="/api/v1/users", tags=["users"])
    app.include_router(destinations.router, prefix="/api/v1/destinations", tags=["destinations"])
    app.include_router(bookings.router, prefix="/api/v1/bookings", tags=["bookings"])
    app.include_router(savings.router, prefix="/api/v1/savings", tags=["savings"])
    app.include_router(wallet.router, prefix="/api/v1/wallet", tags=["wallet"])
    app.include_router(guides.router, prefix="/api/v1/guides", tags=["guides"])
    app.include_router(support.router, prefix="/api/v1/support", tags=["support"])
    app.include_router(cms.router, prefix="/api/v1/cms", tags=["cms"])
    app.include_router(analytics.router, prefix="/api/v1/analytics", tags=["analytics"])
    app.include_router(admin.router, prefix="/api/v1/admin", tags=["admin"])
    app.include_router(rewards.router, prefix="/api/v1/rewards", tags=["rewards"])
    app.include_router(community.router, prefix="/api/v1/community", tags=["community"])
    app.include_router(notifications.router, prefix="/api/v1/notifications", tags=["notifications"])
    app.include_router(ai.router, prefix="/api/v1/ai", tags=["ai"])

    logger.info("All API v1 routers included successfully")
except ImportError as e:
    logger.warning(f"Some routers not yet implemented: {e}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host="0.0.0.0",
        port=8000,
        reload=settings.DEBUG
    )
