# TravelSaver V2 Enterprise System - Complete Development Prompt

## Executive Summary

You are an expert full-stack developer tasked with understanding, maintaining, enhancing, and deploying **TravelSaver V2**, an enterprise-grade travel savings and booking platform. This prompt contains all the essential information needed to work with every component of the system. You should treat this as your complete reference guide and can refer back to sections as needed during development.

TravelSaver V2 is a sophisticated platform that combines:
- **Travel booking engine** (hotels, flights, cars, packages)
- **Digital wallet system** with transaction management
- **Goal-based savings platform** linked to destinations
- **AI-powered travel recommendations** and budget optimization
- **Tourism guide marketplace** with availability management
- **Rewards system** with tiered benefits and cashback
- **Enterprise admin portal** for staff management and analytics
- **Community features** including travel posts and moderation
- **Real-time support system** with live chat and ticket management

---

## 1. System Architecture Overview

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     Client Layer (Port 80/443)                  │
├─────────────────────────────────────────────────────────────────┤
│  Admin Portal (3000)  │  Website (3001)  │  Mobile (Expo)       │
│  React + TypeScript   │  React + TypeScript  │  React Native     │
└───────────────┬───────────────────┬──────────────────┬──────────┘
                │                   │                  │
         ┌──────┴──────────┬────────┴────────┬─────────┴──────┐
         │                 │                 │                │
    ┌────▼────────────────▼─────────────────▼────────────┐
    │         Nginx Reverse Proxy (Port 80/443)          │
    │  Routing | SSL Termination | Load Balancing        │
    └────┬─────────────────────────────────────────────────┘
         │
    ┌────▼──────────────────────────────────────────────┐
    │    FastAPI Backend (Port 8000)                     │
    │  • Authentication & JWT                            │
    │  • 60+ REST API Endpoints                          │
    │  • WebSocket (Real-time Chat/Notifications)        │
    │  • Async Database Operations                       │
    │  • AI/ML Analytics Engine                          │
    │  • Payment Processing                              │
    │  • Rate Limiting & Security                        │
    └────┬──────────────────────────────────────┬────────┘
         │                                      │
    ┌────▼──────────────────┐      ┌──────────▼──────────┐
    │  PostgreSQL Database   │      │   Redis Cache        │
    │  (Port 5434/5432)      │      │   (Port 6380/6379)   │
    │  • 30+ Data Models     │      │  • Session Storage   │
    │  • Transactions        │      │  • Rate Limiting     │
    │  • ACID Compliance     │      │  • Pub/Sub           │
    │  • Alembic Migrations  │      │  • Caching           │
    └────────────────────────┘      └──────────────────────┘
