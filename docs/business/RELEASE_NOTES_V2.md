# TravelSaver V2.0.0 — Release Notes

> **Release Date:** March 2026 | **Type:** Major Release

---

## Overview

TravelSaver V2 is a ground-up rebuild of the travel savings and booking platform, delivering 25+ enterprise features across 4 applications, 230+ API endpoints, and 50+ database tables.

---

## New Features

### Payments & Financial

- **Multi-Gateway Payment Processing** — M-Pesa STK Push, Visa/Mastercard, PayPal, Bank Transfer
- **Digital Wallet** — KES-denominated wallet with daily (500K) and monthly (5M) limits
- **Staff-Initiated Payments** — Admin portal allows staff to process payments for walk-in customers
- **Refund Processing** — Automated refund to wallet with audit trail
- **Payment Reconciliation** — Finance manager reconciliation dashboard
- **Multi-Currency Support** — KES, USD, EUR, GBP, ZAR, TZS, UGX with real-time exchange rates
- **Card Tokenization** — Secure card storage with masked display
- **Recurring Payments** — Scheduled payment support for auto-save

### AI & Intelligence

- **AI Trip Planner** — Budget-based itinerary generation for African destinations
- **Personalized Recommendations** — Algorithmic matching based on preferences and history
- **Budget Optimizer** — Monthly savings calculation for travel goals
- **Safety Advisor** — Destination safety scoring with health and visa advisories
- **Smart Alerts** — AI-generated insights on price changes and travel opportunities
- **User Segmentation** — KMeans clustering for targeted marketing
- **Revenue Forecasting** — Linear regression-based predictions

### Savings & Goals

- **Savings Goals** — Target-based savings linked to destinations with progress tracking
- **Auto-Save** — Automated deposits (daily/weekly/monthly) from wallet
- **Group Savings (Chama)** — Collaborative saving with invite codes and contribution tracking
- **Savings Streaks** — Weekly deposit streaks with XP and level progression
- **Interest Accrual** — Configurable interest rates on savings goals

### Tourism Guide Marketplace

- **Guide Directory** — 15+ verified local guides with specializations
- **Guide Booking** — Direct booking with date selection and cost calculation
- **Reviews & Ratings** — User reviews with approval moderation
- **Availability Check** — Real-time guide availability status

### Gamification & Loyalty

- **5-Tier Loyalty System** — Bronze → Silver → Gold → Platinum → Diamond
- **Points Economy** — Earn on bookings, redeem for rewards
- **Badges & Achievements** — Milestone-based badge collection
- **Leaderboard** — Community savings leaderboard
- **Referral Program** — 1,000 points for both referrer and referee

### Security

- **TOTP Two-Factor Authentication** — Google Authenticator/Authy compatible
- **Backup Codes** — 10 single-use recovery codes (SHA-256 hashed)
- **Account Lockout** — 5 failed attempts → 30-minute lock
- **Activity Audit Trail** — All significant actions logged with IP and user agent
- **Role-Based Access Control** — 8 roles with granular permissions
- **Card Tokenization** — PCI-ready approach with no raw card storage

### Communication Service

- **5-Channel Notifications** — Email, SMS, Push, In-App, WhatsApp
- **25+ Message Templates** — Booking confirmations, payment receipts, alerts
- **User Preferences** — Per-channel opt-in/out with quiet hours
- **Admin Broadcasting** — Staff can send messages to individuals or all users
- **Communication Logs** — Full delivery history with status tracking

### Enterprise Features

- **Travel Buddy Matching** — Find co-travelers by destination, dates, budget
- **Carbon Footprint Tracking** — Per-booking CO2 estimation with offset option
- **Travel Insurance** — 3-tier insurance (Basic/Standard/Premium) via partners
- **Price Alerts** — Set target prices for destinations, get notified on drops
- **Price History** — Historical price tracking with season/demand modifiers
- **Wishlist** — Save destinations for later
- **Destination Weather** — 7-day weather forecasts and travel advisories
- **Global Search** — Unified search across destinations, guides, and FAQs

### Admin Portal

- **Customer 360° View** — Complete user profile with wallet, bookings, savings, activity
- **Staff Payment Processing** — Initiate payments on behalf of customers
- **Financial Dashboard** — Revenue, wallet volumes, payment gateway breakdown
- **Theme Management** — 5 themes (Default, Ocean, Sunset, Forest, Midnight)
- **CMS** — Page and section management with media library
- **AI Insights Dashboard** — Trend analysis, anomaly detection, recommendations
- **Community Moderation** — Content approval, flagging, featuring
- **Support Operations** — Ticket management, live chat, FAQ CRUD

### Platform

- **React 18 Frontends** — Admin Portal + Customer Website with TypeScript strict mode
- **React Native Mobile** — Expo-based iOS/Android app with 5-tab navigation
- **WebSocket Live Chat** — Real-time customer-agent communication
- **Docker Compose** — Full orchestration with health checks
- **Prometheus Metrics** — Request monitoring endpoint
- **Comprehensive Seed Data** — 20 users, 30+ destinations, 15 guides, 40+ bookings

---

## Improvements Over V1

- Complete backend rewrite in async FastAPI (from Flask)
- PostgreSQL 16 with async driver (from SQLite)
- Redis caching layer (new)
- JWT + 2FA authentication (from session-based)
- 8-role RBAC (from 2 roles)
- 4 payment gateways (from M-Pesa only)
- AI trip planning (new)
- Mobile app (new)
- Admin portal (new — was basic dashboard)
- 230+ endpoints (from ~30)
- 50+ database tables (from ~10)

---

## Known Limitations

1. **Payment gateways in demo mode** — Production API keys needed for live transactions
2. **Email/SMS not connected** — Communication service logs messages but doesn't send
3. **No file upload storage** — Media library uses URL references, not actual file uploads
4. **Search is SQL-based** — Full-text search would benefit from Elasticsearch
5. **No push notifications** — Infrastructure configured but no push service connected
6. **Single-server architecture** — Not horizontally scaled (Docker Compose only)
7. **No Alembic migrations** — Database created via SQLAlchemy create_all
8. **AI is algorithmic** — No LLM integration; recommendations based on rules and basic ML

---

## Upcoming in V2.1

- [ ] Production M-Pesa API integration (live STK Push)
- [ ] SendGrid email integration
- [ ] Africa's Talking SMS integration
- [ ] Firebase push notifications
- [ ] Elasticsearch for full-text search
- [ ] Alembic migration system
- [ ] Image upload to S3/GCS
- [ ] Mobile app store deployment (iOS + Android)
- [ ] Kubernetes deployment configuration
- [ ] Rate limiting middleware (production-grade)
- [ ] Webhook system for partner integrations
- [ ] Multi-language support (Swahili, French)

---

*TravelSaver V2.0.0 — March 2026*
