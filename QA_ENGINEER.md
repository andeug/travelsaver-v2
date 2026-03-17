# TravelSaver V2 — QA ENGINEER AUTONOMOUS AUDIT & FIX

> **YOU ARE A SENIOR QA ENGINEER. Your job is to audit, test, fix, and verify the ENTIRE TravelSaver V2 platform.**
> You have full permissions. Do not ask for confirmation. Fix every bug you find immediately.
> Work in phases. After each phase, report findings and fixes before moving to the next.
> If something is broken — FIX IT. If something is missing — BUILD IT. If something is mock data — REPLACE WITH REAL API CALLS.

---

## YOUR MANDATE

1. **AUDIT** every file, every endpoint, every page, every screen
2. **FIX** every bug, broken import, missing dependency, incorrect API call, hardcoded mock data
3. **VERIFY** every feature works end-to-end: backend → frontend → database → user sees correct data
4. **TEST** write tests for everything, run them, ensure they pass
5. **REPORT** at the end of each phase, list what you found and fixed

---

## QA PHASE 1: BACKEND INFRASTRUCTURE AUDIT & FIX

### 1.1 — Docker & Database Startup
```bash
# Verify Docker services start cleanly
docker-compose down -v
docker-compose up -d db redis
# Wait for healthy
docker-compose up backend
```
**Check:**
- [ ] PostgreSQL starts and is healthy on port 5434
- [ ] Redis starts and is healthy on port 6380
- [ ] Backend starts without import errors
- [ ] All SQLAlchemy models create tables successfully
- [ ] Seed data runs without errors
- [ ] Backend responds to `GET http://localhost:8000/docs` (Swagger UI)

**Fix if broken:**
- Missing `__init__.py` files → create them
- Import errors → trace the import chain, fix module paths
- Model relationship errors → fix ForeignKey references, back_populates names
- Circular imports → restructure imports, use TYPE_CHECKING
- Missing dependencies in requirements.txt → add them
- Database connection errors → verify DATABASE_URL format
- Seed errors → fix model field mismatches, missing required fields

### 1.2 — Model Integrity Audit
Read EVERY model file and verify:
```
backend/app/models/user.py
backend/app/models/booking.py
backend/app/models/savings.py
backend/app/models/destination.py
backend/app/models/guide.py
backend/app/models/support.py
backend/app/models/community.py
backend/app/models/reward.py
backend/app/models/analytics.py
backend/app/models/content.py
backend/app/models/notification.py
```
**Check for each model:**
- [ ] All ForeignKey references point to existing tables
- [ ] All `relationship()` have matching `back_populates` on the other side
- [ ] All Enum classes are properly defined and imported
- [ ] UUID primary keys use `UUID(as_uuid=True)` consistently
- [ ] DateTime fields use `timezone=True`
- [ ] Nullable fields are correctly marked
- [ ] `__tablename__` is unique across all models
- [ ] All models are imported in `models/__init__.py`

**Fix:** Any model with broken relationships, missing back_populates, wrong types — fix immediately.

### 1.3 — API Dependencies Audit
Read `/backend/app/api/deps.py`:
- [ ] `get_db()` yields an AsyncSession and handles commit/rollback
- [ ] `get_current_user()` decodes JWT, queries User from DB, returns User object
- [ ] `get_current_staff()` calls get_current_user and checks is_staff property
- [ ] `require_role()` factory returns a dependency that checks user.role against allowed roles
- [ ] All are properly async
- [ ] Error responses use proper HTTP status codes (401, 403)

**Fix:** If any dependency is broken, incomplete, or uses wrong imports — fix it.

### 1.4 — Every API Endpoint Audit
For EACH file in `/backend/app/api/v1/`:
```
auth.py, users.py, destinations.py, bookings.py, wallet.py, savings.py,
guides.py, support.py, cms.py, analytics.py, ai.py, admin.py, rewards.py,
community.py, notifications.py, payments.py, communications.py, search.py,
buddies.py, wishlist.py, weather.py, currency.py, gamification.py,
group_savings.py, price_alerts.py, insurance.py, carbon.py
```

**For EACH endpoint in EACH file, verify:**
- [ ] Route decorator has correct HTTP method and path
- [ ] Depends(get_db) is used for database access
- [ ] Depends(get_current_user) or Depends(get_current_staff) for auth-protected routes
- [ ] Request body uses Pydantic BaseModel with proper validation
- [ ] Response model or dict return matches what frontend expects
- [ ] SQLAlchemy queries use `select()`, `func.count()`, etc. properly
- [ ] Proper error handling: 404 for not found, 403 for forbidden, 400 for bad request, 409 for conflict
- [ ] Pagination parameters: `skip: int = 0, limit: int = 20`
- [ ] List endpoints return `{ items: [...], total: N, page: N, pages: N }`
- [ ] Create endpoints return 201 status with created object
- [ ] Update endpoints return 200 with updated object
- [ ] Delete endpoints return 204 or 200 with confirmation
- [ ] No `pass` statements or `TODO` comments — everything implemented

