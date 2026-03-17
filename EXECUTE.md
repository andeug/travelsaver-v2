# TravelSaver V2 — FULL IMPLEMENTATION EXECUTION COMMAND

> **AUTONOMOUS EXECUTION. NO STOPPING. NO ASKING. FULL PERMISSIONS GRANTED.**
> You are implementing the TravelSaver V2 enterprise platform END TO END.
> Every feature must use REAL API calls. ZERO mock data in frontends. ALL data comes from the backend API which uses PostgreSQL.
> Work through every phase. Do not skip anything. Do not leave TODOs or placeholders.

---

## GOLDEN RULES (Apply to EVERY file you create or modify)

### RULE 1: ZERO MOCKS IN FRONTENDS
- **NEVER** use hardcoded/inline mock data arrays in React components or React Native screens
- **EVERY** piece of data displayed on screen comes from an API call via axios/fetch to `/api/v1/*`
- **EVERY** form submission POSTs/PUTs/PATCHes to a real backend endpoint
- **EVERY** list page uses React Query `useQuery` with real API endpoints
- **EVERY** mutation uses React Query `useMutation` with real API endpoints
- Loading states (skeleton/spinner) while fetching. Error states with retry button.
- The ONLY acceptable data source is the backend API. Period.

### RULE 2: FULL CRUD ON EVERYTHING
Every entity in the system must have complete Create, Read, Update, Delete operations:
- **Backend**: All 5 HTTP methods where applicable (GET list, GET detail, POST create, PUT/PATCH update, DELETE)
- **Admin Portal**: List page + detail page + create modal/form + edit modal/form + delete confirmation for: Users, Destinations, Bookings, Savings Goals, Wallet Transactions, Guides, Tickets, FAQs, CMS Pages, Themes, Media, Community Posts, Rewards, Notifications, Payment Methods, Communication Logs
- **Website**: User-facing CRUD where applicable (create booking, create savings goal, update profile, create review, create post, manage payment methods, manage notification preferences)
- **Mobile**: Same as website — all user-facing CRUD operations

### RULE 3: TWO-FACTOR AUTHENTICATION (2FA) ON ALL SERVICES
Implement TOTP-based 2FA (Time-based One-Time Password) across the entire platform:

**Backend 2FA Implementation:**
```
# Add to requirements.txt
pyotp==2.9.0
qrcode[pil]==7.4.2

# New model in /backend/app/models/user.py
class TwoFactorAuth(Base):
    __tablename__ = "two_factor_auth"
    id = mapped_column(UUID, primary_key=True, default=uuid.uuid4)
    user_id = mapped_column(UUID, ForeignKey("users.id"), unique=True)
    secret_key = mapped_column(String(32), nullable=False)  # TOTP secret
    is_enabled = mapped_column(Boolean, default=False)
    backup_codes = mapped_column(Text)  # JSON list of hashed backup codes
    verified_at = mapped_column(DateTime(timezone=True), nullable=True)
    created_at = mapped_column(DateTime(timezone=True), default=now)

# New endpoints in /backend/app/api/v1/auth.py
POST /api/v1/auth/2fa/setup        — Generate TOTP secret + QR code URI (returns secret + qr_uri)
POST /api/v1/auth/2fa/verify       — Verify TOTP code to enable 2FA (takes code, enables 2FA)
POST /api/v1/auth/2fa/validate     — Validate TOTP during login (takes code + temp_token, returns full tokens)
POST /api/v1/auth/2fa/disable      — Disable 2FA (requires current TOTP code)
POST /api/v1/auth/2fa/backup-codes — Generate new backup codes (returns 10 codes, each usable once)
POST /api/v1/auth/2fa/recover      — Use backup code to login when TOTP unavailable
```

**2FA Login Flow (ALL platforms — admin, website, mobile):**
1. User submits email + password → `POST /auth/login`
2. If 2FA NOT enabled → return access_token + refresh_token (normal flow)
3. If 2FA IS enabled → return `{ requires_2fa: true, temp_token: "...", method: "totp" }` (NO access token yet)
4. Frontend shows 2FA input screen (6-digit code OR backup code)
5. User enters code → `POST /auth/2fa/validate` with temp_token + code
6. If valid → return access_token + refresh_token
7. If invalid → error "Invalid 2FA code" with retry
8. Backup code option: "Use backup code instead" link → different input, calls `/auth/2fa/recover`

**2FA Setup Flow (profile/settings on ALL platforms):**
1. User clicks "Enable 2FA" → `POST /auth/2fa/setup`
2. Backend generates TOTP secret with pyotp, returns `{ secret, qr_uri, provisioning_url }`
3. Frontend shows QR code (render qr_uri as image) + manual key entry option
4. User scans QR with Google Authenticator / Authy / any TOTP app
5. User enters 6-digit code from app → `POST /auth/2fa/verify`
6. If valid → 2FA enabled, show 10 backup codes (user must save these)
7. Show warning: "Save these backup codes. You cannot see them again."

