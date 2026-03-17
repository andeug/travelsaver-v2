# TravelSaver V2 — Testing Guide

> **Framework:** pytest + pytest-asyncio | **Coverage Target:** 80%+

---

## Testing Philosophy

TravelSaver V2 follows a **testing pyramid** approach:
1. **Unit Tests** — Individual functions and business logic
2. **Integration Tests** — API endpoints with real database
3. **End-to-End Tests** — Full user journeys across frontends

All backend tests use a **real test database** (not mocks) to catch migration and query issues.

---

## Backend Testing

### Setup

```bash
cd backend
pip install -r requirements.txt
# Tests use same Docker database — ensure it's running
docker-compose up -d db redis
```

### Configuration (`tests/conftest.py`)

The test suite provides shared fixtures:

- **`db`** — Async SQLAlchemy session connected to test database
- **`client`** — httpx.AsyncClient configured with backend app
- **`test_user`** — Pre-created user with known credentials
- **`auth_headers`** — Bearer token headers for authenticated requests
- **`admin_headers`** — Bearer token headers for admin requests
- **`test_destination`** — Pre-created destination

### Running Tests

```bash
# Run all tests
cd backend
python -m pytest

# Run with verbose output
python -m pytest -v

# Run specific test file
python -m pytest tests/test_auth.py

# Run specific test
python -m pytest tests/test_auth.py::test_register_user

# Run with coverage
python -m pytest --cov=app --cov-report=html

# Run only fast tests (skip slow integration)
python -m pytest -m "not slow"

# Parallel execution
python -m pytest -n auto
```

### Test Files

| File | Tests | Coverage |
|------|-------|----------|
| `tests/test_auth.py` | Registration, login, 2FA setup/verify/validate, token refresh, password change | Auth module |
| `tests/test_bookings.py` | Create booking, list, confirm, cancel, payment processing | Booking lifecycle |
| `tests/test_destinations.py` | List, search, filter, CRUD, reviews | Destinations module |
| `tests/test_wallet.py` | Top-up, balance check, transfers, transaction history | Wallet operations |
| `tests/test_admin.py` | Dashboard, user management, role changes | Admin endpoints |
| `tests/test_payments.py` | M-Pesa, Card, PayPal, Bank, refunds | Payment gateways |
| `tests/test_savings.py` | Goals CRUD, deposits, withdrawals, auto-save | Savings module |
| `tests/test_support.py` | Tickets, messages, FAQs, live chat | Support module |

### Writing New Tests

```python
import pytest
from httpx import AsyncClient

@pytest.mark.asyncio
async def test_create_booking(client: AsyncClient, auth_headers: dict, test_destination):
    """Test booking creation with valid data."""
    response = await client.post(
        "/api/v1/bookings",
        headers=auth_headers,
        json={
            "destination_id": str(test_destination.id),
            "booking_type": "trip",
            "start_date": "2026-06-01T00:00:00Z",
            "end_date": "2026-06-07T00:00:00Z",
            "travelers_count": 2,
            "total_amount": 150000,
            "currency": "KES",
        },
    )
    assert response.status_code == 201
    data = response.json()
    assert data["status"] == "pending"
    assert data["total_amount"] == 150000
    assert "booking_reference" in data

@pytest.mark.asyncio
async def test_create_booking_unauthorized(client: AsyncClient):
    """Test that unauthenticated users cannot create bookings."""
    response = await client.post("/api/v1/bookings", json={})
    assert response.status_code == 401
```

### Test Patterns

1. **Happy Path** — Valid input → expected output
2. **Auth Required** — No token → 401
3. **Permission Check** — Wrong role → 403
4. **Validation** — Invalid input → 422
5. **Not Found** — Invalid UUID → 404
6. **Duplicate** — Existing resource → 409
7. **Business Logic** — Insufficient balance → 400

---

## Frontend Testing

### TypeScript Compilation

```bash
# Admin Portal
cd admin-portal && npx tsc --noEmit

# Website
cd website && npx tsc --noEmit
```

### Component Testing (if configured)

