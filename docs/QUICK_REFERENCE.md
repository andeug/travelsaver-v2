# TravelSaver V2 — Quick Reference Card

---

## Service URLs

| Service | URL | Port |
|---------|-----|------|
| Backend API | http://localhost:8000 | 8000 |
| Swagger Docs | http://localhost:8000/docs | 8000 |
| ReDoc | http://localhost:8000/redoc | 8000 |
| Admin Portal | http://localhost:3010 | 3010 |
| Customer Website | http://localhost:3011 | 3011 |
| Nginx Proxy | http://localhost:8880 | 8880 |
| Health Check | http://localhost:8000/health | 8000 |
| Metrics | http://localhost:8000/metrics | 8000 |
| PostgreSQL | localhost:5434 | 5434 |
| Redis | localhost:6381 | 6381 |

---

## Demo Credentials

### Customers

| Email | Password | Tier |
|-------|----------|------|
| john@example.com | Password123! | silver |
| jane@example.com | Password123! | gold |
| peter@example.com | Password123! | bronze |
| mary@example.com | Password123! | platinum |
| david@example.com | Password123! | bronze |
| sarah.customer@example.com | Password123! | silver |
| james@example.com | Password123! | bronze |
| lucy@example.com | Password123! | gold |
| tom@example.com | Password123! | bronze |
| grace@example.com | Password123! | silver |
| daniel@example.com | Password123! | bronze |
| faith@example.com | Password123! | bronze |

### Staff

| Email | Password | Role |
|-------|----------|------|
| admin@travelsaver.com | Admin123! | super_admin |
| sarah@travelsaver.com | Admin123! | admin |
| mike@travelsaver.com | Admin123! | admin |
| support@travelsaver.com | Support123! | support_agent |
| support2@travelsaver.com | Support123! | support_agent |
| finance@travelsaver.com | Finance123! | finance_manager |
| guide.mgr@travelsaver.com | Guide123! | guide_manager |
| analyst@travelsaver.com | Analyst123! | data_analyst |

---

## Test Payment Info

| Gateway | Test Data | Expected Result |
|---------|-----------|-----------------|
| **M-Pesa** | Phone: +254712345678 | Success |
| **Card (success)** | 4242 4242 4242 4242, 12/28, CVV: 123 | Approved |
| **Card (decline)** | 4000 0000 0000 0002 | Declined |
| **PayPal** | test@paypal.com | Success |
| **Bank Transfer** | Any reference number | Pending (staff confirms) |

---

## Common API Calls

### Login
```bash
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@travelsaver.com","password":"Admin123!"}'
```

### Get Current User
```bash
TOKEN="<access_token_from_login>"
curl http://localhost:8000/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN"
```

### List Destinations
```bash
curl "http://localhost:8000/api/v1/destinations?limit=5"
```

### Search
```bash
curl "http://localhost:8000/api/v1/search?q=kenya&type=destinations"
```

### Top Up Wallet (M-Pesa)
```bash
curl -X POST http://localhost:8000/api/v1/wallet/top-up \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"amount":5000,"payment_method":"mpesa","phone_number":"+254712345678"}'
```

### Create Savings Goal
```bash
curl -X POST http://localhost:8000/api/v1/savings \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"Mombasa Trip","target_amount":50000,"currency":"KES"}'
```

### Create Booking
```bash
curl -X POST http://localhost:8000/api/v1/bookings \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"destination_id":"<uuid>","booking_type":"trip","start_date":"2026-06-01T00:00:00Z","end_date":"2026-06-07T00:00:00Z","travelers_count":2,"total_amount":75000}'
```

### Get Exchange Rates
```bash
curl "http://localhost:8000/api/v1/currency/rates?base=KES"
```

### Convert Currency
```bash
curl "http://localhost:8000/api/v1/currency/convert?amount=10000&from_currency=KES&to_currency=USD"
```

---

## Docker Commands

```bash
# Start all services
docker-compose up -d --build

# Stop all services
docker-compose down

# Stop and remove data
docker-compose down -v

# View logs
docker-compose logs -f backend

# Restart a service
docker-compose restart backend

# Check status
docker-compose ps

# Shell into backend
docker exec -it travelsaver_backend bash

# Shell into database
docker exec -it travelsaver_db psql -U travelsaver -d travelsaver_v2

# Redis CLI
docker exec -it travelsaver_redis redis-cli
```

---

## Database Commands

```sql
-- Connect: docker exec -it travelsaver_db psql -U travelsaver -d travelsaver_v2

-- List all tables
\dt

-- Count users
SELECT COUNT(*) FROM users;

-- List users with roles
SELECT email, role, is_active, is_2fa_enabled FROM users ORDER BY role;

-- Check wallet balances
SELECT u.email, w.balance, w.currency FROM wallets w JOIN users u ON u.id = w.user_id;

-- Active savings goals
SELECT u.email, sg.name, sg.target_amount, sg.current_amount
FROM savings_goals sg JOIN users u ON u.id = sg.user_id
WHERE NOT sg.is_completed;

-- Recent bookings
SELECT b.booking_reference, b.status, b.total_amount, u.email
FROM bookings b JOIN users u ON u.id = b.user_id
ORDER BY b.created_at DESC LIMIT 10;

-- Destination count by country
SELECT country, COUNT(*) FROM destinations GROUP BY country ORDER BY COUNT(*) DESC;

-- Payment summary by gateway
SELECT gateway, COUNT(*), SUM(amount) FROM payment_transactions GROUP BY gateway;
```

---

## Useful Debugging Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/health` | GET | Service health check |
| `/metrics` | GET | Prometheus metrics |
| `/docs` | GET | Swagger UI (interactive API docs) |
| `/redoc` | GET | ReDoc (readable API docs) |
| `/api/v1/admin/status` | GET | System status (admin auth) |
| `/api/v1/admin/dashboard` | GET | Admin dashboard data (admin auth) |
| `/api/v1/analytics/dashboard/stats` | GET | Analytics stats (admin auth) |

---

## Key File Locations

| What | Path |
|------|------|
| Backend entry | `backend/app/main.py` |
| Database models | `backend/app/models/*.py` |
| API routes | `backend/app/api/v1/*.py` |
| Auth dependencies | `backend/app/api/deps.py` |
| Payment service | `backend/app/services/payment_service.py` |
| Seed data | `backend/app/seed.py` |
| Security utils | `backend/app/core/security.py` |
| Config | `backend/app/core/config.py` |
| Admin routes | `admin-portal/src/App.tsx` |
| Website routes | `website/src/App.tsx` |
| Mobile tabs | `mobile/app/(tabs)/_layout.tsx` |
| Docker config | `docker-compose.yml` |

---

*Quick Reference for TravelSaver V2 — March 2026*