```

### Technology Stack

**Backend:**
- Python 3.12+ with FastAPI 0.104.1
- SQLAlchemy 2.0 with async support (asyncpg for PostgreSQL)
- PostgreSQL 16 (primary), MySQL/SQLite support
- Redis 7 for caching and pub/sub
- Pydantic v2 for data validation
- Alembic for database migrations

**Frontend (Admin Portal & Website):**
- React 18.2 with TypeScript strict mode
- Vite 5 for fast HMR development
- Tailwind CSS 3.3 for styling
- React Router 6.20 for client-side routing
- React Query (@tanstack/react-query 5.28) for server state management
- Recharts 2.10 for analytics visualizations
- Framer Motion 10.16 for animations
- Lucide React 0.294 for icons

**Mobile:**
- React Native 0.73+ with Expo
- Expo Router for navigation
- Native device features integration

**Infrastructure:**
- Docker & Docker Compose for containerization
- Nginx (Alpine) for reverse proxy and SSL termination
- PostgreSQL 16 Alpine for database
- Redis 7 Alpine for caching
- Prometheus for metrics collection
- Kubernetes deployment manifests (for production)

**Security & Monitoring:**
- JWT (Python-Jose 3.3.0) with refresh token rotation
- Bcrypt password hashing (passlib 1.7.4)
- CORS middleware with configurable origins
- Rate limiting (slowapi 0.1.9)
- Prometheus metrics export
- Sentry integration for error tracking
- Request/response logging with Loki

---

## 2. System Features & Modules

### 2.1 Authentication & Authorization

**Implementation:**
- Unified authentication system serving customers and staff
- JWT-based stateless authentication with access + refresh tokens
- Role-based access control (RBAC) middleware
- 2FA capability (framework in place)
- Login attempt tracking with account lockout
- Activity logging for all staff actions

**User Roles:**
1. `user` - Regular customer, full website/mobile access
2. `support_agent` - Support team, ticket management
3. `content_manager` - CMS, page/media management
4. `data_analyst` - Analytics, reporting, insights
5. `guide_manager` - Tourism guide directory management
6. `finance_manager` - Payment, refund, financial operations
7. `admin` - All features except staff management
8. `super_admin` - Complete system access, staff management

**Key Endpoints:**
- `POST /api/v1/auth/register` - User registration
- `POST /api/v1/auth/login` - Email/password authentication
- `POST /api/v1/auth/refresh` - Token refresh
- `POST /api/v1/auth/logout` - Invalidate session
- `POST /api/v1/auth/verify-email` - Email verification
- `POST /api/v1/auth/2fa/setup` - Enable two-factor auth
- `POST /api/v1/auth/2fa/verify` - Verify 2FA code

**Database Models:**
- `User` - Core user account (UUID, email, hashed password, role, 2FA status, login tracking)
- `UserProfile` - Customer profile (avatar, location, preferences, tier, points, referrals)
- `StaffProfile` - Staff details (department, position, permissions, ticket capacity, satisfaction)
- `ActivityLog` - Action audit trail (user, action, resource, IP, timestamp)

---

### 2.2 Wallet & Payments System

**Features:**
- Digital wallet with balance tracking and transaction history
- Top-up functionality with payment gateway integration
- Daily/monthly spending limits (default: $5,000/$50,000)
- Peer-to-peer transfers between wallets
- Multi-currency support (with exchange rates)
- Transaction reversal for refunds
- Wallet freeze capability for security
- Automated interest accrual (configurable rates)
- Cashback and bonus credit system

**Transaction Types:**
- TOP_UP - Deposit from external payment method
- PAYMENT - Spend from wallet
- REFUND - Money returned to wallet
- CASHBACK - Reward from completed bookings
- TRANSFER_IN/OUT - P2P transfers
- SAVINGS_DEPOSIT/WITHDRAW - Savings interactions
- INTEREST - Accrued interest earnings

**Key Endpoints:**
- `GET /api/v1/wallet` - Get wallet balance & limits
- `GET /api/v1/wallet/transactions` - Transaction history
- `POST /api/v1/wallet/top-up` - Add funds
- `POST /api/v1/wallet/transfer` - Send money to another user
- `POST /api/v1/wallet/withdraw` - Request withdrawal
- `PUT /api/v1/wallet/freeze` - Freeze/unfreeze wallet
- `PUT /api/v1/wallet/limits` - Update spending limits

**Database Models:**
- `Wallet` - Balance, limits, status (active/frozen)
- `WalletTransaction` - Individual transactions with amounts and types
- `PaymentMethod` - Stored payment instruments (encrypted)
- `TransactionReceipt` - Detailed transaction records with reconciliation data

---

### 2.3 Savings Platform

**Features:**
- Goal-based savings linked to destinations or custom goals
- Automated recurring savings (daily, weekly, monthly)
- Goal progress tracking with visual representations
- Milestone achievements with rewards
- Interest earning on savings balance
- Savings goal templates for popular destinations
- Budget recommendations based on destination
- Savings deadline alerts
- Family/group savings pools (cooperative goals)

**Goal Categories:**
- Beach vacation
- Mountain adventure
- Cultural exploration
- Food tour
- Luxury retreat
- Budget backpacking
- Business trip
- Family reunion
- Custom destination

**Key Endpoints:**
- `POST /api/v1/savings/goals` - Create savings goal
- `GET /api/v1/savings/goals` - List user's goals
- `GET /api/v1/savings/goals/{goal_id}` - Goal details with progress
- `PUT /api/v1/savings/goals/{goal_id}` - Update goal
- `POST /api/v1/savings/goals/{goal_id}/contribute` - Add to goal
- `POST /api/v1/savings/goals/{goal_id}/withdraw` - Withdraw from goal
- `GET /api/v1/savings/goals/{goal_id}/milestones` - Milestone achievements

**Database Models:**
- `SavingsGoal` - Goal details (destination, amount, deadline, auto-save settings)
- `SavingsTransaction` - Individual contributions/withdrawals
- `SavingsMilestone` - Achievement tracking with rewards
- `SavingsTemplate` - Pre-configured goal templates for destinations

---

### 2.4 Booking Engine

**Features:**
- Multi-step booking workflow (search → select → customize → payment)
- Hotels, flights, cars, vacation packages, guide bookings
- Real-time availability and pricing
- Flexible date selections with date range support
- Traveler count and room type selection
- Special requests and preferences
- Price breakdown and fee transparency
- Booking confirmation with reference numbers
- Cancellation policies and refund management
- Automatic status tracking (pending → confirmed → completed)
- Insurance option for trips

**Booking Types:**
- TRIP - Full vacation package
- HOTEL - Hotel accommodation
- FLIGHT - Flight tickets
- CAR - Car rental
- PACKAGE - Multi-component bundle
- GUIDE - Tourism guide services

**Booking Statuses:**
- PENDING - Awaiting confirmation
- CONFIRMED - Confirmed with payment
- IN_PROGRESS - Currently ongoing
- COMPLETED - Trip finished
- CANCELLED - User cancelled
- REFUNDED - Money returned

**Key Endpoints:**
- `GET /api/v1/bookings/search` - Search available bookings
- `POST /api/v1/bookings` - Create booking
- `GET /api/v1/bookings` - List user bookings
- `GET /api/v1/bookings/{booking_id}` - Booking details
- `PUT /api/v1/bookings/{booking_id}` - Update booking
- `POST /api/v1/bookings/{booking_id}/confirm` - Confirm & pay
- `POST /api/v1/bookings/{booking_id}/cancel` - Cancel booking
- `POST /api/v1/bookings/{booking_id}/insurance` - Add insurance

**Database Models:**
- `Booking` - Main booking record (type, status, amounts, dates, cashback earned)
- `HotelBooking` - Hotel-specific details (name, rooms, check-in/out, amenities)
- `FlightBooking` - Flight details (airlines, departure/arrival, seat class)
- `CarBooking` - Car rental details (vehicle type, pickup/return, insurance)
- `TravelInsurance` - Insurance options and coverage details

---

### 2.5 Tourism Guides

**Features:**
- Guide directory with detailed profiles and credentials
- Availability calendar management
- Multiple specialization categories (adventure, cultural, food, etc.)
- Language support tracking
- Reviews and rating system
- Hourly and daily rate pricing
- Group size capacity
- Transport provision capability
- Verification and featured status
- Guide booking integration with main booking engine

**Guide Statuses:**
- AVAILABLE - Open for bookings
- BOOKED - Has upcoming bookings
- ON_TRIP - Currently guiding
- ON_LEAVE - Temporarily unavailable
- INACTIVE - Not accepting bookings

**Key Endpoints:**
- `GET /api/v1/guides` - Search guides with filters
- `GET /api/v1/guides/{guide_id}` - Guide profile & availability
- `POST /api/v1/guides/{guide_id}/book` - Book a guide
- `GET /api/v1/guides/{guide_id}/reviews` - Guide reviews
- `POST /api/v1/guides/{guide_id}/reviews` - Leave review
- `GET /api/v1/guides/{guide_id}/availability` - Calendar
- `PUT /api/v1/guides/{guide_id}/availability` - Update availability

**Database Models:**
- `TourismGuide` - Guide profile (name, rating, specializations, rates, languages)
- `GuideBooking` - Individual guide booking records
- `GuideReview` - Rating and review from customers
- `GuideAvailability` - Calendar slots and scheduling
- `GuideSpecialization` - Guide expertise areas with proficiency levels

---

### 2.6 AI Analytics & Recommendations

**ML Models Implemented:**
1. **KMeans Clustering** - User segmentation (budget travelers, luxury seekers, adventure enthusiasts, etc.)
2. **Linear Regression** - Price trend prediction and demand forecasting
3. **Collaborative Filtering** - Personalized destination recommendations
4. **Content-Based Filtering** - Similar destination suggestions

**AI Features:**
- Personalized destination recommendations based on user history
- Budget optimization suggestions for trips
- Best time to book predictions
- Travel trend analysis (trending destinations, seasonal patterns)
- Safety advisories for destinations
- Weather forecasts and climate recommendations
- Group recommendations for group trips
- Crowd-level predictions for destinations

**Key Endpoints:**
- `GET /api/v1/ai/recommendations` - Personalized recommendations
- `GET /api/v1/ai/trip-planner` - AI trip planning assistant
- `POST /api/v1/ai/chat` - Conversational AI assistance
- `GET /api/v1/ai/trends` - Travel trend analysis
- `GET /api/v1/ai/budget-optimizer` - Budget optimization
- `GET /api/v1/analytics/insights` - AI-generated insights
- `GET /api/v1/analytics/user-segments` - User segmentation results

**Backend Implementation:**
- Scikit-learn models stored and trained periodically
- Model artifacts cached in Redis
- Async model inference to prevent blocking
- Training pipeline runs daily on historical data
- A/B testing framework for model versions

**Database Models:**
- `AIInsight` - Generated recommendations with metadata
- `UserSegment` - KMeans cluster membership
- `ModelTrainingLog` - Training history and performance metrics
- `RecommendationLog` - Tracking which recommendations are viewed/acted upon

---

### 2.7 Customer Support System

**Features:**
- Ticket management with priority and category classification
- Multi-category support (booking, payment, savings, account, technical, guide)
- Multi-priority levels (low, medium, high, urgent)
- Staff assignment and workload balancing
- Automated routing to appropriate department
- FAQ management with search and categorization
- Live chat via WebSocket with real-time messaging
- Chat transcript storage and search
- Attachment support for tickets
- Customer satisfaction ratings
- SLA tracking and breach alerts

**Ticket Statuses:**
- OPEN - New ticket
- IN_PROGRESS - Staff working on it
- WAITING_CUSTOMER - Awaiting customer response
- WAITING_INTERNAL - Internal staff coordination
- RESOLVED - Issue solved
- CLOSED - Ticket archived

**Key Endpoints:**
- `POST /api/v1/support/tickets` - Create ticket
- `GET /api/v1/support/tickets` - List user's tickets
- `GET /api/v1/support/tickets/{ticket_id}` - Ticket details
- `POST /api/v1/support/tickets/{ticket_id}/reply` - Add reply
- `PUT /api/v1/support/tickets/{ticket_id}/status` - Update status
- `GET /api/v1/support/faqs` - FAQ search
- `POST /api/v1/support/chat/start` - Initiate live chat
- `POST /api/v1/support/chat/message` - Send chat message (WebSocket)

**Database Models:**
- `Ticket` - Support ticket with priority, status, assignments
- `TicketReply` - Individual messages in ticket conversation
- `TicketAttachment` - Files attached to tickets
- `FAQ` - Frequently asked questions by category
- `ChatSession` - Live chat conversation
- `ChatMessage` - Individual chat messages
- `StaffWorkload` - Ticket load and capacity tracking

---

### 2.8 Content Management System (CMS)

**Features:**
- Page creation and management (landing pages, guides, policies)
- Media library with image/video organization
- Theme management (5 built-in themes + custom CSS)
- Hero sections and banner management
- Blog/article publishing
- SEO metadata management (meta tags, descriptions, keywords)
- Content versioning and draft/published states
- Content scheduling for future publication
- Rich text editor with formatting
- Template system for common page types

**Themes:**
1. **Light** - Clean, minimal, high contrast
2. **Dark** - Modern dark mode, easy on eyes
3. **Ocean** - Blue/teal colors, water-themed
4. **Sunset** - Warm orange/pink gradient aesthetic
5. **Forest** - Green/natural theme with earthy tones

**Key Endpoints:**
- `GET /api/v1/cms/pages` - List published pages
- `POST /api/v1/cms/pages` - Create page (staff only)
- `GET /api/v1/cms/pages/{page_id}` - Page details
- `PUT /api/v1/cms/pages/{page_id}` - Update page
- `DELETE /api/v1/cms/pages/{page_id}` - Archive page
- `POST /api/v1/cms/media/upload` - Upload image/video
- `GET /api/v1/cms/media` - List media
- `PUT /api/v1/cms/theme` - Change theme

**Database Models:**
- `CMSPage` - Page content with metadata
- `CMSSection` - Reusable content blocks
- `CMSMedia` - Media file records with URLs
- `CMSTemplate` - Pre-built page templates
- `CMSTheme` - Theme configuration and CSS variables

---

### 2.9 Community Features

**Features:**
- User travel posts and stories sharing
- Comments on posts with reply threads
- Like/reaction system
- User follower relationships
- Travel photo galleries
- Community guidelines and moderation
- Post report system for inappropriate content
- Trending posts and popular destinations
- User profiles with bio and travel stats

**Key Endpoints:**
- `POST /api/v1/community/posts` - Create post
- `GET /api/v1/community/posts` - Feed (with pagination)
- `GET /api/v1/community/posts/{post_id}` - Post details
- `POST /api/v1/community/posts/{post_id}/like` - Like post
- `POST /api/v1/community/posts/{post_id}/comment` - Add comment
- `POST /api/v1/community/posts/{post_id}/report` - Report post
- `GET /api/v1/community/trending` - Trending posts/destinations
- `POST /api/v1/community/follow/{user_id}` - Follow user

**Database Models:**
- `CommunityPost` - User post with content and metadata
- `PostComment` - Comment on posts with threading
- `PostReaction` - Likes and emoji reactions
- `UserFollow` - Follower relationships
- `PostReport` - Moderation reports
- `ContentModerationLog` - Staff moderation actions

---

### 2.10 Rewards & Loyalty System

**Features:**
- Tiered loyalty system (Bronze → Silver → Gold → Platinum)
- Point system for all transactions and interactions
- Cashback rewards on bookings
- Reward catalog with redeemable items
- Tier benefits progression
- Points expiration management
- Special promotions and bonus multipliers
- Referral bonus system
- Birthday rewards
- Tier milestone achievements

**Tier Progression:**
1. **Bronze** - Entry level (0+ savings), 1x points, 1% cashback
2. **Silver** - 5,000+ savings, 1.25x points, 2% cashback
3. **Gold** - 25,000+ savings, 1.5x points, 3% cashback
4. **Platinum** - 100,000+ savings, 2x points, 5% cashback

**Key Endpoints:**
- `GET /api/v1/rewards/tiers` - Tier information
- `GET /api/v1/rewards/balance` - Points and cashback balance
- `GET /api/v1/rewards/catalog` - Available rewards
- `POST /api/v1/rewards/redeem` - Redeem points for reward
- `GET /api/v1/rewards/history` - Transaction history
- `POST /api/v1/rewards/referral` - Get referral link
- `GET /api/v1/rewards/status` - Current tier and progress

**Database Models:**
- `Tier` - Tier definitions with thresholds and benefits
- `Reward` - Available rewards in catalog
- `UserReward` - Redeemed rewards
- `RewardTransaction` - Points earn/burn history
- `UserReferral` - Referral code and tracking
- `BirthdayReward` - Annual birthday bonus tracking

---

### 2.11 Notifications

**Features:**
- Real-time push notifications for bookings, messages, updates
- Email notifications for important events
- SMS notifications (optional)
- In-app notification feed
- Notification preferences and unsubscribe options
- Bulk notification campaigns for admin
- Notification templates with variable substitution
- WebSocket real-time delivery
- Notification history and read status

**Notification Types:**
- BOOKING_CONFIRMED - When booking is confirmed
- BOOKING_CANCELLED - When booking is cancelled
- PAYMENT_RECEIVED - Payment successful
- REMINDER - Travel reminder 24 hours before
- MESSAGE - Direct message from support
- PROMOTION - Special offers and promotions
- SYSTEM - System announcements
- ACHIEVEMENT - Milestone or tier achievements

**Key Endpoints:**
- `GET /api/v1/notifications` - List notifications
- `PUT /api/v1/notifications/{notification_id}/read` - Mark as read
- `DELETE /api/v1/notifications/{notification_id}` - Delete
- `PUT /api/v1/notifications/preferences` - Update preferences
- `POST /api/v1/notifications/bulk` - Send bulk notification (admin only)

**Database Models:**
- `Notification` - User notification record
- `NotificationTemplate` - Message templates
- `NotificationPreference` - User opt-in/out settings
- `NotificationBulkCampaign` - Mass notification tracking

---

### 2.12 Admin Dashboard

**Key Metrics & Visualizations:**
- Real-time user count and active sessions
- Revenue charts (daily, weekly, monthly)
- Booking trends and completion rates
- User acquisition and retention metrics
- Top destinations and trending bookings
- Payment success/failure rates
- Support ticket SLA metrics
- Staff performance dashboards
- Cashback and reward redemption rates
- AI insights and recommendations feed

**Key Endpoints:**
- `GET /api/v1/admin/dashboard` - Main dashboard data
- `GET /api/v1/admin/analytics/revenue` - Revenue analytics
- `GET /api/v1/admin/analytics/bookings` - Booking trends
- `GET /api/v1/admin/analytics/users` - User analytics
- `GET /api/v1/admin/staff/performance` - Staff metrics
- `GET /api/v1/admin/support/sla` - Support SLA tracking
- `GET /api/v1/admin/reports` - Generate custom reports

**Database Models:**
- `DailyMetric` - Aggregated daily metrics
- `AdminReport` - Generated reports
- `AuditLog` - All staff actions logged
- `DashboardWidget` - Custom dashboard configurations

---

## 3. Database Schema

### 30+ Core Data Models

#### User Management (4 models)
1. **User** - Core account with auth credentials, role, 2FA, login tracking
2. **UserProfile** - Extended profile with avatar, location, preferences, tier, points
3. **StaffProfile** - Staff-specific data: department, position, permissions, ticket capacity
4. **ActivityLog** - Complete audit trail of user actions

#### Bookings (5 models)
5. **Booking** - Main booking with type, status, amount, dates, reference number
6. **HotelBooking** - Hotel details (name, address, rooms, nights, amenities)
7. **FlightBooking** - Flight details (airline, routes, class, seat selections)
8. **CarBooking** - Car rental details (vehicle type, duration, insurance, mileage)
9. **TravelInsurance** - Insurance options and coverage details

#### Wallet & Payments (4 models)
10. **Wallet** - User wallet with balance, limits, frozen status
11. **WalletTransaction** - Individual wallet transactions
12. **PaymentMethod** - Stored payment instruments
13. **TransactionReceipt** - Detailed transaction records

#### Savings (4 models)
14. **SavingsGoal** - User savings goals linked to destinations
15. **SavingsTransaction** - Contributions and withdrawals
16. **SavingsMilestone** - Achievement tracking
17. **SavingsTemplate** - Pre-configured templates

#### Destinations (2 models)
18. **Destination** - Travel destination with info, ratings, pricing
19. **DestinationImage** - Gallery images for destinations

#### Tourism Guides (4 models)
20. **TourismGuide** - Guide profile with rates, ratings, specializations
21. **GuideBooking** - Individual guide bookings
22. **GuideReview** - Customer reviews and ratings
23. **GuideAvailability** - Calendar and scheduling

#### Support System (4 models)
24. **Ticket** - Support ticket with priority and status
25. **TicketReply** - Messages in ticket conversation
26. **FAQ** - Frequently asked questions
27. **ChatSession** - Live chat conversations

#### Rewards & Loyalty (4 models)
28. **Tier** - Loyalty tier definitions
29. **Reward** - Reward catalog items
30. **UserReward** - Redeemed rewards per user
31. **RewardTransaction** - Points history

#### CMS & Content (4 models)
32. **CMSPage** - Website pages and content
33. **CMSMedia** - Media files (images, videos)
34. **CMSTheme** - Theme configuration
35. **CMSTemplate** - Page templates

#### Community (3 models)
36. **CommunityPost** - User travel posts
37. **PostComment** - Comments on posts
38. **PostReaction** - Likes and reactions

#### Notifications (3 models)
39. **Notification** - User notifications
40. **NotificationTemplate** - Message templates
41. **NotificationPreference** - User preferences

#### Analytics & Admin (3 models)
42. **DailyMetric** - Aggregated metrics
43. **AdminReport** - Generated reports
44. **AuditLog** - Admin actions

---

## 4. API Endpoints Summary

### 60+ RESTful Endpoints Organized by Module

#### Authentication (7 endpoints)
```
POST   /api/v1/auth/register
POST   /api/v1/auth/login
POST   /api/v1/auth/refresh
POST   /api/v1/auth/logout
POST   /api/v1/auth/verify-email
POST   /api/v1/auth/2fa/setup
POST   /api/v1/auth/2fa/verify
```

#### Users (8 endpoints)
```
GET    /api/v1/users/me
PUT    /api/v1/users/me
GET    /api/v1/users/me/profile
PUT    /api/v1/users/me/profile
POST   /api/v1/users/me/password-change
GET    /api/v1/users/{user_id}
GET    /api/v1/users/activity-log
DELETE /api/v1/users/me
```

#### Wallet (8 endpoints)
```
GET    /api/v1/wallet
GET    /api/v1/wallet/transactions
POST   /api/v1/wallet/top-up
POST   /api/v1/wallet/transfer
POST   /api/v1/wallet/withdraw
PUT    /api/v1/wallet/freeze
PUT    /api/v1/wallet/limits
GET    /api/v1/wallet/monthly-summary
```

#### Savings (8 endpoints)
```
POST   /api/v1/savings/goals
GET    /api/v1/savings/goals
GET    /api/v1/savings/goals/{goal_id}
PUT    /api/v1/savings/goals/{goal_id}
DELETE /api/v1/savings/goals/{goal_id}
POST   /api/v1/savings/goals/{goal_id}/contribute
POST   /api/v1/savings/goals/{goal_id}/withdraw
GET    /api/v1/savings/templates
```

#### Bookings (10 endpoints)
```
GET    /api/v1/bookings/search
POST   /api/v1/bookings
GET    /api/v1/bookings
GET    /api/v1/bookings/{booking_id}
PUT    /api/v1/bookings/{booking_id}
DELETE /api/v1/bookings/{booking_id}
POST   /api/v1/bookings/{booking_id}/confirm
POST   /api/v1/bookings/{booking_id}/cancel
POST   /api/v1/bookings/{booking_id}/insurance
GET    /api/v1/bookings/{booking_id}/receipt
```

#### Destinations (6 endpoints)
```
GET    /api/v1/destinations
GET    /api/v1/destinations/{destination_id}
GET    /api/v1/destinations/search
GET    /api/v1/destinations/{destination_id}/weather
GET    /api/v1/destinations/{destination_id}/safety
GET    /api/v1/destinations/{destination_id}/images
```

#### Guides (8 endpoints)
```
GET    /api/v1/guides
GET    /api/v1/guides/{guide_id}
POST   /api/v1/guides/{guide_id}/book
GET    /api/v1/guides/{guide_id}/reviews
POST   /api/v1/guides/{guide_id}/reviews
GET    /api/v1/guides/{guide_id}/availability
PUT    /api/v1/guides/{guide_id}/availability
GET    /api/v1/guides/search
```

#### AI & Analytics (7 endpoints)
```
GET    /api/v1/ai/recommendations
GET    /api/v1/ai/trip-planner
POST   /api/v1/ai/chat
GET    /api/v1/ai/trends
GET    /api/v1/ai/budget-optimizer
GET    /api/v1/analytics/insights
GET    /api/v1/analytics/user-segments
```

#### Support (9 endpoints)
```
POST   /api/v1/support/tickets
GET    /api/v1/support/tickets
GET    /api/v1/support/tickets/{ticket_id}
POST   /api/v1/support/tickets/{ticket_id}/reply
PUT    /api/v1/support/tickets/{ticket_id}/status
GET    /api/v1/support/faqs
POST   /api/v1/support/chat/start
WS     /api/v1/support/chat/{session_id}
GET    /api/v1/support/chat/history
```

#### Rewards (6 endpoints)
```
GET    /api/v1/rewards/tiers
GET    /api/v1/rewards/balance
GET    /api/v1/rewards/catalog
POST   /api/v1/rewards/redeem
GET    /api/v1/rewards/history
POST   /api/v1/rewards/referral
```

#### CMS (9 endpoints)
```
GET    /api/v1/cms/pages
POST   /api/v1/cms/pages
GET    /api/v1/cms/pages/{page_id}
PUT    /api/v1/cms/pages/{page_id}
DELETE /api/v1/cms/pages/{page_id}
POST   /api/v1/cms/media/upload
GET    /api/v1/cms/media
PUT    /api/v1/cms/theme
GET    /api/v1/cms/theme
```

#### Community (8 endpoints)
```
POST   /api/v1/community/posts
GET    /api/v1/community/posts
GET    /api/v1/community/posts/{post_id}
PUT    /api/v1/community/posts/{post_id}
DELETE /api/v1/community/posts/{post_id}
POST   /api/v1/community/posts/{post_id}/like
POST   /api/v1/community/posts/{post_id}/comment
POST   /api/v1/community/posts/{post_id}/report
```

#### Notifications (5 endpoints)
```
GET    /api/v1/notifications
PUT    /api/v1/notifications/{notification_id}/read
DELETE /api/v1/notifications/{notification_id}
PUT    /api/v1/notifications/preferences
POST   /api/v1/notifications/bulk
```

#### Admin (12+ endpoints)
```
GET    /api/v1/admin/dashboard
GET    /api/v1/admin/analytics/revenue
GET    /api/v1/admin/analytics/bookings
GET    /api/v1/admin/analytics/users
GET    /api/v1/admin/staff/manage
POST   /api/v1/admin/staff
PUT    /api/v1/admin/staff/{staff_id}
GET    /api/v1/admin/support/sla
GET    /api/v1/admin/reports
POST   /api/v1/admin/reports
GET    /api/v1/admin/audit-log
POST   /api/v1/admin/destinations
```

---

## 5. Demo Credentials

All demo accounts are available immediately after seeding.

### Admin Accounts
```
Email: admin@travelsaver.com
Password: Admin@123456
Role: super_admin
Access: Complete system access
```

### Staff Accounts
```
Email: sarah.support@travelsaver.com
Password: Support@123
Role: support_agent
Department: Customer Support
```

```
Email: james.analytics@travelsaver.com
Password: Analytics@123
Role: data_analyst
Department: Analytics
```

```
Email: emma.cms@travelsaver.com
Password: CMS@123
Role: content_manager
Department: Content Management
```

### Customer Accounts
```
Email: customer1@demo.com
Password: Customer@123
Wallet Balance: $1,000
Tier: Silver
```

```
Email: customer2@demo.com
Password: Customer@123
Wallet Balance: $500
Tier: Bronze
```

```
Email: john.traveler@demo.com
Password: Customer@123
Wallet Balance: $2,500
Tier: Gold
Savings Goals: 3 active goals
```

---

## 6. Development Setup & Deployment

### Local Development Environment

#### Prerequisites
- Docker & Docker Compose (recommended)
- Python 3.12+ (if running without Docker)
- Node.js 18+ (for frontend)
- PostgreSQL client tools (psql)
- Redis CLI tools (redis-cli)

#### Option A: Docker Compose (Recommended)

```bash
# Clone repository
cd /sessions/eager-jolly-allen/mnt/DomVentures/travelsaver-v2