```bash
# Using Vitest (Vite projects)
npm run test

# With coverage
npm run test -- --coverage
```

---

## End-to-End Test Scenarios

### Customer Journey

1. **Registration** → POST /auth/register → verify token returned
2. **Profile Setup** → PUT /users/me → add phone, country
3. **Browse Destinations** → GET /destinations → verify list
4. **View Destination** → GET /destinations/{id} → verify details
5. **Create Savings Goal** → POST /savings → link to destination
6. **Top Up Wallet** → POST /wallet/top-up (M-Pesa) → verify balance
7. **Deposit to Goal** → POST /savings/{id}/deposit → verify amounts
8. **Create Booking** → POST /bookings → verify reference
9. **Pay for Booking** → PUT /bookings/{id}/payment → verify paid
10. **Submit Review** → POST /destinations/{id}/reviews → verify created

### Admin Journey

1. **Login with 2FA** → POST /auth/login → 2FA challenge → validate
2. **Dashboard** → GET /admin/dashboard → verify stats
3. **View Users** → GET /admin/users → verify list
4. **Process Refund** → POST /payments/admin/refund → verify wallet credited
5. **Manage Tickets** → GET/PUT /support/tickets → verify workflow
6. **Analytics** → GET /analytics/dashboard/stats → verify data

### Payment Journey (per gateway)

1. **M-Pesa** → STK Push → callback → wallet credited
2. **Card** → Charge → verify fee calculation → wallet credited
3. **PayPal** → Create order → capture → wallet credited
4. **Bank** → Initiate → staff confirm → wallet credited

---

## Test Data

### Demo Credentials

| Email | Password | Role |
|-------|----------|------|
| admin@travelsaver.com | Admin123! | super_admin |
| sarah@travelsaver.com | Admin123! | admin |
| john@example.com | Password123! | user |
| jane@example.com | Password123! | user |
| support@travelsaver.com | Support123! | support_agent |
| finance@travelsaver.com | Finance123! | finance_manager |

### Test Payment Data

| Gateway | Test Data | Result |
|---------|-----------|--------|
| M-Pesa | +254712345678 | Success |
| Card | 4242424242424242, 12/28, 123 | Success |
| Card | 4000000000000002 | Decline |
| PayPal | test@paypal.com | Success |
| Bank | Any reference | Pending (needs staff confirm) |

---

## CI/CD Integration

### GitHub Actions

```yaml
name: Test Suite
on: [push, pull_request]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: test
          POSTGRES_PASSWORD: test
          POSTGRES_DB: travelsaver_test
        ports: ["5432:5432"]
      redis:
        image: redis:7-alpine
        ports: ["6379:6379"]

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r backend/requirements.txt
      - run: |
          cd backend
          DATABASE_URL="postgresql+asyncpg://test:test@localhost:5432/travelsaver_test" \
          REDIS_URL="redis://localhost:6379/0" \
          SECRET_KEY="test-secret" \
          JWT_SECRET_KEY="test-jwt-secret" \
          python -m pytest --cov=app --cov-report=xml
      - uses: codecov/codecov-action@v4

  frontend-typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - run: cd admin-portal && npm ci && npx tsc --noEmit
      - run: cd website && npm ci && npx tsc --noEmit
```

---

## QA Verification Matrix

Based on the QA testing mandate, verify:

| Area | Tests |
|------|-------|
| Auth | Register, login, 2FA, refresh, password reset |
| Wallet | All 4 gateways, balance updates, limits |
| Savings | CRUD, deposits, withdrawals, auto-save, groups |
| Bookings | Create, confirm, cancel, refund, sub-bookings |
| Destinations | CRUD, search, filter, reviews, images |
| Guides | CRUD, book, review, availability |
| Support | Tickets (full lifecycle), FAQs, live chat |
| Admin | Dashboard, user mgmt, role changes, settings |
| Payments | All gateways, refunds, reconciliation |
| AI | Trip plan, recommendations, budget optimizer |
| Community | Posts, comments, moderation |
| Enterprise | Buddies, weather, gamification, groups, alerts |

---

*Testing guide for TravelSaver V2 — March 2026*
