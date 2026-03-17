# TravelSaver V2 - Enterprise Travel Booking & Savings Platform

TravelSaver V2 is a full-stack travel booking and savings platform focused on Kenya and East Africa. It features AI-powered trip planning, digital wallets with M-Pesa integration, TOTP-based 2FA, and a comprehensive admin portal.

## Quick Start (Docker)

### Prerequisites

- Docker & Docker Compose 2.0+
- Node.js 18+ and npm (for mobile app only)
- Git

### 1. Start all services

```bash
git clone <repo-url>
cd travelsaver-v2
docker compose up -d
```

This starts 6 containers:
| Service | URL | Description |
|---------|-----|-------------|
| Backend API | http://localhost:8000 | FastAPI + PostgreSQL |
| API Docs | http://localhost:8000/docs | Swagger UI |
| Admin Portal | http://localhost:3010 | React admin dashboard |
| Website | http://localhost:3011 | Customer-facing React site |
| PostgreSQL | localhost:5434 | Database |
| Redis | localhost:6381 | Cache |

The database is automatically created and seeded with demo data on first startup.

### 2. Verify everything is running

```bash
docker compose ps
# All containers should show "Up" and "healthy"
```

### 3. Log in

Open http://localhost:3011 (website) or http://localhost:3010 (admin portal).

## Demo Credentials

| Role | Email | Password | 2FA |
|------|-------|----------|-----|
| Super Admin | admin@travelsaver.com | Admin@123456 | Enabled (TOTP) |
| Support Agent | support@travelsaver.com | Support@123456 | Enabled (TOTP) |
| Content Manager | content@travelsaver.com | Content@123456 | No |
| Data Analyst | analyst@travelsaver.com | Analyst@123456 | No |
| Guide Manager | guide.manager@travelsaver.com | Guide@123456 | No |
| Finance Manager | finance@travelsaver.com | Finance@123456 | No |
| Demo User | demo@travelsaver.com | Demo@123456 | No |
| Regular User | jane@example.com | User@123456 | No |

### 2FA Login (Admin & Support)

Admin and Support accounts have TOTP 2FA enabled. When you log in, you'll receive a `temp_token` instead of access tokens. To complete login:

1. The shared demo TOTP secret is: `JBSWY3DPEHPK3PXP`
2. Use any TOTP app (Google Authenticator, Authy) to generate a code
3. Call `POST /api/v1/auth/2fa/validate` with `{ "temp_token": "...", "code": "123456" }`

For non-2FA accounts (demo@travelsaver.com, etc.), login returns tokens directly.

## Mobile App (React Native / Expo)

The mobile app runs locally via Expo and connects to the Docker backend.

### Setup

```bash
cd mobile

# Install dependencies (already done if node_modules exists)
npm install

# Update API URL to your machine's local IP
# Edit mobile/constants/config.ts and set BASE_URL to your IP:
# BASE_URL: 'http://<YOUR_LOCAL_IP>:8000/api/v1'
```

Find your local IP:
```bash
# macOS
ipconfig getifaddr en0

# Linux
hostname -I | awk '{print $1}'
```

### Run the app

```bash
cd mobile

# Start Expo dev server
npx expo start

# Options:
# Press 'w' to open in web browser
# Press 'i' to open in iOS Simulator (requires Xcode)
# Press 'a' to open in Android Emulator (requires Android Studio)
# Scan QR code with Expo Go app on your phone
```

### Preview on physical device

1. Install **Expo Go** from App Store (iOS) or Play Store (Android)
2. Make sure your phone and laptop are on the same WiFi network
3. Run `npx expo start` in the `mobile/` directory
4. Scan the QR code shown in the terminal with your phone's camera (iOS) or Expo Go app (Android)

### Preview on simulators

**iOS Simulator** (macOS only):
```bash
# Install Xcode from App Store, then:
xcode-select --install
npx expo start --ios
```

**Android Emulator**:
```bash
# Install Android Studio, create an AVD, then:
npx expo start --android
```

## Seed Data Overview

The platform comes pre-seeded with:

- **20 users** with Kenyan names and KES wallets (balance: KES 50,000-200,000)
- **30 African destinations** (Kenya, Tanzania, Uganda, Rwanda, Ethiopia, South Africa, Morocco, Egypt, etc.)
- **Destination images** from Unsplash for each destination
- **15 tourism guides** based in Kenya
- **5 reward tiers** (Bronze, Silver, Gold, Platinum, Diamond)
- **Bookings, transactions, tickets, FAQs, notifications, community posts** for each user
- **Analytics events and AI insights**
- **Exchange rates** (KES to USD, EUR, GBP, TZS, UGX)

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.12, FastAPI, SQLAlchemy 2.0 (async), Pydantic v2 |
| Database | PostgreSQL 16, asyncpg |
| Cache | Redis 7 |
| Auth | JWT (access + refresh tokens), TOTP 2FA (pyotp) |
| Payments | M-Pesa STK Push, Card (Visa/MC), PayPal, Bank Transfer, Wallet |
| Admin Portal | React 18, TypeScript, React Query, Tailwind CSS, Recharts |
| Website | React 18, TypeScript, React Query, Tailwind CSS, Framer Motion |
| Mobile | React Native (Expo 51), TypeScript, Zustand, Expo Router |
| Proxy | Nginx |
| Containers | Docker, Docker Compose |

## API Endpoints

All endpoints are prefixed with `/api/v1`. Full Swagger docs at http://localhost:8000/docs.

| Module | Endpoints | Auth Required |
|--------|-----------|---------------|
| Auth | register, login, refresh, me, change-password, forgot-password, 2fa/* | Varies |
| Users | profile CRUD, update profile | Yes |
| Destinations | list, get, create, update, delete, reviews, images | Varies |
| Bookings | list, create, get, update, cancel | Yes |
| Savings | goals CRUD, deposit, withdraw, auto-save | Yes |
| Wallet | balance, history, deposit, withdraw, transfer | Yes |
| Guides | list, get, book, review | Varies |
| Support | tickets CRUD, FAQs, live chat sessions | Varies |
| Rewards | tiers, rewards, user rewards | Varies |
| Community | posts, comments | Yes |
| Notifications | list, mark read, preferences | Yes |
| CMS | pages, sections, themes, media | Admin |
| Analytics | events, insights, reports, dashboard | Admin |
| Admin | dashboard, user management, staff, settings | Admin |
| AI | trip planner, recommendations, budget optimizer, safety advisor | Yes |
| Payments | process, verify, refund | Yes |
| Communications | logs, preferences | Varies |
| Enterprise | buddies, weather, advisories, badges, groups, price alerts, insurance, carbon, wishlists, exchange rates, referrals | Varies |

## Resetting the Database

If you need to reset to fresh seed data:

```bash
# Drop and recreate all tables
docker compose exec db psql -U travelsaver -d travelsaver_v2 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"

# Restart backend to recreate tables and re-seed
docker compose restart backend
```

## Rebuilding

```bash
# Rebuild all containers
docker compose build --no-cache
docker compose up -d

# Rebuild specific service
docker compose build backend --no-cache
docker compose up -d backend
```

## Logs

```bash
# All services
docker compose logs -f

# Specific service
docker compose logs -f backend

# Last 50 lines
docker compose logs backend --tail=50
```

## License

MIT