# Start all services
docker-compose up -d

# Check service status
docker-compose ps

# View logs
docker-compose logs -f backend
docker-compose logs -f admin-portal
docker-compose logs -f website

# Access services
Backend API: http://localhost:8000
API Docs:    http://localhost:8000/docs
Admin:       http://localhost:3000
Website:     http://localhost:3001
```

#### Option B: Manual Setup

**Backend Setup:**
```bash
cd backend
python -m venv venv
source venv/bin/activate  # Linux/Mac
# venv\Scripts\activate   # Windows

pip install -r requirements.txt

# Create .env file
cp .env.example .env
# Edit .env with database and Redis URLs

# Initialize database
alembic upgrade head

# Seed demo data
python -m app.utils.seed_data

# Run backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

**Admin Portal Setup:**
```bash
cd admin-portal
npm install
npm run dev
# Accessible at http://localhost:5173
```

**Website Setup:**
```bash
cd website
npm install
npm run dev
# Accessible at http://localhost:5174
```

**Mobile Setup:**
```bash
cd mobile
npm install
npx expo start
# Use Expo Go app on iOS/Android to scan QR code
```

### Environment Configuration

Create `.env` file in backend directory:
```env
# Database
DATABASE_URL=postgresql://travelsaver:travelsaver@localhost:5434/travelsaver_v2

# Redis
REDIS_URL=redis://localhost:6380/0

# JWT & Security
SECRET_KEY=your-secret-key-change-in-production
JWT_SECRET_KEY=your-jwt-secret-change-in-production
JWT_ALGORITHM=HS256
JWT_EXPIRATION_HOURS=1
JWT_REFRESH_EXPIRATION_DAYS=30

# CORS
CORS_ORIGINS=http://localhost:3000,http://localhost:3001,http://localhost

# Environment
ENVIRONMENT=development
DEBUG=true

# Email (SMTP)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-app-password

# External APIs (optional)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
PAYPAL_CLIENT_ID=...
PAYPAL_SECRET=...

# AWS (optional)
AWS_ACCESS_KEY_ID=...
AWS_SECRET_ACCESS_KEY=...
AWS_S3_BUCKET=travelsaver-uploads
AWS_REGION=us-east-1

# Monitoring
SENTRY_DSN=...
```