**Fix:** If an endpoint has `pass`, returns mock data, has wrong imports, broken queries, or missing error handling — IMPLEMENT IT FULLY with real database operations.

### 1.5 — Router Registration Audit
Read `/backend/app/main.py`:
- [ ] ALL 27+ routers are imported and registered with `app.include_router()`
- [ ] Each has correct prefix: `/api/v1/{module}`
- [ ] Each has descriptive tags for Swagger grouping
- [ ] NO duplicate route registrations (check for both api.v1 and routers.v1 — remove routers.v1 if present)
- [ ] CORS middleware allows all frontend origins (localhost:3000, 3001, 8080, 19006)
- [ ] Lifespan handler initializes DB and runs seed

**Fix:** Missing routers → import and register. Duplicate routers → remove the stub versions.

### 1.6 — Seed Data Verification
After backend starts:
```bash
# Test each major endpoint returns seeded data
curl http://localhost:8000/api/v1/destinations | python -m json.tool
curl http://localhost:8000/api/v1/guides | python -m json.tool
curl -X POST http://localhost:8000/api/v1/auth/login -d "username=admin@travelsaver.com&password=Admin@123456" | python -m json.tool
curl -X POST http://localhost:8000/api/v1/auth/login -d "username=demo@travelsaver.com&password=Demo@123456" | python -m json.tool
# Use token to test authenticated endpoints
TOKEN=$(curl -s -X POST http://localhost:8000/api/v1/auth/login -d "username=demo@travelsaver.com&password=Demo@123456" | python -c "import sys,json; print(json.load(sys.stdin)['access_token'])")
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/wallet | python -m json.tool
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/savings | python -m json.tool
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/bookings | python -m json.tool
curl -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/notifications | python -m json.tool
```
**Check:**
- [ ] At least 20 destinations returned (Kenya & Africa focused)
- [ ] At least 10 guides returned
- [ ] Both admin and demo logins work
- [ ] Wallet returns balance for demo user
- [ ] Savings returns goals for demo user
- [ ] Bookings returns booking list for demo user
- [ ] Notifications return for demo user

**Fix:** If seed data is missing, incomplete, or causes errors — fix seed.py and re-run.

### 1.7 — 2FA Verification
```bash
# Test 2FA setup
curl -H "Authorization: Bearer $ADMIN_TOKEN" -X POST http://localhost:8000/api/v1/auth/2fa/setup | python -m json.tool
# Should return: { secret, qr_uri }
# Test 2FA login flow for admin (who has 2FA enabled)
curl -X POST http://localhost:8000/api/v1/auth/login -d "username=admin@travelsaver.com&password=Admin@123456" | python -m json.tool
# Should return: { requires_2fa: true, temp_token: "..." }
```
**Check:**
- [ ] 2FA setup endpoint returns TOTP secret and QR URI
- [ ] Admin login returns requires_2fa flag (not direct tokens)
- [ ] 2FA validate endpoint works with correct TOTP code
- [ ] Backup codes generation works
- [ ] 2FA disable works with current TOTP code
- [ ] Demo user login does NOT require 2FA (returns tokens directly)

**Fix:** If 2FA is not implemented, partially implemented, or broken — implement it fully with pyotp.

### 1.8 — Payment Endpoints Verification
```bash
# Test M-Pesa STK push
curl -H "Authorization: Bearer $TOKEN" -X POST http://localhost:8000/api/v1/payments/mpesa/stk-push \
  -H "Content-Type: application/json" \
  -d '{"phone_number": "254712345678", "amount": 5000}' | python -m json.tool

# Test Card charge
curl -H "Authorization: Bearer $TOKEN" -X POST http://localhost:8000/api/v1/payments/card/charge \
  -H "Content-Type: application/json" \
  -d '{"card_number": "4242424242424242", "expiry": "12/28", "cvv": "123", "amount": 10000}' | python -m json.tool

# Test PayPal
curl -H "Authorization: Bearer $TOKEN" -X POST http://localhost:8000/api/v1/payments/paypal/create-order \
  -H "Content-Type: application/json" \
  -d '{"amount": 15000}' | python -m json.tool

# Test Card decline
curl -H "Authorization: Bearer $TOKEN" -X POST http://localhost:8000/api/v1/payments/card/charge \
  -H "Content-Type: application/json" \
  -d '{"card_number": "4000000000000002", "expiry": "12/28", "cvv": "123", "amount": 5000}' | python -m json.tool
# Should return failure
```
**Check:**
- [ ] M-Pesa STK push returns success with M-Pesa transaction code
- [ ] Card charge with test card 4242... returns success with fee calculated (2.9% + 30 KES)
- [ ] Card decline with 4000...0002 returns failure
- [ ] PayPal create-order returns success with USD conversion
- [ ] Wallet balance increases after successful payment
- [ ] WalletTransaction record created
- [ ] PaymentTransaction record created