**2FA on Admin Portal:**
- MANDATORY for all staff roles (super_admin, admin, finance_manager, etc.)
- Staff cannot access admin portal until 2FA is set up
- If staff account has 2FA disabled, redirect to 2FA setup on login
- Enforce in `/backend/app/api/deps.py`: `get_current_staff()` checks 2fa.is_enabled

**2FA on Website & Mobile:**
- OPTIONAL but recommended for customers
- Prompt to enable after first booking or when wallet balance > 10,000 KES
- Settings page has 2FA toggle with setup flow

**2FA on Payment Operations:**
- Re-verify 2FA code for sensitive operations (if 2FA enabled):
  - Wallet transfers > 50,000 KES
  - Payment method changes (add/remove card)
  - Password changes
  - Profile email changes
- Add `x-2fa-code` header for these endpoints, backend validates

**Seed Data:**
- admin@travelsaver.com: 2FA enabled, secret seeded so demo TOTP code works (use a fixed secret "JBSWY3DPEHPK3PXP" — known test secret, generates predictable codes with pyotp)
- support@travelsaver.com: 2FA enabled (same approach)
- All other staff: 2FA enabled
- demo@travelsaver.com (customer): 2FA disabled (for easy demo login)
- Other customers: 2FA disabled

### RULE 4: ALL PAYMENTS WORK END-TO-END WITH SIMULATED GATEWAY RESPONSES
- **M-Pesa**: STK push endpoint returns pending → auto-completes in 3 seconds via background task. Callback endpoint receives simulated Safaricom response. Wallet credited. Notification sent.
- **Card (Visa/MC)**: Charge endpoint validates test card numbers (4242... = success, 4000...0002 = decline). Returns success/failure. Fee calculated. Wallet credited on success. 3D Secure simulation for > 50K KES.
- **PayPal**: Create order returns approval_url. Capture endpoint completes payment. KES↔USD conversion applied. Fee calculated. Wallet credited.
- **Bank Transfer**: Initiate returns bank details. Auto-confirm in 5 seconds (demo mode). Staff can also manually confirm via admin.
- **Wallet Pay**: Deduct from wallet balance. Validate sufficient funds. Create transaction record.
- **Refunds**: Process through original gateway. Card refunds auto-complete. M-Pesa reversals auto-complete. PayPal refunds auto-complete. Bank refunds marked pending.
- **ALL payment flows**: Create PaymentTransaction record, update Wallet balance, send CommunicationService notification (email + SMS + in-app), log to ActivityLog, track in AnalyticsEvent.

### RULE 5: TEST EVERYTHING
After implementing each module, write tests:
- **Backend**: pytest-asyncio tests for every API endpoint group (auth, users, bookings, wallet, payments, savings, guides, support, cms, analytics, ai, community, rewards, notifications, communications, 2fa, gamification, group-savings, search, wishlist, insurance, carbon, currency, price-alerts, weather, buddies)
- **Minimum 8 tests per module** covering: success path, error path, validation, authorization, pagination, edge cases
- **Payment tests**: test each gateway (M-Pesa, Card, PayPal, Bank), test success, decline, insufficient funds, refund
- **2FA tests**: test setup, verify, validate, disable, backup codes, recovery, mandatory enforcement for staff
- **Frontend**: TypeScript compilation must pass (`npx tsc --noEmit`) for admin-portal, website
- **Total: 200+ backend tests minimum**

### RULE 6: QA EVERY PAGE
After wiring each frontend page:
- Verify it loads data from the API (not from hardcoded arrays)
- Verify forms submit to real API endpoints
- Verify error states display properly (network error, 404, 403, validation errors)
- Verify loading states appear while fetching
- Verify pagination works (next/prev/page numbers)
- Verify search/filter updates the API query params
- Verify CRUD operations reflect in the database (create shows in list, edit updates, delete removes)
- Verify auth-protected pages redirect to login when not authenticated
- Verify role-based access (admin features hidden from regular users)

---

## EXECUTION ORDER

Read the full specification in `CLAUDE_IMPLEMENTATION_PROMPT.md` first — it contains all the detailed specs for every feature, model, endpoint, seed data, and UI component. Then execute in this order:

### STEP 1: BACKEND FOUNDATION (Fix + Build)
1. Read `CLAUDE_IMPLEMENTATION_PROMPT.md` completely
2. Execute Phase 0 (critical fixes: remove duplicate routers, fix DB dependency, fix model imports)
3. Add 2FA model and migration
4. Add PaymentTransaction, PaymentMethod, CommunicationLog, NotificationPreference models
5. Add ALL Phase 9 models (ExchangeRate, TravelBuddyRequest, BuddyMatch, DestinationWeather, TravelAdvisory, UserBadge, SavingsStreak, GroupSavingsGoal, GroupMember, PriceAlert, PriceHistory, InsurancePolicy, CarbonFootprint, Referral, Wishlist, RecurringPayment)
6. Implement PaymentService (full implementation, not stub) with all 4 gateways simulated
7. Implement CommunicationService (full implementation) with all templates rendered
8. Implement CurrencyService, SearchService, CarbonService
9. Wire ALL Phase 1 API endpoints (auth with 2FA, users, destinations, bookings, wallet, savings, guides, support, cms, analytics, ai, admin, rewards, community, notifications)
10. Create ALL Phase 9 API endpoint files (payments, communications, buddies, weather, gamification, group_savings, price_alerts, insurance, carbon, search, wishlist, currency)
11. Register ALL routers in main.py
12. Rewrite seed.py with ALL Kenya/Africa data from Phase 2 spec + 2FA secrets for staff + payment methods + communication logs + all Phase 9 seed data
13. Verify: `docker-compose up db redis backend` — backend starts, seeds, all endpoints return data

