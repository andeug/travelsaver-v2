# TravelSaver V2 — System Architecture

> **Version:** 2.0.0 | **Last Updated:** March 2026 | **Status:** Production-Ready

---

## Executive Summary

TravelSaver V2 is an enterprise-grade travel savings and booking platform built for the African market. The system comprises four client applications (Backend API, Admin Portal, Customer Website, Mobile App), two data stores (PostgreSQL, Redis), and a reverse proxy (Nginx), all orchestrated via Docker Compose.

The platform supports 230+ API endpoints across 27 route modules, 50+ database tables, multi-gateway payment processing (M-Pesa, Card, PayPal, Bank Transfer), AI-powered trip planning, real-time WebSocket communication, and a comprehensive role-based access control system with 8 distinct roles.

---

## System Components Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CLIENTS                                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐              │
│  │  Admin Portal │  │   Website    │  │  Mobile App  │              │
│  │  React 18     │  │  React 18    │  │  React Native│              │
│  │  :3010        │  │  :3011       │  │  Expo        │              │
│  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘              │
│         │                  │                  │                       │
└─────────┼──────────────────┼──────────────────┼─────────────────────┘
          │                  │                  │
          ▼                  ▼                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      NGINX REVERSE PROXY (:8880/:8443)              │
│                      SSL Termination · Load Balancing                │
└─────────────────────────────┬───────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    BACKEND API (FastAPI :8000)                        │
│                                                                       │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────┐            │
│  │  27 Router   │  │  Middleware   │  │   WebSocket     │            │
│  │  Modules     │  │  Stack        │  │   Live Chat     │            │
│  │  230+ Endpts │  │  CORS/Prom   │  │   /ws/chat/{id} │            │
│  └──────┬──────┘  └──────────────┘  └─────────────────┘            │
│         │                                                             │
│  ┌──────┴──────────────────────────────────────────────┐            │
│  │              SERVICE LAYER                           │            │
│  │  PaymentService · CommunicationService · AI Engine  │            │
│  └──────┬──────────────────────────────────────────────┘            │
│         │                                                             │
│  ┌──────┴──────────────────────────────────────────────┐            │
│  │           SQLAlchemy 2.0 ORM (Async)                │            │
│  └──────┬──────────────────────┬───────────────────────┘            │
│         │                      │                                      │
└─────────┼──────────────────────┼──────────────────────────────────────┘
          │                      │
          ▼                      ▼