### Database Migrations

```bash
# Create new migration
alembic revision --autogenerate -m "Add new column"

# Apply migrations
alembic upgrade head

# Rollback
alembic downgrade -1

# View migration status
alembic current
```

### Running Tests

```bash
# Backend tests
cd backend
pytest -v

# With coverage
pytest --cov=app --cov-report=html

# Specific test file
pytest tests/test_auth.py -v
```

### Production Deployment

#### Docker Image Build
```bash
# Build backend image
docker build -t travelsaver-backend:2.0.0 ./backend

# Build admin portal image
docker build -t travelsaver-admin:2.0.0 ./admin-portal

# Build website image
docker build -t travelsaver-website:2.0.0 ./website

# Push to registry
docker tag travelsaver-backend:2.0.0 your-registry/travelsaver-backend:2.0.0
docker push your-registry/travelsaver-backend:2.0.0
```

#### Kubernetes Deployment
```bash
# Apply manifests
kubectl apply -f k8s/

# Check deployment status
kubectl get deployments
kubectl get pods
kubectl get services

# View logs
kubectl logs -f deployment/travelsaver-backend

# Scaling
kubectl scale deployment travelsaver-backend --replicas=3
```

#### Environment Variables for Production
```env
ENVIRONMENT=production
DEBUG=false
DATABASE_URL=postgresql://user:pass@prod-db-host:5432/travelsaver_v2
REDIS_URL=redis://prod-redis-host:6379/0
SECRET_KEY=<generate-strong-random-key>
JWT_SECRET_KEY=<generate-strong-random-key>
CORS_ORIGINS=https://travelsaver.com,https://admin.travelsaver.com
```

