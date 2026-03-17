# TravelSaver V2

![Version](https://img.shields.io/badge/version-2.0.0-teal) ![License](https://img.shields.io/badge/license-Proprietary-blue) ![Python](https://img.shields.io/badge/python-3.12-blue) ![React](https://img.shields.io/badge/react-18-61dafb) ![PostgreSQL](https://img.shields.io/badge/postgresql-16-336791) ![Docker](https://img.shields.io/badge/docker-compose-2496ED)

**Save Smart. Travel Far.** — Africa's first integrated travel savings and booking platform.

TravelSaver V2 is an enterprise-grade platform combining digital wallets, savings goals, multi-gateway payments (M-Pesa, Card, PayPal, Bank Transfer), AI trip planning, a tourism guide marketplace, group savings (Chama), and gamified loyalty rewards — all purpose-built for the African travel market. Four applications, 230+ API endpoints, 50+ database tables, and 27 API modules.

---

## Key Features

| Feature | Description |
|---------|-------------|
| Digital Wallet | M-Pesa, Visa/MC, PayPal, Bank Transfer — multi-currency |
| Savings Goals | Target-based savings linked to destinations, auto-save |
| Group Savings (Chama) | Pool funds with friends/family via invite codes |
| AI Trip Planner | Budget-optimized itineraries for African destinations |
| Guide Marketplace | 15+ verified local guides with booking & reviews |
| 2FA Security | TOTP with backup codes, account lockout |
| Admin Portal | Customer 360°, financial ops, CMS, analytics |
| Gamification | 5-tier loyalty, points, badges, streaks, leaderboard |
| Travel Insurance | Basic/Standard/Premium coverage tiers |
| Carbon Tracking | Per-booking CO2 estimation with offset option |

---

## Architecture

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Admin Portal │  │   Website    │  │  Mobile App  │
│ React 18     │  │  React 18    │  │ React Native │
│ :3010        │  │  :3011       │  │  Expo        │
└──────┬───────┘  └──────┬───────┘  └──────┬───────┘
       │                 │                  │
       └─────────────────┼──────────────────┘
                         │
                ┌────────┴────────┐
                │  Nginx :8880    │
                └────────┬────────┘
                         │
                ┌────────┴────────┐
                │ FastAPI :8000   │
                │ 27 modules      │
                │ 230+ endpoints  │
                └───┬─────────┬───┘
                    │         │
            ┌───────┴──┐ ┌───┴────────┐
            │ PG 16    │ │ Redis 7    │
            │ 50+ tbls │ │ Cache      │
            └──────────┘ └────────────┘
```

---

## Quick Start

```bash
git clone <repo-url> && cd travelsaver-v2
docker-compose up -d --build          # Start all services (~30s)
open http://localhost:3010             # Admin Portal
open http://localhost:3011             # Customer Website
curl http://localhost:8000/health      # API Health Check
```

---

## Demo Credentials

### Staff Accounts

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

### Customer Accounts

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

### Test Payment Details

| Gateway | Test Data | Result |
|---------|-----------|--------|
| M-Pesa | +254712345678 | Success |
| Card (success) | 4242424242424242, 12/28, 123 | Approved |
| Card (decline) | 4000000000000002 | Declined |
| PayPal | test@paypal.com | Success |
| Bank Transfer | Any reference | Pending → Staff confirm |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | FastAPI, Python 3.12, async/await |
| ORM | SQLAlchemy 2.0 (async) |
| Database | PostgreSQL 16 (asyncpg) |
| Cache | Redis 7 |
| Admin Portal | React 18, TypeScript, Tailwind CSS, React Query |
| Website | React 18, TypeScript, Tailwind CSS, Vite |
| Mobile | React Native, Expo, Expo Router |
| Auth | JWT (HS256), TOTP 2FA (pyotp), bcrypt |
| Payments | M-Pesa, Card, PayPal, Bank Transfer |
| Infrastructure | Docker Compose, Nginx, Prometheus |

---

## Project Structure

```
travelsaver-v2/
├── backend/                  # FastAPI backend (Python 3.12)
│   ├── app/
│   │   ├── main.py           # App entry, middleware, routers
│   │   ├── core/             # Config, database, security
│   │   ├── api/v1/           # 27 route modules (230+ endpoints)
│   │   ├── models/           # SQLAlchemy models (50+ tables)
│   │   ├── services/         # PaymentService, etc.
│   │   └── seed.py           # Demo data
│   └── tests/                # pytest-asyncio tests
├── admin-portal/             # Staff dashboard (React 18)
│   └── src/pages/            # 20+ admin pages
├── website/                  # Customer site (React 18)
│   └── src/pages/            # 14 pages
├── mobile/                   # iOS/Android (React Native Expo)
│   └── app/(tabs)/           # 5-tab navigation
├── nginx/                    # Reverse proxy config
├── docs/                     # Documentation (21 documents)
├── docker-compose.yml        # Full orchestration
└── README.md
```

---

## Development Commands

### Docker

```bash
docker-compose up -d --build     # Start all
docker-compose down              # Stop all
docker-compose down -v           # Stop + reset data
docker-compose logs -f backend   # View logs
```

### Backend (Local)

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
python -m pytest -v              # Run tests
```

### Admin Portal

```bash
cd admin-portal && npm install
npm run dev                      # Dev server (:5173)
npm run build                    # Production build
npx tsc --noEmit                 # Type check
```

### Website

```bash
cd website && npm install
npm run dev                      # Dev server (:5174)
npm run build                    # Production build
```

### Mobile

```bash
cd mobile && npm install
npx expo start                   # Dev server (QR code)
```

---

## Documentation

| Document | Path |
|----------|------|
| System Architecture | [docs/architecture/SYSTEM_ARCHITECTURE.md](docs/architecture/SYSTEM_ARCHITECTURE.md) |
| Architecture Diagrams (Mermaid) | [docs/architecture/SYSTEM_DIAGRAM.md](docs/architecture/SYSTEM_DIAGRAM.md) |
| Database Schema | [docs/technical/DATABASE_SCHEMA.md](docs/technical/DATABASE_SCHEMA.md) |
| API Reference | [docs/api/API_REFERENCE.md](docs/api/API_REFERENCE.md) |
| Deployment Guide | [docs/technical/DEPLOYMENT_GUIDE.md](docs/technical/DEPLOYMENT_GUIDE.md) |
| Security Documentation | [docs/technical/SECURITY.md](docs/technical/SECURITY.md) |
| Testing Guide | [docs/technical/TESTING_GUIDE.md](docs/technical/TESTING_GUIDE.md) |
| Quick Reference | [docs/QUICK_REFERENCE.md](docs/QUICK_REFERENCE.md) |
| Business Plan | [docs/business/BUSINESS_PLAN.md](docs/business/BUSINESS_PLAN.md) |
| Release Notes | [docs/business/RELEASE_NOTES_V2.md](docs/business/RELEASE_NOTES_V2.md) |
| Terms of Service | [docs/legal/TERMS_OF_SERVICE.md](docs/legal/TERMS_OF_SERVICE.md) |
| Privacy Policy | [docs/legal/PRIVACY_POLICY.md](docs/legal/PRIVACY_POLICY.md) |
| Developer Onboarding | [docs/onboarding/DEVELOPER_ONBOARDING.md](docs/onboarding/DEVELOPER_ONBOARDING.md) |
| Customer User Guide | [docs/user-guides/TravelSaver_Customer_Guide.docx](docs/user-guides/TravelSaver_Customer_Guide.docx) |
| Admin User Guide | [docs/user-guides/TravelSaver_Admin_Guide.docx](docs/user-guides/TravelSaver_Admin_Guide.docx) |
| API Integration Guide | [docs/user-guides/TravelSaver_API_Integration_Guide.docx](docs/user-guides/TravelSaver_API_Integration_Guide.docx) |
| Stakeholder Report | [docs/business/TravelSaver_V2_Stakeholder_Report.docx](docs/business/TravelSaver_V2_Stakeholder_Report.docx) |
| Investor Pitch Deck | [docs/pitch-decks/TravelSaver_V2_Investor_Pitch.pptx](docs/pitch-decks/TravelSaver_V2_Investor_Pitch.pptx) |
| Product Demo Deck | [docs/pitch-decks/TravelSaver_V2_Product_Demo.pptx](docs/pitch-decks/TravelSaver_V2_Product_Demo.pptx) |
| Technical Architecture Deck | [docs/pitch-decks/TravelSaver_V2_Technical_Architecture.pptx](docs/pitch-decks/TravelSaver_V2_Technical_Architecture.pptx) |

---

## API Endpoints (Summary)

| Module | Prefix | Endpoints | Auth |
|--------|--------|-----------|------|
| Auth | `/auth` | 12 | Mixed |
| Users | `/users` | 9 | Mixed |
| Destinations | `/destinations` | 8 | Mixed |
| Bookings | `/bookings` | 9 | Required |
| Wallet | `/wallet` | 8 | Required |
| Payments | `/payments` | 20+ | Mixed |
| Savings | `/savings` | 10 | Required |
| Guides | `/guides` | 9 | Mixed |
| Support | `/support` | 18 | Mixed |
| CMS | `/cms` | 16 | Mixed |
| Analytics | `/analytics` | 12 | Admin+ |
| Admin | `/admin` | 14 | Admin+ |
| Rewards | `/rewards` | 13 | Mixed |
| AI | `/ai` | 7 | Mixed |
| Community | `/community` | 12 | Mixed |
| Notifications | `/notifications` | 10 | Required |
| Communications | `/communications` | 8 | Mixed |
| + 10 more | Various | 40+ | Mixed |

**Total: 230+ endpoints across 27 modules**

---

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit changes (`git commit -m "feat: description"`)
4. Push to branch (`git push origin feature/your-feature`)
5. Open a Pull Request

---

## License

Proprietary. All rights reserved. Copyright 2026 TravelSaver Ltd.

---

## Contact

**Andrew Simiyu** — Founder & CEO
Email: andrew.simiyu@turaco.insure
Location: Nairobi, Kenya