┌──────────────────┐  ┌──────────────────┐
│  PostgreSQL 16   │  │    Redis 7       │
│  :5434           │  │    :6381         │
│  Primary Store   │  │    Cache/PubSub  │
│  50+ Tables      │  │    Sessions      │
└──────────────────┘  └──────────────────┘
```

---

## Backend Architecture

### FastAPI Application Structure

```
backend/
├── app/
│   ├── main.py              # App factory, middleware, WebSocket, router registration
│   ├── core/
│   │   ├── config.py        # Settings (env vars, CORS, JWT config)
│   │   ├── database.py      # Async SQLAlchemy engine, session factory, init_db
│   │   └── security.py      # Password hashing (bcrypt), JWT create/decode
│   ├── api/
│   │   ├── deps.py          # Dependencies: get_current_user, get_current_staff, require_role
│   │   └── v1/              # 27 route modules
│   │       ├── auth.py      # Register, login, refresh, 2FA, password management
│   │       ├── users.py     # User CRUD, profile, activity logs
│   │       ├── destinations.py  # Destination CRUD, images, reviews
│   │       ├── bookings.py  # Booking lifecycle, hotel/flight/car details
│   │       ├── savings.py   # Savings goals, deposits, withdrawals, auto-save
│   │       ├── wallet.py    # Wallet ops, top-up, pay, transfer, history
│   │       ├── payments.py  # M-Pesa, Card, PayPal, Bank, admin ops
│   │       ├── guides.py    # Guide CRUD, bookings, reviews
│   │       ├── support.py   # Tickets, messages, FAQs, live chat
│   │       ├── cms.py       # Pages, sections, media, themes
│   │       ├── analytics.py # Events, insights, reports, dashboard
│   │       ├── admin.py     # Admin dashboard, user/staff mgmt, settings
│   │       ├── rewards.py   # Tiers, rewards, redemption
│   │       ├── community.py # Posts, comments, moderation
│   │       ├── notifications.py # CRUD, broadcast, stats
│   │       ├── ai.py        # Trip planning, recommendations, budget optimizer
│   │       ├── communications.py # Preferences, admin messaging, logs
│   │       ├── buddies.py   # Travel buddy matching
│   │       ├── weather.py   # Destination weather, advisories
│   │       ├── gamification.py  # Badges, stats, leaderboard
│   │       ├── group_savings.py # Chama groups, deposits
│   │       ├── price_alerts.py  # Price alerts, history
│   │       ├── insurance.py # Quotes, purchase, policies
│   │       ├── carbon.py    # Carbon estimation, footprint tracking
│   │       ├── search.py    # Global search across entities
│   │       ├── wishlist.py  # Destination wishlisting
│   │       └── currency.py  # Exchange rates, conversion
│   ├── models/              # SQLAlchemy ORM models (50+ tables)
│   ├── services/
│   │   └── payment_service.py  # Unified payment gateway orchestration
│   └── seed.py              # Demo data seeder (20 users, 30+ destinations, etc.)
├── tests/                   # pytest-asyncio test suite
├── Dockerfile
└── requirements.txt
```

### Middleware Stack

1. **CORS Middleware** — Configurable origins via `CORS_ORIGINS` env var. Allows all methods and headers with credentials.
2. **Prometheus Middleware** — Custom `PrometheusMiddleware` counts requests by method, endpoint, and status code. Exposed via `/metrics`.

### Lifespan Management

The application uses FastAPI's `@asynccontextmanager` lifespan pattern:
- **Startup:** Initializes database (creates tables, runs seed data)
- **Shutdown:** Graceful cleanup logging

### Dependency Injection

- `get_db()` — Yields async SQLAlchemy session with automatic cleanup
- `get_current_user()` — Extracts JWT from Authorization header, validates, returns User
- `get_current_staff()` — Extends `get_current_user` requiring staff role
- `require_role(*roles)` — Factory returning dependency that checks user role against allowed roles

---

## Database Schema Overview

### Core Entity Groups

| Group | Tables | Purpose |
|-------|--------|---------|
| **User Management** | users, user_profiles, staff_profiles, activity_logs, two_factor_auth | Identity, profiles, audit trail, 2FA |
| **Bookings** | bookings, hotel_bookings, flight_bookings, car_bookings, travel_insurance | Trip booking lifecycle |
| **Destinations** | destinations, destination_images, reviews | Travel destination catalog |
| **Financial** | wallets, wallet_transactions, savings_goals, transactions, payment_transactions, payment_methods | Wallet, savings, payments |
| **Guides** | tourism_guides, guide_bookings, guide_reviews | Guide marketplace |
| **Support** | tickets, ticket_messages, faqs, live_chat_sessions, chat_messages | Customer support |
| **Content** | pages, sections, media_assets, theme_configs | CMS and theming |
| **Community** | posts, comments | Social features |
| **Analytics** | analytics_events, ai_insights, data_reports | Data and AI |
| **Rewards** | tiers, rewards, user_rewards | Loyalty program |
| **Communications** | communication_logs, notification_preferences, notifications | Messaging |
| **Enterprise** | travel_buddy_requests, buddy_matches, destination_weather, travel_advisories, user_badges, savings_streaks, group_savings_goals, group_members, price_alerts, price_history, exchange_rates, wishlists, referrals, recurring_payments, insurance_policies, carbon_footprints | Extended features |

### Key Relationships

```
User (1) ──── (1) Wallet ──── (*) WalletTransaction
  │
  ├── (*) Booking ──── (0..1) HotelBooking
  │         │     ──── (0..1) FlightBooking
  │         │     ──── (0..1) CarBooking
  │         │     ──── (0..1) TravelInsurance
  │         └──── (0..1) Destination
  │
  ├── (*) SavingsGoal ──── (*) Transaction
  │         └──── (0..1) Destination
  │
  ├── (1) UserProfile
  ├── (0..1) StaffProfile
  ├── (0..1) TwoFactorAuth
  ├── (*) Ticket ──── (*) TicketMessage
  ├── (*) Notification
  ├── (*) ActivityLog
  ├── (*) PaymentTransaction
  └── (*) PaymentMethod