---

## 7. Key Technical Decisions & Rationale

### Backend Architecture

**Async-First Design:**
- All database operations use SQLAlchemy async with asyncpg
- FastAPI handles thousands of concurrent connections efficiently
- Non-blocking I/O for better resource utilization
- WebSocket support for real-time chat and notifications

**UUID Primary Keys:**
- Improved security (sequential IDs expose data patterns)
- Better for distributed systems and migrations
- Universally unique across different systems
- Partition-friendly for large tables

**Role-Based Access Control (RBAC):**
- Fine-grained permission system via middleware
- Per-endpoint permission checking
- Hierarchical role structure (user < support_agent < admin < super_admin)
- Audit logging of all staff actions

**Redis Integration:**
- Caching for frequently accessed data (destinations, guides, FAQs)
- Rate limiting enforcement
- WebSocket pub/sub for real-time features
- Session storage for chat and notifications
- Distributed task queue ready for background jobs

**Pydantic V2:**
- Strict validation of all inputs
- Type safety and runtime validation
- Automatic OpenAPI schema generation
- Performance improvements in v2

### Frontend Architecture

**React 18 + TypeScript:**
- Strict mode for catching potential issues
- Functional components with hooks exclusively
- Context API for auth state management
- Proper prop typing and optional chaining

**Vite for Build:**
- Lightning-fast HMR in development
- Tree-shaking optimization
- Small production bundles
- Native ES module support

