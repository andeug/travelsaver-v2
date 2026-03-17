# TravelSaver V2 — Developer Onboarding Guide

> Welcome to the TravelSaver engineering team!

---

## Prerequisites

| Tool | Version | Installation |
|------|---------|-------------|
| Git | 2.40+ | `brew install git` |
| Docker & Docker Compose | 24+ / 2.20+ | [docker.com/get-docker](https://docker.com/get-docker) |
| Node.js | 20 LTS | `brew install node@20` or nvm |
| Python | 3.12+ | `brew install python@3.12` |
| Expo CLI | Latest | `npm install -g expo-cli` |

**Recommended IDE:** VS Code with extensions: Python, Pylance, ES7+ React, Tailwind CSS IntelliSense, Prettier, Docker.

---

## Repository Structure

```
travelsaver-v2/
├── backend/                 # FastAPI backend (Python 3.12)
│   ├── app/
│   │   ├── main.py          # App factory, middleware, routers
│   │   ├── core/            # Config, database, security utilities
│   │   ├── api/
│   │   │   ├── deps.py      # Auth dependencies (get_current_user, require_role)
│   │   │   └── v1/          # 27 route modules (230+ endpoints)
│   │   ├── models/          # SQLAlchemy ORM models (50+ tables)
│   │   ├── services/        # Business logic (PaymentService)
│   │   └── seed.py          # Demo data seeder
│   ├── tests/               # pytest-asyncio tests
│   ├── Dockerfile
│   └── requirements.txt
├── admin-portal/            # Admin dashboard (React 18 + TypeScript)
│   ├── src/
│   │   ├── App.tsx          # Router with ProtectedRoute wrapper
│   │   ├── contexts/        # AuthContext, ThemeContext
│   │   ├── components/      # Layout (AdminLayout, Sidebar, TopBar)
│   │   ├── pages/           # 20+ page components
│   │   └── services/        # API client functions
│   └── package.json
├── website/                 # Customer website (React 18 + TypeScript)
│   ├── src/
│   │   ├── App.tsx          # Public router with Header/Footer
│   │   ├── contexts/        # AuthContext
│   │   ├── components/      # Layout components
│   │   └── pages/           # 14 page components
│   └── package.json
├── mobile/                  # Mobile app (React Native + Expo)
│   ├── app/
│   │   ├── _layout.tsx      # Root: ErrorBoundary → AuthProvider → Stack
│   │   ├── (tabs)/          # 5-tab bottom navigation
│   │   └── wallet/          # Wallet sub-screens
│   ├── components/          # Shared components
│   ├── contexts/            # AuthContext
│   └── services/            # API + auth services
├── nginx/                   # Reverse proxy config
├── docker-compose.yml       # Full stack orchestration
├── docs/                    # Documentation
└── README.md
```

---

## Local Development Setup

### Option 1: Full Stack via Docker (Recommended for first run)

```bash
# Clone the repo
git clone <repo-url>
cd travelsaver-v2

# Start everything
docker-compose up -d --build

# Wait for health checks (~30s)
docker-compose ps

# Verify
curl http://localhost:8000/health
# → {"status":"healthy","service":"travelsaver-v2","version":"2.0.0"}
```

**Access:**
- Backend API: http://localhost:8000
- Admin Portal: http://localhost:3010 (login: admin@travelsaver.com / Admin123!)
- Website: http://localhost:3011
- API Docs: http://localhost:8000/docs (Swagger UI)

### Option 2: Hybrid (DB in Docker, apps local)

```bash
# Start only database and cache
docker-compose up -d db redis

# Backend (terminal 1)
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
DATABASE_URL="postgresql+asyncpg://travelsaver:travelsaver@localhost:5434/travelsaver_v2" \
REDIS_URL="redis://localhost:6381/0" \
SECRET_KEY="dev-secret" \
JWT_SECRET_KEY="dev-jwt-secret" \
uvicorn app.main:app --reload --port 8000

# Admin Portal (terminal 2)
cd admin-portal && npm install
VITE_API_URL=http://localhost:8000 npm run dev

# Website (terminal 3)
cd website && npm install
VITE_API_URL=http://localhost:8000 npm run dev

# Mobile (terminal 4)
cd mobile && npm install
npx expo start
```

---

## Architecture Overview

### How the Apps Communicate

```
Mobile App ──→ HTTP/JSON ──→ Backend API (:8000) ←── Admin Portal
Website    ──→ HTTP/JSON ──→     │                ←── (all via REST)
                                 │
                         ┌───────┴───────┐
                     PostgreSQL      Redis
                     (data)          (cache)
```

- All frontends communicate with the backend via REST API at `/api/v1/*`
- WebSocket at `/ws/chat/{session_id}` for live chat
- Authentication via JWT Bearer tokens
- Role-based access enforced at API level

### Request Lifecycle

```
Client Request
    → Nginx (if via :8880)
    → FastAPI app
    → CORS middleware
    → Prometheus middleware
    → Router → Endpoint function
    → Dependency injection (get_db, get_current_user)
    → SQLAlchemy ORM → PostgreSQL
    → Response serialization → JSON
```

---

## Database

### Reset Database

```bash
# Nuclear option — drops all data, recreates tables, re-seeds
docker-compose down -v
docker-compose up -d --build
```

### Inspect Database

```bash
# Connect to PostgreSQL
docker exec -it travelsaver_db psql -U travelsaver -d travelsaver_v2

# List tables
\dt

# Query users
SELECT email, role, is_active FROM users;

# Exit
\q
```

### Add Seed Data

Edit `backend/app/seed.py` and restart the backend. The seeder runs on startup via `init_db()` in `core/database.py`.

---

## Adding a New Feature (End-to-End)

Here's the workflow for adding a new feature, e.g., "Trip Reviews with Photos":

### 1. Database Model (`backend/app/models/`)

```python
# backend/app/models/trip_review.py
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base
import uuid

class TripReview(Base):
    __tablename__ = "trip_reviews"
    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id"))
    booking_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("bookings.id"))
    rating: Mapped[float]
    content: Mapped[str]
    photo_urls: Mapped[str | None]  # JSON array
```

Register in `backend/app/models/__init__.py`.

### 2. API Endpoints (`backend/app/api/v1/`)

```python
# backend/app/api/v1/trip_reviews.py
from fastapi import APIRouter, Depends
router = APIRouter(prefix="/trip-reviews", tags=["Trip Reviews"])

@router.post("")
async def create_review(...):
    ...

@router.get("")
async def list_reviews(...):
    ...
```

Register in `backend/app/main.py`:
```python
from app.api.v1 import trip_reviews
app.include_router(trip_reviews.router, prefix="/api/v1", tags=["Trip Reviews"])
```

### 3. Backend Tests (`backend/tests/`)

```python
# backend/tests/test_trip_reviews.py
@pytest.mark.asyncio
async def test_create_trip_review(client, auth_headers):
    response = await client.post("/api/v1/trip-reviews", ...)
    assert response.status_code == 201
```

### 4. Admin Portal Page (`admin-portal/src/pages/`)

Create React component, add route in `App.tsx`, add sidebar link.

### 5. Website Page (`website/src/pages/`)

Create page component, add route in `App.tsx`.

### 6. Mobile Screen (`mobile/app/`)

Create screen file — Expo Router auto-registers file-based routes.

---

## Code Style

### Python (Backend)

- **PEP 8** with 120-character line limit
- **Async/await** throughout — all DB operations are async
- **Type hints** on all function signatures
- **Pydantic models** for request/response schemas
- **SQLAlchemy 2.0 style** with `Mapped` and `mapped_column`

### TypeScript (Frontends)

- **Strict mode** enabled
- **React functional components** with hooks
- **React Query** for all API calls
- **Tailwind CSS** for styling
- **Named exports** for pages, default exports for App

---

## Git Workflow

```
main ← production-ready
  └── feature/your-feature ← your work
```

- Branch from `main`
- Branch naming: `feature/description`, `fix/description`, `chore/description`
- Commit messages: `feat:`, `fix:`, `chore:`, `docs:`, `test:`
- PR into `main` with description of changes
- Squash merge preferred

---

## Running Tests

```bash
# Backend
cd backend && python -m pytest -v

# Frontend type check
cd admin-portal && npx tsc --noEmit
cd website && npx tsc --noEmit

# All (Docker)
docker exec travelsaver_backend python -m pytest
```

---

## Demo Credentials

| Email | Password | Role |
|-------|----------|------|
| admin@travelsaver.com | Admin123! | super_admin |
| sarah@travelsaver.com | Admin123! | admin |
| john@example.com | Password123! | user |
| support@travelsaver.com | Support123! | support_agent |
| finance@travelsaver.com | Finance123! | finance_manager |

### Test Payment Details

| Gateway | Test Data |
|---------|-----------|
| M-Pesa | +254712345678 |
| Card (success) | 4242424242424242, 12/28, 123 |
| Card (decline) | 4000000000000002 |
| PayPal | test@paypal.com |

---

## Key Contacts & Resources

- **Documentation:** `docs/` folder in repo
- **API Docs (Swagger):** http://localhost:8000/docs
- **API Docs (ReDoc):** http://localhost:8000/redoc
- **Founder:** Andrew Simiyu (andrew.simiyu@turaco.insure)

---

*Welcome aboard! Start with `docker-compose up -d --build` and explore.*