```

---

## API Architecture

### REST Conventions

- **Base URL:** `/api/v1`
- **Authentication:** Bearer JWT token in `Authorization` header
- **Pagination:** Query params `skip` (offset) and `limit` (page size). Response: `{ items: [], total: int, page: int, pages: int }`
- **Error Format:** `{ "detail": "Error message" }` with appropriate HTTP status code
- **IDs:** UUID v4 throughout

### Authentication Flow

```
1. POST /api/v1/auth/register → { access_token, refresh_token }
2. POST /api/v1/auth/login
   ├── No 2FA → { access_token, refresh_token }
   └── 2FA enabled → { requires_2fa: true, temp_token }
       └── POST /api/v1/auth/2fa/validate { temp_token, code } → { access_token, refresh_token }
3. POST /api/v1/auth/refresh { refresh_token } → { access_token, refresh_token }
4. GET /api/v1/auth/me (Bearer token) → user profile
```

### Error Handling

| Status | Meaning | Common Usage |
|--------|---------|--------------|
| 400 | Bad Request | Invalid input, business rule violation |
| 401 | Unauthorized | Missing/invalid/expired token |
| 403 | Forbidden | Insufficient role permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate email registration |
| 422 | Validation Error | Pydantic schema validation failure |
| 429 | Rate Limited | Too many requests |

---

## Payment Architecture

### PaymentService (Unified Gateway)

```
User Request
    │
    ▼
PaymentService.process_payment(gateway, amount, user_id, ...)
    │
    ├── gateway == "mpesa"  → M-Pesa STK Push (simulated)
    │                          Phone validation, checkout ID generation
    │                          Auto-generated M-Pesa transaction code
    │
    ├── gateway == "card"   → Card Processing (Stripe-style simulation)
    │                          2.9% + 30 KES fee
    │                          3D Secure for amounts > 50,000 KES
    │                          Test card: 4242424242424242 (success)
    │                          Test card: 4000000000000002 (decline)
    │
    ├── gateway == "paypal" → PayPal Checkout (simulated)
    │                          Auto USD/KES conversion (rate: 153)
    │                          Order ID generation
    │
    └── gateway == "bank"   → Bank Transfer (simulated)
                               Pending status, manual confirmation by staff
    │
    ▼
PaymentTransaction (recorded) → Wallet credited → Notification sent
```

### Transaction Lifecycle

1. **Initiated** — PaymentTransaction created with status `pending`
2. **Processing** — Gateway processes payment (simulated in demo)
3. **Completed** — Status updated, wallet balance credited
4. **Failed** — Status updated with error details
5. **Refunded** — Staff initiates refund, wallet credited, original transaction linked

---

## Communication Architecture

### CommunicationService

The platform supports 5 notification channels with user preference management:

| Channel | Implementation | Use Cases |
|---------|---------------|-----------|
| Email | Template-based (simulated) | Booking confirmations, password resets |
| SMS | Template-based (simulated) | Payment alerts, OTP codes |
| Push | In-app notifications | Real-time updates, promotions |
| In-App | Notification model in DB | Activity alerts, system messages |
| WhatsApp | Template-based (simulated) | Booking reminders, support |

**User Preferences:** Each user has `NotificationPreference` controlling channel opt-in/out, marketing consent, and quiet hours (default 22:00-07:00).

---

## AI & Analytics Architecture

### Recommendation Engine

- **Algorithmic approach** — No external AI API dependency
- **User Clustering** — KMeans-based segmentation by travel preferences, spending patterns
- **Trip Planning** — Budget-based destination matching, itinerary optimization
- **Budget Optimizer** — Monthly savings calculation based on target and timeline
- **Safety Advisor** — Destination safety scoring, health advisories, visa requirements
- **Price Prediction** — Historical price analysis with season and demand modifiers

### Analytics Pipeline

```
User Action → AnalyticsEvent (12 event types) → AI Processing → AIInsight
                                                                    │
                                                              5 insight types:
                                                              trend, anomaly,
                                                              recommendation,
                                                              forecast, segment