### STEP 2: ADMIN PORTAL (Wire Everything)
1. Rewrite `src/services/api.ts` with typed functions for EVERY endpoint
2. Add 2FA setup/management in AuthContext and login flow
3. Wire EVERY page to real API (see Phase 3 spec) — ZERO hardcoded data
4. Add CommunicationsPage (new)
5. Add Payment Management in WalletOverviewPage
6. Add Staff-initiated payment actions on UserDetailPage
7. Add RBAC-based menu visibility in Sidebar
8. Verify: `npx tsc --noEmit` passes, all pages load real data

### STEP 3: CUSTOMER WEBSITE (Wire Everything)
1. Rewrite `src/services/api.ts` with typed functions for EVERY endpoint
2. Add 2FA in auth flow (login + setup in profile)
3. Wire EVERY page (see Phase 4 spec) — ZERO hardcoded data
4. Implement multi-step booking with payment gateway selection
5. Implement wallet page with all 4 payment gateway tabs
6. Implement savings with deposit/withdraw
7. Implement guide booking
8. Implement AI planner
9. Implement profile with 2FA, notification preferences, saved payment methods
10. Implement wishlist, community, reviews
11. Verify: `npx tsc --noEmit` passes, all pages load real data

### STEP 4: MOBILE APP (Wire Everything)
1. Update `services/api.ts` with typed functions for EVERY endpoint
2. Add 2FA in auth flow
3. Wire ALL screens (see Phase 5 spec) — ZERO hardcoded data
4. Implement wallet with all payment gateways (bottom sheet)
5. Implement booking flow with payment selection
6. Implement savings with deposit/withdraw
7. Implement profile with 2FA toggle, notification preferences
8. TypeScript compilation check

### STEP 5: DOCKER & INFRASTRUCTURE
1. Verify/update all Dockerfiles
2. Verify docker-compose.yml works end-to-end
3. Verify nginx.conf routes correctly
4. `docker-compose up -d --build` — all 5 services healthy

### STEP 6: TESTING & QA
1. Write ALL backend tests (200+ tests across all modules)
2. Run `cd backend && python -m pytest tests/ -v --asyncio-mode=auto` — ALL pass
3. Run `cd admin-portal && npx tsc --noEmit` — passes
4. Run `cd website && npx tsc --noEmit` — passes
5. End-to-end verification:
   - Login as admin@travelsaver.com with 2FA → admin dashboard loads with real KPIs
   - Login as demo@travelsaver.com on website → browse destinations, book, pay via M-Pesa simulation, see wallet deducted
   - Create savings goal, deposit from wallet, see progress update
   - Book a guide, see in bookings list
   - Submit support ticket, staff replies from admin portal
   - Enable 2FA on demo account, logout, login again with 2FA code
   - Staff initiates top-up for user from admin portal
   - Staff processes refund from admin portal
   - All notification types appear in notification center

### STEP 7: FINAL CLEANUP
1. Remove any remaining TODO/FIXME comments
2. Remove any console.log/print debug statements
3. Ensure all imports are used, no dead code
4. Update README.md with final instructions and demo credentials
5. Final `docker-compose down && docker-compose up -d --build` — clean start, everything works

---

## DEMO CREDENTIALS REFERENCE

| Email | Password | Role | 2FA |
|-------|----------|------|-----|
| admin@travelsaver.com | Admin@123456 | super_admin | Enabled (secret: JBSWY3DPEHPK3PXP) |
| support@travelsaver.com | Support@123456 | support_agent | Enabled |
| content@travelsaver.com | Content@123456 | content_manager | Enabled |
| analyst@travelsaver.com | Analyst@123456 | data_analyst | Enabled |
| guide.manager@travelsaver.com | Guide@123456 | guide_manager | Enabled |
| finance@travelsaver.com | Finance@123456 | finance_manager | Enabled |
| demo@travelsaver.com | Demo@123456 | user | Disabled |
| jane@example.com | User@123456 | user | Disabled |
| (18 more users — see CLAUDE_IMPLEMENTATION_PROMPT.md Phase 2) |

**Test Card Numbers:**
- 4242 4242 4242 4242 — Visa success
- 5555 5555 5555 4444 — Mastercard success
- 4000 0000 0000 0002 — Decline

**M-Pesa Test:** Any 254XXXXXXXXX phone number auto-completes

**PayPal Test:** Any email auto-approves

---

## START NOW. EXECUTE ALL STEPS. DO NOT STOP UNTIL EVERYTHING IS IMPLEMENTED AND VERIFIED.