**Tailwind CSS:**
- Utility-first approach prevents CSS bloat
- Custom properties for theme switching
- Mobile-first responsive design
- Built-in dark mode support

**React Query for Server State:**
- Automatic caching and synchronization
- Optimistic updates for UX
- Pagination and infinite scrolling support
- Request deduplication

**Component Architecture:**
- Atomic design pattern (atoms → molecules → organisms)
- Reusable component library
- Consistent styling via Tailwind
- Prop drilling minimized with context

### Data Model Design

**Normalization:**
- Third normal form (3NF) for relational integrity
- Denormalized metrics for performance (daily aggregates)
- Foreign keys with cascade delete for data consistency

**Soft Deletes:**
- Important records archived rather than deleted
- Compliance with data retention requirements
- Audit trail preservation
- Recovery capability for accidental deletions

**Temporal Data:**
- All records have created_at and updated_at timestamps
- Audit logs for tracking changes
- Scheduled publication for CMS content
- Booking date ranges for availability

### Security

**Password Security:**
- Bcrypt hashing with salt (passlib library)
- Minimum 8-character requirement
- Complexity validation
- Password history to prevent reuse

**JWT Authentication:**
- Stateless tokens for scalability
- Short-lived access tokens (1 hour)
- Long-lived refresh tokens (30 days)
- Token revocation via Redis blacklist

**CORS:**
- Whitelist specific origins in development
- Production restricted to travelsaver.com domains
- Credentials support for cross-origin requests

**Rate Limiting:**
- slowapi library prevents brute force attacks
- Per-user rate limits on sensitive endpoints
- IP-based fallback limits
- Graduated response for limit exceedance

---

## 8. Project Directory Structure

```
travelsaver-v2/
├── backend/                          # FastAPI Backend
│   ├── app/
│   │   ├── main.py                  # FastAPI app initialization
│   │   ├── core/
│   │   │   ├── config.py            # Configuration settings
│   │   │   ├── database.py          # Database setup & session
│   │   │   └── security.py          # JWT and auth utilities
│   │   ├── models/                  # SQLAlchemy ORM models
│   │   │   ├── user.py              # User, UserProfile, StaffProfile, ActivityLog
│   │   │   ├── booking.py           # Booking, HotelBooking, FlightBooking, CarBooking
│   │   │   ├── savings.py           # Wallet, WalletTransaction, SavingsGoal, Transaction
│   │   │   ├── destination.py       # Destination, DestinationImage
│   │   │   ├── guide.py             # TourismGuide, GuideBooking, GuideReview
│   │   │   ├── support.py           # Ticket, TicketReply, FAQ, ChatSession
│   │   │   ├── reward.py            # Tier, Reward, UserReward, RewardTransaction
│   │   │   ├── notification.py      # Notification, NotificationTemplate
│   │   │   ├── content.py           # CMSPage, CMSMedia, CMSTheme
│   │   │   ├── community.py         # CommunityPost, PostComment, PostReaction
│   │   │   └── analytics.py         # DailyMetric, AdminReport, AuditLog
│   │   ├── schemas/                 # Pydantic request/response models
│   │   │   ├── auth.py
│   │   │   ├── user.py
│   │   │   ├── booking.py
│   │   │   ├── wallet.py
│   │   │   └── ... (one per domain)
│   │   ├── routers/v1/              # API route handlers
│   │   │   ├── auth.py              # Authentication endpoints
│   │   │   ├── users.py             # User management
│   │   │   ├── wallet.py            # Wallet operations
│   │   │   ├── savings.py           # Savings goals
│   │   │   ├── bookings.py          # Booking management
│   │   │   ├── destinations.py      # Destination catalog
│   │   │   ├── guides.py            # Guide directory
│   │   │   ├── support.py           # Support tickets & chat
│   │   │   ├── rewards.py           # Rewards & points
│   │   │   ├── cms.py               # CMS operations
│   │   │   ├── community.py         # Community posts
│   │   │   ├── notifications.py     # Notifications
│   │   │   ├── ai.py                # AI recommendations
│   │   │   ├── analytics.py         # Admin analytics
│   │   │   └── admin.py             # Admin operations
│   │   ├── middleware/              # Custom middleware
│   │   │   ├── auth_middleware.py   # JWT validation
│   │   │   ├── rbac_middleware.py   # Role-based access control
│   │   │   └── error_handler.py     # Global error handling
│   │   ├── services/                # Business logic layer
│   │   │   ├── auth_service.py
│   │   │   ├── booking_service.py
│   │   │   ├── wallet_service.py
│   │   │   ├── notification_service.py
│   │   │   └── ... (one per domain)
│   │   ├── ai/                      # Machine learning models
│   │   │   ├── recommender.py       # Collaborative filtering
│   │   │   ├── clustering.py        # KMeans user segmentation
│   │   │   ├── predictor.py         # Linear regression forecasts
│   │   │   └── models/              # Trained model artifacts
│   │   ├── utils/                   # Utility functions
│   │   │   ├── email.py             # Email service
│   │   │   ├── pagination.py        # Pagination helpers
│   │   │   ├── validators.py        # Custom validators
│   │   │   ├── seed_data.py         # Database seeding
│   │   │   └── constants.py         # App constants
│   │   └── api/                     # API versioning
│   │       └── v1/                  # v1 routers aggregation
│   ├── tests/                       # Test suite
│   │   ├── test_auth.py
│   │   ├── test_booking.py
│   │   ├── test_wallet.py
│   │   └── ...
│   ├── alembic/                     # Database migrations
│   │   ├── versions/                # Migration files
│   │   └── env.py                   # Alembic configuration
│   ├── requirements.txt             # Python dependencies
│   ├── Dockerfile                   # Backend container image
│   ├── .env.example                 # Environment template
│   └── README.md                    # Backend documentation
│
├── admin-portal/                    # React Admin Panel
│   ├── src/
│   │   ├── main.tsx                # Entry point
│   │   ├── App.tsx                 # Root component
│   │   ├── components/              # Reusable components
│   │   │   ├── layout/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── Header.tsx
│   │   │   │   └── Footer.tsx
│   │   │   ├── common/              # Buttons, modals, inputs
│   │   │   ├── dashboard/           # Dashboard widgets
│   │   │   ├── analytics/           # Analytics charts
│   │   │   └── forms/               # Form components
│   │   ├── pages/                   # Page components
│   │   │   ├── LoginPage.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── AnalyticsPage.tsx
│   │   │   ├── StaffManagement.tsx
│   │   │   ├── TicketsPage.tsx
│   │   │   ├── ReportsPage.tsx
│   │   │   └── ...
│   │   ├── hooks/                   # Custom React hooks
│   │   │   ├── useAuth.ts
│   │   │   ├── useApi.ts
│   │   │   └── ...
│   │   ├── services/                # API client functions
│   │   │   ├── api.ts               # Axios instance
│   │   │   ├── authService.ts
│   │   │   ├── bookingService.ts
│   │   │   └── ...
│   │   ├── contexts/                # React Context
│   │   │   ├── AuthContext.tsx
│   │   │   └── ThemeContext.tsx
│   │   ├── styles/                  # Global styles
│   │   │   └── globals.css
│   │   └── types/                   # TypeScript types
│   │       └── index.ts
│   ├── public/                      # Static assets
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   ├── Dockerfile
│   └── README.md
│
├── website/                         # React Customer Website
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── components/              # Reusable components
│   │   │   ├── layout/
│   │   │   │   ├── Header.tsx
│   │   │   │   ├── Footer.tsx
│   │   │   │   └── Navbar.tsx
│   │   │   ├── common/
│   │   │   └── features/
│   │   │       ├── booking/
│   │   │       ├── savings/
│   │   │       ├── wallet/
│   │   │       └── ...
│   │   ├── pages/                   # Page components
│   │   │   ├── HomePage.tsx
│   │   │   ├── LoginPage.tsx
│   │   │   ├── SignUpPage.tsx
│   │   │   ├── DestinationPage.tsx
│   │   │   ├── BookingPage.tsx
│   │   │   ├── WalletPage.tsx
│   │   │   ├── SavingsPage.tsx
│   │   │   ├── GuidesPage.tsx
│   │   │   ├── AIPlannerPage.tsx
│   │   │   ├── CommunityPage.tsx
│   │   │   ├── ProfilePage.tsx
│   │   │   └── ...
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── contexts/
│   │   ├── types/
│   │   └── styles/
│   ├── public/
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts
│   ├── Dockerfile
│   └── README.md
│
├── mobile/                          # React Native Mobile App
│   ├── app/                         # Expo Router structure
│   │   ├── (auth)/                  # Auth stack
│   │   │   ├── login.tsx
│   │   │   └── signup.tsx
│   │   ├── (tabs)/                  # Tab navigation
│   │   │   ├── home.tsx
│   │   │   ├── bookings.tsx
│   │   │   ├── wallet.tsx
│   │   │   ├── profile.tsx
│   │   │   └── _layout.tsx
│   │   ├── _layout.tsx              # Root layout
│   │   └── +not-found.tsx
│   ├── components/
│   ├── hooks/
│   ├── services/
│   ├── context/
│   ├── package.json
│   ├── app.json                     # Expo config
│   └── eas.json                     # EAS build config
│
├── nginx/                           # Nginx Configuration
│   ├── default.conf                 # Reverse proxy config
│   └── ssl/                         # SSL certificates
│       ├── cert.pem
│       └── key.pem
│
├── docker-compose.yml               # Local development orchestration
├── .dockerignore
├── .gitignore
├── README.md                        # Main documentation
└── docs/                            # Additional documentation
    ├── API.md                       # API documentation
    ├── SETUP.md                     # Setup instructions
    ├── ARCHITECTURE.md              # Architecture details
    └── DEPLOYMENT.md                # Deployment guide
```