```

---

## Frontend Architecture

### Admin Portal (React 18 + TypeScript)

```
admin-portal/src/
├── App.tsx            # Router, AuthProvider, ThemeProvider, QueryClient
├── contexts/
│   ├── AuthContext.tsx # JWT storage, login/logout, role checks
│   └── ThemeContext.tsx # 5-theme system with CSS custom properties
├── components/
│   └── layout/
│       ├── AdminLayout.tsx  # Sidebar + TopBar + Outlet
│       ├── Sidebar.tsx      # Navigation with role-based menu items
│       └── TopBar.tsx       # User info, notifications, theme toggle
├── pages/
│   ├── DashboardPage.tsx    # KPI cards, charts, quick actions
│   ├── users/               # UsersListPage, UserDetailPage (360° view)
│   ├── bookings/            # BookingsPage, BookingDetailPage
│   ├── savings/             # SavingsOverviewPage
│   ├── wallet/              # WalletOverviewPage (staff payments)
│   ├── guides/              # GuidesListPage, GuideDetailPage
│   ├── destinations/        # DestinationsListPage, DestinationEditPage
│   ├── support/             # TicketsListPage, TicketDetailPage, FAQPage, LiveChatPage
│   ├── analytics/           # AnalyticsPage
│   ├── ai/                  # AIInsightsPage, AIConfigPage
│   ├── cms/                 # PagesListPage, MediaLibraryPage
│   ├── community/           # ModerationPage
│   └── settings/            # SettingsPage
└── services/                # API client functions
```

### Customer Website (React 18 + TypeScript)

14 pages: Home, Destinations, DestinationDetail, Booking, Wallet, Savings, Guides, AIPlanner, Login, SignUp, Profile, HowItWorks, About, Contact.

### State Management

- **React Query** (`@tanstack/react-query`) for server state — automatic caching, refetching, stale time (5 min)
- **React Context** for auth state and theme
- **No Redux** — simplified state management approach

---

## Mobile Architecture

### React Native Expo

```
mobile/app/
├── _layout.tsx          # Root: ErrorBoundary → AuthProvider → Stack
├── index.tsx            # Entry point
├── auth.tsx             # Login/signup
├── (tabs)/
│   ├── _layout.tsx      # 5-tab bottom nav
│   ├── index.tsx        # Home (featured destinations, quick actions)
│   ├── destinations.tsx # Browse & search
│   ├── savings.tsx      # Goals management
│   ├── wallet.tsx       # Balance, transactions
│   └── profile.tsx      # User profile
├── profile.tsx          # Detailed profile
├── chat.tsx             # Support chat
└── wallet/
    └── topup.tsx        # Wallet top-up flow
```

**Key Features:**
- Expo Router (file-based routing)
- Secure token storage
- Push notification support
- Error boundary at root level
- Tab bar: 90px height, teal primary (#0f766e)

---

## WebSocket Architecture

### Live Chat

- **Endpoint:** `ws://host/ws/chat/{session_id}`
- **Connection:** Client connects with session ID, added to connected_clients dict
- **Broadcasting:** Messages broadcast to all clients in same session (except sender)
- **Disconnection:** Client removed from session; empty sessions cleaned up
- **Error Handling:** Graceful close on errors with code 1000