**Fix:** If payment endpoints are stubs, return mock responses without DB updates, or don't update wallet — implement fully.

---

## QA PHASE 2: ADMIN PORTAL AUDIT & FIX

### 2.1 — Build Verification
```bash
cd admin-portal
npm install
npx tsc --noEmit  # TypeScript compilation
npm run build     # Production build
```
**Check:**
- [ ] `npm install` completes without errors
- [ ] TypeScript compilation has ZERO errors
- [ ] Production build succeeds
- [ ] No missing dependencies in package.json

**Fix:** Missing types → install @types/*. Import errors → fix paths. Missing packages → npm install them.

### 2.2 — Dev Server & Page Rendering
```bash
npm run dev  # Start dev server on port 5173 or configured port
```
**Check EVERY page renders without errors:**

| Page | Route | Loads? | Data from API? | CRUD works? |
|------|-------|--------|----------------|-------------|
| Login | /login | [ ] | [ ] POST /auth/login | [ ] Login → redirect |
| Forgot Password | /forgot-password | [ ] | [ ] POST /auth/forgot-password | [ ] Sends reset |
| Dashboard | /dashboard | [ ] | [ ] GET /admin/dashboard | [ ] KPIs show real numbers |
| Users List | /users | [ ] | [ ] GET /admin/users | [ ] Search, filter, paginate |
| User Detail | /users/:id | [ ] | [ ] GET /users/{id} | [ ] All tabs load, edit works |
| Bookings List | /bookings | [ ] | [ ] GET /bookings | [ ] Filter by status, search |
| Booking Detail | /bookings/:id | [ ] | [ ] GET /bookings/{id} | [ ] Hotel/flight/car shown |
| Savings Overview | /savings | [ ] | [ ] GET /savings/dashboard | [ ] Charts render |
| Wallet Overview | /wallet | [ ] | [ ] GET /wallet/transactions | [ ] Payment breakdown |
| Guides List | /guides | [ ] | [ ] GET /guides | [ ] Search, filter |
| Guide Detail | /guides/:id | [ ] | [ ] GET /guides/{id} | [ ] Reviews, bookings shown |
| Destinations List | /destinations | [ ] | [ ] GET /destinations | [ ] Grid/list view |
| Destination Edit | /destinations/:id | [ ] | [ ] GET/PUT /destinations/{id} | [ ] Save works |
| Tickets List | /support/tickets | [ ] | [ ] GET /support/tickets | [ ] Status filter |
| Ticket Detail | /support/tickets/:id | [ ] | [ ] GET + POST messages | [ ] Reply works |
| FAQ Management | /support/faq | [ ] | [ ] GET/POST/PUT/DELETE | [ ] Full CRUD |
| Live Chat | /support/chat | [ ] | [ ] WebSocket | [ ] Messages send/receive |
| Analytics | /analytics | [ ] | [ ] GET /analytics/dashboard | [ ] Charts render |
| AI Insights | /ai/insights | [ ] | [ ] GET /analytics/insights | [ ] Cards render |
| AI Config | /ai/config | [ ] | [ ] Settings load | [ ] Save works |
| CMS Pages | /cms/pages | [ ] | [ ] GET /cms/pages | [ ] CRUD works |
| Media Library | /cms/media | [ ] | [ ] GET /cms/media | [ ] Upload/delete |
| Community Mod | /community | [ ] | [ ] GET /community/moderation | [ ] Approve/flag |
| Settings | /settings | [ ] | [ ] GET /admin/settings | [ ] All tabs save |

**For EVERY page, verify:**
- [ ] No blank/white screen (component renders)
- [ ] No console errors (open browser DevTools → Console)
- [ ] No "undefined" or "null" displayed where data should be
- [ ] Loading spinner/skeleton shows while fetching
- [ ] Error message shows on API failure (disconnect backend to test)
- [ ] Data matches what's in the database (cross-reference with curl responses)
- [ ] Pagination: next/prev buttons work, page numbers update
- [ ] Search: typing filters the list via API call (not client-side filtering of mock data)
- [ ] Forms: submit sends POST/PUT to real API, success shows toast, list refreshes
- [ ] Delete: confirmation dialog → DELETE call → item removed from list

**Fix:** For ANY page that:
- Shows hardcoded/mock data → replace with useQuery/useMutation calling real API
- Has blank screen → check component imports, route registration in App.tsx
- Has console errors → fix the TypeScript/React error
- Has broken forms → wire form submit to API mutation
- Has broken pagination → ensure API returns `{ items, total, page, pages }` and component handles it

### 2.3 — Auth Flow Verification
- [ ] Login form submits to POST /auth/login
- [ ] On success with 2FA: shows 2FA code input screen
- [ ] On success without 2FA: stores tokens, redirects to /dashboard
- [ ] Token stored in localStorage as 'access_token' and 'refresh_token'
- [ ] All API calls include `Authorization: Bearer {token}` header
- [ ] On 401 response: auto-refresh token via POST /auth/refresh
- [ ] If refresh fails: redirect to /login, clear tokens
- [ ] Logout: clears tokens, redirects to /login
- [ ] Protected routes redirect to /login when not authenticated

**Fix:** Any auth flow issues → fix AuthContext.tsx and api.ts interceptors.

### 2.4 — Staff Payment Actions Verification
On User Detail page:
- [ ] "Initiate Top-Up" button opens modal
- [ ] Modal has payment method selector, amount input, reason field
- [ ] Submit calls POST /payments/admin/initiate
- [ ] User's wallet balance increases
- [ ] Transaction appears in user's wallet history
- [ ] "Process Refund" button opens modal
- [ ] Refund modal shows eligible transactions
- [ ] Submit calls POST /payments/admin/refund
- [ ] Refund credited to user's wallet

**Fix:** If these features are missing → implement the modal components and wire to API.

### 2.5 — Theme Management Verification
In Settings page:
- [ ] Theme list loads from GET /cms/themes
- [ ] Theme cards show color previews
- [ ] "Activate" changes active theme
- [ ] Active theme CSS custom properties applied to entire app
- [ ] Switching themes updates all colors without page reload
- [ ] All 5 themes work: Default, Safari Sunset, Ocean Blue, Forest Green, Dark Mode

**Fix:** If theme switching doesn't work → fix ThemeContext.tsx to apply CSS custom properties from API response.

---

## QA PHASE 3: CUSTOMER WEBSITE AUDIT & FIX

### 3.1 — Build Verification
```bash
cd website
npm install
npx tsc --noEmit
npm run build
```
**Fix:** Same as admin portal — resolve all TypeScript errors, missing deps.

### 3.2 — Every Page Rendering & Data Verification

| Page | Route | Loads? | Data from API? | Actions work? |
|------|-------|--------|----------------|---------------|
| Home | / | [ ] | [ ] Featured destinations from API | [ ] Search works |
| Destinations | /destinations | [ ] | [ ] GET /destinations | [ ] Filter, search, paginate |
| Destination Detail | /destinations/:id | [ ] | [ ] GET /destinations/{id} | [ ] Reviews, guides, book button |
| Booking | /booking | [ ] | [ ] Multi-step form | [ ] All 7 steps, payment works |
| Wallet | /wallet | [ ] | [ ] GET /wallet | [ ] All 4 payment tabs work |
| Savings | /savings | [ ] | [ ] GET /savings | [ ] Create goal, deposit, withdraw |
| Guides | /guides | [ ] | [ ] GET /guides | [ ] Filter, book guide |
| AI Planner | /ai-planner | [ ] | [ ] POST /ai/plan-trip | [ ] Form submits, results show |
| Profile | /profile | [ ] | [ ] GET /auth/me | [ ] Edit profile, 2FA, prefs |
| Login | /login | [ ] | [ ] POST /auth/login | [ ] Login + 2FA flow |
| Sign Up | /signup | [ ] | [ ] POST /auth/register | [ ] Creates account + wallet |
| How It Works | /how-it-works | [ ] | Static OK | [ ] N/A |
| About | /about | [ ] | Static OK | [ ] N/A |
| Contact | /contact | [ ] | Static OK | [ ] Form submits |

### 3.3 — End-to-End Booking Flow (CRITICAL)
Test the COMPLETE flow as demo@travelsaver.com:
1. [ ] Login → tokens stored → redirected to home
2. [ ] Browse destinations → click "Maasai Mara" → detail page loads
3. [ ] Click "Book Now" → booking page Step 1: destination pre-filled
4. [ ] Step 2: select dates + travelers
5. [ ] Step 3: select hotel option
6. [ ] Step 4: select flight/car option
7. [ ] Step 5: select guide (optional)
8. [ ] Step 6: insurance toggle
9. [ ] Step 7: payment selection → choose M-Pesa → enter phone → pay
10. [ ] Processing animation shows
11. [ ] Confirmation page: booking ref, details, receipt
12. [ ] Wallet balance decreased by booking amount
13. [ ] Booking appears in "My Bookings" on profile page
14. [ ] Booking appears in admin portal bookings list
15. [ ] Notification received: "Booking confirmed"
16. [ ] WalletTransaction created in wallet history

**Fix:** Every broken step → trace the issue (API error? frontend bug? missing endpoint?) and fix it.

### 3.4 — Wallet Payment Gateways (CRITICAL)
Test EACH payment method:

**M-Pesa:**
1. [ ] Go to Wallet → M-Pesa tab
2. [ ] Enter phone 254712345678, amount 5000
3. [ ] Click "Send STK Push"
4. [ ] Loading state: "Check your phone for M-Pesa prompt..."
5. [ ] After ~3 seconds: success with M-Pesa code displayed
6. [ ] Balance increased by 5000 KES
7. [ ] Transaction in history with M-Pesa reference

**Card (Visa):**
1. [ ] Go to Wallet → Card tab
2. [ ] Enter card 4242424242424242, expiry 12/28, CVV 123, amount 10000
3. [ ] Fee shown: 2.9% + 30 = 320 KES
4. [ ] Click "Pay KES 10,320"
5. [ ] Success animation
6. [ ] Balance increased by 10000 KES (fee separate)
7. [ ] Transaction in history

**Card (Decline):**
1. [ ] Enter card 4000000000000002, amount 5000
2. [ ] Click pay
3. [ ] Error: "Card declined. Insufficient funds."
4. [ ] Balance NOT changed

**PayPal:**
1. [ ] Go to Wallet → PayPal tab
2. [ ] Enter amount 15000
3. [ ] Shows: "USD 98.04 at 153 KES/USD"
4. [ ] Click "Pay with PayPal"
5. [ ] PayPal simulation modal
6. [ ] Success after approval
7. [ ] Balance increased

**Bank Transfer:**
1. [ ] Go to Wallet → Bank Transfer tab
2. [ ] Enter amount 50000
3. [ ] Shows bank details: KCB, Account 1234567890, TravelSaver Ltd
4. [ ] "Copy Details" button works
5. [ ] "I've made the transfer" → pending transaction created
6. [ ] Auto-confirms after ~5 seconds (demo mode)
7. [ ] Balance increased

**Fix:** Any payment flow that doesn't complete end-to-end → trace through API → fix both frontend and backend.

### 3.5 — Savings Flow
1. [ ] Go to Savings page
2. [ ] Click "Create New Goal"
3. [ ] Fill: name, target amount (60000), select destination (Maasai Mara), deadline
4. [ ] Submit → goal appears in list with 0% progress
5. [ ] Click goal → detail page
6. [ ] Click "Deposit" → enter 10000 → submit
7. [ ] Wallet balance decreases by 10000
8. [ ] Savings goal progress updates (10000/60000 = 16.7%)
9. [ ] Click "Withdraw" → enter 5000 → submit
10. [ ] Wallet balance increases by 5000
11. [ ] Savings goal updates (5000/60000 = 8.3%)

**Fix:** Any broken step → fix the API call chain: frontend → backend → wallet model → savings model.

---

## QA PHASE 4: MOBILE APP AUDIT & FIX

### 4.1 — Build Verification
```bash
cd mobile
npm install
npx expo start  # or npx tsc --noEmit for type check
```
**Check:**
- [ ] Dependencies install without errors
- [ ] TypeScript compilation passes
- [ ] Expo starts without errors

### 4.2 — Every Screen Audit
For EACH mobile screen, verify:
- [ ] Screen renders without crash
- [ ] Data loaded from real API (not hardcoded mock arrays)
- [ ] Loading indicators while fetching
- [ ] Error handling on network failure
- [ ] Navigation works (tap → go to detail, back button works)
- [ ] Forms submit to real API endpoints
- [ ] Pull-to-refresh on list screens

**Screens to verify:**

| Screen | Data Source | Actions |
|--------|-----------|---------|
| Login | POST /auth/login | [ ] Login, 2FA flow |
| Register | POST /auth/register | [ ] Sign up, wallet created |
| Home Tab | GET /auth/me, /wallet/balance, /destinations/featured, /bookings/my | [ ] All cards load |
| Destinations Tab | GET /destinations | [ ] Search, filter, paginate |
| Destination Detail | GET /destinations/{id} | [ ] Images, reviews, book button |
| Savings Tab | GET /savings | [ ] Goals list, progress bars |
| Wallet Tab | GET /wallet, /wallet/transactions | [ ] Balance, history |
| Wallet Top Up | POST /payments/* | [ ] All 4 gateways work |
| Wallet Send | POST /wallet/transfer | [ ] Transfer works |
| Profile Tab | GET /auth/me | [ ] Edit, bookings, rewards links |
| Profile Edit | PUT /users/{id} | [ ] Form saves |
| My Bookings | GET /bookings/my | [ ] List loads |
| My Rewards | GET /rewards/my-tier | [ ] Tier, points shown |
| Settings | GET/PUT preferences | [ ] Notification prefs, 2FA toggle |
| AI Planner | POST /ai/plan-trip | [ ] Form submits, results show |
| Support | GET /support/tickets, /support/faq | [ ] Tickets, FAQ |

**Fix:** Any screen showing mock data arrays (look for `const mockDestinations = [...]` etc.) → replace with real API call using the api service.

---

## QA PHASE 5: CROSS-PLATFORM INTEGRATION TESTING

### 5.1 — Data Consistency Tests
Perform action on one platform, verify it appears on others:

1. [ ] Create booking on website → appears in admin portal bookings list AND mobile "My Bookings"
2. [ ] Staff replies to ticket in admin → user sees reply on website support page AND mobile support
3. [ ] Top up wallet on mobile → balance updates on website wallet page AND admin user detail
4. [ ] Create savings goal on mobile → appears on website savings page AND admin savings overview
5. [ ] Staff changes booking status in admin → status updates on website AND mobile
6. [ ] Create community post on website → appears in admin moderation AND mobile community
7. [ ] Admin creates new destination → appears on website destinations AND mobile destinations
8. [ ] User submits review on website → appears in admin destination detail AND mobile destination detail

**Fix:** Data inconsistencies → check API endpoint consistency, response schemas, frontend query keys.

### 5.2 — Auth Consistency Tests
1. [ ] Login on website with 2FA → same flow works on mobile
2. [ ] Login on admin with 2FA → enforces 2FA for all staff
3. [ ] Token refresh works on all 3 platforms
4. [ ] Logout on one platform doesn't affect others (separate token storage)

### 5.3 — Payment Consistency Tests
1. [ ] Top up via M-Pesa on website → balance correct on mobile wallet tab
2. [ ] Top up via Card on mobile → balance correct on website wallet page
3. [ ] Pay for booking on website → transaction in mobile wallet history
4. [ ] Staff initiates top-up in admin → balance updates on website AND mobile
5. [ ] Refund processed in admin → balance updates on website AND mobile

---

## QA PHASE 6: COMPREHENSIVE TEST SUITE

### 6.1 — Backend Tests (Write & Run)
Create/update test files for EVERY module. Minimum 8 tests per module.

```
backend/tests/
├── conftest.py              — Fixtures: test DB, test client, auth tokens, seed data
├── test_auth.py             — Register, login, 2FA setup/verify/validate, refresh, me, change password (15+ tests)
├── test_users.py            — List, get, update, change role, activity log (10+ tests)
├── test_destinations.py     — List, search, filter, featured, get, create, reviews (12+ tests)
├── test_bookings.py         — Create, list, get, cancel, confirm, insurance, stats (12+ tests)
├── test_wallet.py           — Balance, top-up, pay, transfer, freeze, history (12+ tests)
├── test_payments.py         — M-Pesa STK, card charge, card decline, PayPal, bank transfer, refund (15+ tests)
├── test_savings.py          — Create goal, deposit, withdraw, auto-save, dashboard, milestone (12+ tests)
├── test_guides.py           — List, get, book, review, availability (10+ tests)
├── test_support.py          — Create ticket, list, reply, assign, resolve, FAQ CRUD (12+ tests)
├── test_cms.py              — Pages CRUD, sections, themes CRUD, activate theme, media (10+ tests)
├── test_analytics.py        — Track event, dashboard stats, revenue, reports (8+ tests)
├── test_ai.py               — Plan trip, recommend, budget optimize, trending (8+ tests)
├── test_community.py        — Posts CRUD, comments, likes, moderation (10+ tests)
├── test_rewards.py          — Tiers, list rewards, redeem, points history (8+ tests)
├── test_notifications.py    — List, unread count, mark read, broadcast (8+ tests)
├── test_communications.py   — Preferences, send, broadcast, logs (8+ tests)
├── test_admin.py            — Dashboard KPIs, user management, settings, audit log (10+ tests)
├── test_2fa.py              — Setup, verify, validate, disable, backup codes, enforce staff (12+ tests)
├── test_group_savings.py    — Create group, join, deposit, members (8+ tests)
├── test_gamification.py     — Badges, streaks, leaderboard (8+ tests)
├── test_wishlist.py         — Add, remove, list (6+ tests)
├── test_search.py           — Search destinations, guides, posts (6+ tests)
├── test_currency.py         — Get rates, convert (6+ tests)
├── test_insurance.py        — Quote, purchase (6+ tests)
├── test_carbon.py           — Estimate, footprint (6+ tests)
├── test_weather.py          — Get weather, advisories (6+ tests)
├── test_price_alerts.py     — Create, list, trigger (6+ tests)
├── test_buddies.py          — Create request, match, accept (8+ tests)
```

**Test patterns for EACH module:**
```python
# test_bookings.py example pattern
class TestBookings:
    async def test_create_booking_success(self, client, auth_headers):
        """Create booking with valid data → 201, wallet deducted, booking returned."""
    async def test_create_booking_insufficient_funds(self, client, auth_headers):
        """Create booking when wallet balance too low → 400 error."""
    async def test_list_bookings_paginated(self, client, auth_headers):
        """List bookings → returns paginated response with items, total, page."""
    async def test_list_bookings_filter_status(self, client, auth_headers):
        """List with status=confirmed → only confirmed bookings returned."""
    async def test_get_booking_detail(self, client, auth_headers):
        """Get booking by ID → full detail with hotel/flight/car nested."""
    async def test_get_booking_not_found(self, client, auth_headers):
        """Get non-existent booking → 404."""
    async def test_get_booking_unauthorized(self, client, other_auth_headers):
        """Get another user's booking → 403."""
    async def test_cancel_booking(self, client, auth_headers):
        """Cancel booking → status updated, 90% refund to wallet."""
    async def test_cancel_already_cancelled(self, client, auth_headers):
        """Cancel already cancelled booking → 400 error."""
    async def test_confirm_booking_staff_only(self, client, auth_headers):
        """Non-staff tries to confirm → 403."""
    async def test_add_insurance(self, client, auth_headers):
        """Add insurance to booking → premium calculated, total updated."""
    async def test_booking_stats_admin(self, client, admin_headers):
        """Admin gets booking stats → totals by status."""
```

### 6.2 — Run ALL Tests
```bash
cd backend
python -m pytest tests/ -v --asyncio-mode=auto --tb=short -x
```
- [ ] ALL tests pass
- [ ] No warnings about deprecated features
- [ ] Coverage > 80% on core modules

**Fix:** Any failing test → trace the failure, fix the backend code (not the test, unless the test itself is wrong).

### 6.3 — Frontend Type Checks
```bash
cd admin-portal && npx tsc --noEmit && echo "ADMIN PORTAL: PASS"
cd ../website && npx tsc --noEmit && echo "WEBSITE: PASS"
```
- [ ] Both pass with ZERO errors

**Fix:** Type errors → fix the component/service code.

---

## QA PHASE 7: PERFORMANCE & SECURITY AUDIT

### 7.1 — API Response Times
For each major endpoint, verify response < 500ms:
```bash
time curl -s http://localhost:8000/api/v1/destinations > /dev/null
time curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/bookings > /dev/null
time curl -s -H "Authorization: Bearer $TOKEN" http://localhost:8000/api/v1/wallet > /dev/null
```
**Fix:** Slow endpoints → add database indexes, optimize queries (avoid N+1), add eager loading for relationships.

### 7.2 — Security Checks
- [ ] Passwords hashed with bcrypt (never stored plain)
- [ ] JWT tokens expire (access: 30min, refresh: 7 days)
- [ ] Card numbers NEVER stored in DB (only last 4 + brand token)
- [ ] SQL injection not possible (all queries via SQLAlchemy ORM)
- [ ] CORS restricts to allowed origins only
- [ ] Staff endpoints check role (non-staff gets 403)
- [ ] Users can only access own data (can't read other user's wallet/bookings)
- [ ] Rate limiting on auth endpoints (5 attempts/min)
- [ ] 2FA enforced for all staff accounts
- [ ] PayPal emails and M-Pesa phones stored masked in responses

**Fix:** Any security issue → fix immediately. This is critical.

### 7.3 — Error Handling
- [ ] Invalid JSON body → 422 with validation details
- [ ] Expired JWT → 401 "Token expired"
- [ ] Wrong password → 401 "Invalid credentials" (not "Wrong password" — don't reveal which is wrong)
- [ ] Non-existent resource → 404 "Not found"
- [ ] Duplicate email registration → 409 "Email already registered"
- [ ] Insufficient wallet balance → 400 "Insufficient funds"
- [ ] Frozen wallet → 403 "Wallet is frozen"

---

## QA PHASE 8: FINAL ACCEPTANCE TESTING

### 8.1 — Full Stack Smoke Test
```bash
docker-compose down -v
docker-compose up -d --build
# Wait for all services healthy
sleep 30
# Backend
curl -f http://localhost:8000/api/v1/destinations || echo "BACKEND FAIL"
# Admin Portal
curl -f http://localhost:3000 || echo "ADMIN FAIL"
# Website
curl -f http://localhost:3001 || echo "WEBSITE FAIL"
```
- [ ] All 5 Docker services running and healthy
- [ ] Backend API responding with real data
- [ ] Admin portal loads login page
- [ ] Website loads homepage with featured destinations

### 8.2 — User Journey Tests (Execute manually via curl/browser)

**Journey 1: New Customer Signup to First Booking**
1. Register new account on website
2. Wallet created with 0 balance
3. Top up 50,000 KES via M-Pesa
4. Browse destinations, view Maasai Mara
5. Book 3-day safari, pay from wallet
6. Receive booking confirmation notification
7. View booking in "My Bookings"
8. ✅ Entire journey works without errors

**Journey 2: Returning Customer with 2FA**
1. Enable 2FA on demo account
2. Logout
3. Login with email + password → 2FA prompt
4. Enter TOTP code → logged in
5. Check wallet balance
6. Deposit into savings goal
7. View AI recommendations
8. ✅ Entire journey works without errors

**Journey 3: Support Agent Workflow**
1. Login as support@travelsaver.com with 2FA
2. View dashboard with open ticket count
3. Open ticket list, filter by "open"
4. Click ticket, read customer message
5. Reply to customer
6. Change ticket status to "resolved"
7. Customer sees reply in their ticket
8. ✅ Entire journey works without errors

**Journey 4: Admin Financial Operations**
1. Login as admin@travelsaver.com with 2FA
2. View dashboard with revenue KPIs
3. Navigate to user detail for demo@travelsaver.com
4. Initiate wallet top-up of 25,000 KES (admin override)
5. User's wallet balance increases
6. Process partial refund on a booking
7. View payment gateway breakdown chart
8. ✅ Entire journey works without errors

### 8.3 — Final Report
After all phases complete, generate a summary:
```
=== TRAVELSAVER V2 QA REPORT ===

Backend:
- Endpoints tested: X/Y
- Tests written: X
- Tests passing: X
- Bugs found and fixed: X

Admin Portal:
- Pages verified: X/24
- Pages with real API data: X/24
- CRUD verified: X modules
- TypeScript: PASS/FAIL

Website:
- Pages verified: X/15
- Payment gateways working: X/4
- Booking flow: PASS/FAIL
- TypeScript: PASS/FAIL

Mobile:
- Screens verified: X/25
- API integration: X/25 screens
- TypeScript: PASS/FAIL

Cross-Platform:
- Data consistency: PASS/FAIL
- Auth consistency: PASS/FAIL
- Payment consistency: PASS/FAIL

Security:
- 2FA: PASS/FAIL
- Auth: PASS/FAIL
- Data isolation: PASS/FAIL
- Payment security: PASS/FAIL

Overall: PASS / NEEDS ATTENTION
```

---

## EXECUTION RULES

1. **Fix as you go.** Don't just report bugs — FIX THEM immediately.
2. **Phase by phase.** Complete each phase fully before starting the next.
3. **Backend first.** Nothing works if the API is broken. Phase 1 is highest priority.
4. **Test with real data.** Use the seeded demo accounts, not made-up test data.
5. **Every fix gets a test.** If you fix a bug, write a test that would have caught it.
6. **No shortcuts.** Check every page, every endpoint, every flow. Nothing skipped.
7. **Log everything.** Print what you're testing, what you found, what you fixed.
8. **If the seed data is missing or wrong — fix seed.py.** Don't work around it.
9. **If a model is wrong — fix the model.** Then fix everything that depends on it.
10. **If an entire feature is missing — build it.** You are authorized to create new files.

**START WITH PHASE 1 IMMEDIATELY. DO NOT STOP UNTIL PHASE 8 IS COMPLETE AND ALL JOURNEYS PASS.**