---

## 9. Coding Standards & Best Practices

### Python (Backend)

**PEP 8 Compliance:**
- 4-space indentation (no tabs)
- Max line length 100 characters (120 for URLs)
- One import per line (exceptions for from X import Y, Z)

**Type Hints:**
```python
# Always use type hints
async def create_booking(
    user_id: UUID,
    booking_data: BookingCreate,
    db: AsyncSession,
) -> BookingResponse:
    """Create a new booking with proper type hints."""
    pass

# Use Optional for nullable values
from typing import Optional
user_email: Optional[str] = None
```

**Async/Await:**
```python
# Always use async functions for I/O operations
@router.post("/bookings")
async def create_booking(
    booking: BookingCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BookingResponse:
    """All database operations must be awaited."""
    async with db.begin():
        booking_obj = Booking(**booking.dict())
        db.add(booking_obj)
        await db.flush()
    return BookingResponse.from_orm(booking_obj)
```

**Error Handling:**
```python
# Use custom exception classes
from fastapi import HTTPException

if not booking:
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Booking not found",
    )
```

### TypeScript/React (Frontend)

**Strict Mode:**
```json
{
  "compilerOptions": {
    "strict": true,
    "noImplicitAny": true,
    "strictNullChecks": true,
    "strictFunctionTypes": true
  }
}
```

**Functional Components with Hooks:**
```typescript
// Good: Functional component with hooks
interface UserProps {
  userId: string;
  onUpdate: (user: User) => void;
}

export const UserProfile: React.FC<UserProps> = ({ userId, onUpdate }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchUser(userId)
      .then(setUser)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [userId]);

  if (loading) return <Spinner />;
  if (error) return <ErrorMessage message={error} />;
  if (!user) return <NotFound />;

  return (
    <div className="space-y-4">
      <h1>{user.name}</h1>
      {/* component JSX */}
    </div>
  );
};
```

**Component Organization:**
```typescript
// File: components/booking/BookingForm.tsx
// Start with imports, then types, then component

import { useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookingService } from '@/services/booking';

interface BookingFormProps {
  destinationId: string;
  onSuccess: () => void;
}

interface FormData {
  startDate: string;
  endDate: string;
  travelers: number;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  destinationId,
  onSuccess,
}) => {
  const [formData, setFormData] = useState<FormData>({
    startDate: '',
    endDate: '',
    travelers: 1,
  });

  const { mutate: submitBooking, isLoading } = useMutation(
    (data: FormData) => BookingService.createBooking(destinationId, data),
    { onSuccess }
  );

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();
    submitBooking(formData);
  }, [formData, submitBooking]);

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Form fields */}
    </form>
  );
};
```

**CSS Organization:**
```typescript
// Tailwind utility-first approach
<div className={clsx(
  'rounded-lg border shadow-md',
  'px-4 py-6',
  'hover:shadow-lg transition-shadow',
  'dark:bg-slate-800 dark:border-slate-700',
  isActive && 'ring-2 ring-blue-500',
)}>
  Content
</div>
```

### Git & Version Control

**Conventional Commits:**
```bash
git commit -m "feat: add KMeans user segmentation to AI module"
git commit -m "fix: resolve race condition in wallet transaction"
git commit -m "refactor: extract booking logic into service layer"
git commit -m "docs: update API documentation for v2 endpoints"
git commit -m "test: add comprehensive tests for auth module"
```

**Branch Naming:**
```bash
feature/add-guide-booking
fix/wallet-transaction-race-condition
refactor/extract-business-logic
docs/update-readme
test/increase-coverage
```

---

## 10. Future Enhancement Ideas

### Phase 3 Features