---

## Caching Strategy

### Redis Usage

| Pattern | Key Structure | TTL | Purpose |
|---------|--------------|-----|---------|
| Session | `session:{user_id}` | 30min | Active session tracking |
| Cache | `cache:{endpoint}:{params}` | 5min | API response caching |
| Rate Limit | `ratelimit:{ip}:{endpoint}` | 1min | Request throttling |
| PubSub | `chat:{session_id}` | - | Real-time message relay |

---

## Security Architecture

### Authentication & Authorization

| Layer | Implementation |
|-------|---------------|
| Password Storage | bcrypt hashing |
| Token Type | JWT (HS256) |
| Access Token TTL | 30 minutes |
| Refresh Token TTL | 7 days |
| 2FA | TOTP via pyotp (RFC 6238) |
| Backup Codes | 10 codes, SHA-256 hashed, single-use |
| Account Lockout | 5 failed attempts → 30-minute lock |
| Card Security | Tokenization (no raw card storage) |

### RBAC Permission Matrix

| Role | Users | Bookings | Finance | Guides | CMS | Analytics | Support | Admin |
|------|-------|----------|---------|--------|-----|-----------|---------|-------|
| super_admin | Full | Full | Full | Full | Full | Full | Full | Full |
| admin | Full | Full | Full | Full | Full | Full | Full | Most |
| finance_manager | Read | Read | Full | Read | - | Read | - | - |
| guide_manager | Read | Read | - | Full | - | - | - | - |
| content_manager | Read | - | - | - | Full | - | - | - |
| data_analyst | Read | Read | Read | Read | - | Full | - | - |
| support_agent | Read | Read | - | - | - | - | Full | - |
| user | Own | Own | Own | - | - | - | Own | - |

---

## Infrastructure

### Docker Compose Topology

| Service | Image | Internal Port | External Port | Depends On |
|---------|-------|--------------|---------------|------------|
| db | postgres:16-alpine | 5432 | 5434 | - |
| redis | redis:7-alpine | 6379 | 6381 | - |
| backend | Custom (FastAPI) | 8000 | 8000 | db, redis |
| admin-portal | Custom (React) | 80 | 3010 | backend |
| website | Custom (React) | 80 | 3011 | backend |
| nginx | nginx:alpine | 80/443 | 8880/8443 | backend, admin, website |

### Volumes

| Volume | Mount Point | Purpose |
|--------|-------------|---------|
| postgres_data | /var/lib/postgresql/data | Database persistence |
| redis_data | /data | Cache persistence |
| uploads | /app/uploads | User-uploaded media |

### Networking

All services connected via `travelsaver_network` (bridge driver). Internal service discovery by container name (e.g., `db:5432`, `redis:6379`).

### Health Checks

- **PostgreSQL:** `pg_isready -U travelsaver -d travelsaver_v2` (10s interval, 5 retries)
- **Redis:** `redis-cli ping` (10s interval, 5 retries)
- **Backend:** `GET /health` → `{ "status": "healthy" }`

---

## Scalability Considerations

### Current Architecture (Single-Server)

Suitable for development and early production (up to ~10K users).

### Growth Path

| Component | Current | Scaled |
|-----------|---------|--------|
| Compute | Docker Compose | Kubernetes (ECS/GKE) |
| Database | Single PostgreSQL | Read replicas + pgbouncer |
| Cache | Single Redis | Redis Cluster |
| CDN | None | CloudFront / Cloudflare |
| Queue | Synchronous | Celery + RabbitMQ |
| Search | SQL LIKE | Elasticsearch |
| Monitoring | Prometheus endpoint | Grafana + AlertManager |
| Logging | stdout | ELK Stack / CloudWatch |

---

*Document generated from TravelSaver V2 codebase analysis — March 2026*