**Payment Gateway Integration:**
- Stripe integration for credit/debit cards
- PayStack integration for African markets
- PayPal for global transactions
- Cryptocurrency payment option (Bitcoin, Ethereum)
- Multi-currency conversions with live rates

**Real-Time Price APIs:**
- Amadeus Flight API integration
- Booking.com hotel availability API
- OpenWeather API for destination weather
- Google Maps API for routing and directions
- Currency exchange rate APIs

**Push Notifications:**
- Firebase Cloud Messaging (FCM) integration
- iOS APNs for Apple devices
- Android FCM for Google devices
- Web push notifications
- Email digest options

**Advanced AI:**
- LLM chatbot integration (OpenAI/Claude API)
- Natural language trip planning
- Sentiment analysis on reviews
- Demand forecasting with ARIMA
- Budget outlier detection

**Social Features:**
- Social login (Google, Apple, Facebook)
- Trip sharing with real-time collaboration
- Social media integration (Instagram, TikTok)
- Influencer partnerships and campaigns
- Group trip coordination

**Multi-Language Support:**
- i18n implementation for 15+ languages
- Right-to-left language support (Arabic, Hebrew)
- Localized content management
- Currency and timezone per language

**Mobile Enhancement:**
- Offline mode with data sync
- Native camera integration for photo uploads
- Location services for nearby guides/hotels
- NFC payment integration
- Biometric authentication

**Advanced Analytics:**
- ML-powered churn prediction
- Customer lifetime value (CLV) modeling
- Anomaly detection for fraud
- Cohort analysis and retention tracking
- Marketing attribution modeling

**Infrastructure:**
- Kubernetes auto-scaling configuration
- Service mesh with Istio
- Distributed tracing (Jaeger)
- Log aggregation (ELK stack)
- Database replication and failover

---

## 11. Testing Strategy

### Unit Tests (Backend)

```python
# tests/test_auth.py
import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

@pytest.mark.asyncio
async def test_user_registration_success():
    response = client.post("/api/v1/auth/register", json={
        "email": "newuser@test.com",
        "password": "SecurePass123!",
        "first_name": "John",
        "last_name": "Doe",
    })
    assert response.status_code == 201
    data = response.json()
    assert data["email"] == "newuser@test.com"
    assert "password" not in data

@pytest.mark.asyncio
async def test_duplicate_email_registration():
    response = client.post("/api/v1/auth/register", json={
        "email": "existing@test.com",
        "password": "SecurePass123!",
        "first_name": "Jane",
        "last_name": "Doe",
    })
    assert response.status_code == 409
    assert "already registered" in response.json()["detail"]
```

### Integration Tests

```python
# tests/test_booking_integration.py
@pytest.mark.asyncio
async def test_complete_booking_flow():
    # 1. Register user
    register_resp = client.post("/api/v1/auth/register", json={...})
    user = register_resp.json()
    token = user["access_token"]

    # 2. Top up wallet
    wallet_resp = client.post(
        "/api/v1/wallet/top-up",
        json={"amount": 5000},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert wallet_resp.status_code == 200

    # 3. Create booking
    booking_resp = client.post(
        "/api/v1/bookings",
        json={...},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert booking_resp.status_code == 201

    # 4. Confirm booking
    booking_id = booking_resp.json()["id"]
    confirm_resp = client.post(
        f"/api/v1/bookings/{booking_id}/confirm",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert confirm_resp.status_code == 200
```

### Frontend Tests

```typescript
// tests/components/BookingForm.test.tsx
import { render, screen, userEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BookingForm } from '@/components/booking/BookingForm';

describe('BookingForm', () => {
  const queryClient = new QueryClient();
  const onSuccess = vi.fn();

  it('submits form with valid data', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <BookingForm destinationId="dest-123" onSuccess={onSuccess} />
      </QueryClientProvider>
    );

    await userEvent.type(screen.getByLabelText('Start Date'), '2024-06-01');
    await userEvent.type(screen.getByLabelText('End Date'), '2024-06-15');
    await userEvent.click(screen.getByRole('button', { name: 'Book Now' }));

    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalled();
    });
  });

  it('displays validation errors', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <BookingForm destinationId="dest-123" onSuccess={onSuccess} />
      </QueryClientProvider>
    );

    await userEvent.click(screen.getByRole('button', { name: 'Book Now' }));

    expect(screen.getByText('Start date is required')).toBeInTheDocument();
  });
});
```

---

## 12. Monitoring & Observability

### Prometheus Metrics
- Request count by endpoint and status code
- Request latency (p50, p95, p99)
- Database connection pool status
- Redis cache hit/miss rates
- Active WebSocket connections
- Custom business metrics (bookings/hour, revenue/day)

### Logging
- Structured logging with JSON format
- Log levels: DEBUG, INFO, WARNING, ERROR, CRITICAL
- Request ID tracing across distributed calls
- Loki integration for log aggregation
- Sentry for exception tracking

### Health Checks
```bash
# Database health
GET /health/db

# Redis health
GET /health/redis

# Overall service
GET /health
```

---

## 13. Troubleshooting Guide

### Common Issues

**Database Connection Errors:**
```bash
# Check PostgreSQL is running
docker-compose logs db

# Reset database
docker-compose exec db psql -U travelsaver -d travelsaver_v2 -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
alembic upgrade head

# Seed demo data
python -m app.utils.seed_data
```

**Redis Connection Issues:**
```bash
# Check Redis
redis-cli -p 6380 ping

# Flush cache
redis-cli -p 6380 FLUSHALL

# Monitor connections
redis-cli -p 6380 monitor
```

**Frontend Build Issues:**
```bash
# Clear node modules
rm -rf node_modules package-lock.json
npm install

# Clear Vite cache
rm -rf .vite
npm run build
```

**JWT Token Errors:**
```python
# Reset tokens by clearing Redis
redis-cli -p 6380 FLUSHALL

# Generate new token for testing
from app.core.security import create_access_token
token = create_access_token(data={"sub": "user@example.com"})
```

---

## 14. Support & Resources

### Documentation Files
- `/backend/README.md` - Backend setup and API details
- `/admin-portal/README.md` - Admin portal guide
- `/website/README.md` - Website guide
- `/docs/API.md` - Complete API documentation
- `/docs/ARCHITECTURE.md` - System architecture
- `/docs/DEPLOYMENT.md` - Deployment guide

### External APIs Documented
- FastAPI: https://fastapi.tiangolo.com/
- SQLAlchemy: https://docs.sqlalchemy.org/
- Pydantic: https://docs.pydantic.dev/
- React: https://react.dev/
- Tailwind CSS: https://tailwindcss.com/

### Community & Support
- GitHub Issues: Report bugs and request features
- Discussions: Ask questions and share ideas
- Security: Report vulnerabilities to security@travelsaver.com

---

## Final Notes

This prompt contains everything needed to understand, work with, and extend the TravelSaver V2 system. When starting work:

1. **Clone and setup** the project using Docker Compose (fastest path)
2. **Login with demo credentials** to explore the system
3. **Review the relevant domain** documentation for your feature
4. **Follow the coding standards** in section 9
5. **Write tests** as you develop
6. **Reference the database models** (section 3) for relationships
7. **Check the API endpoints** (section 4) for existing functionality

The architecture supports 10,000+ concurrent users with proper scaling. The codebase is production-ready and follows enterprise best practices. Good luck building amazing travel experiences!
