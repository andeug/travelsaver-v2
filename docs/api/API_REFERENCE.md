# TravelSaver V2 — API Reference

> **Base URL:** `http://localhost:8000/api/v1` | **Version:** 2.0.0 | **Format:** JSON

---

## Authentication

All authenticated endpoints require a Bearer token in the `Authorization` header:

```
Authorization: Bearer <access_token>
```

### Token Lifecycle

| Token | TTL | Purpose |
|-------|-----|---------|
| Access Token | 30 minutes | API authentication |
| Refresh Token | 7 days | Obtain new access token |
| 2FA Temp Token | 5 minutes | Intermediate 2FA step |
| Reset Token | 1 hour | Password reset |

### Standard Pagination

List endpoints support pagination via query parameters:

```
GET /api/v1/resource?skip=0&limit=20
```

**Response format:**
```json
{
  "items": [...],
  "total": 100,
  "page": 1,
  "pages": 5
}
```

### Standard Error Response

```json
{
  "detail": "Error description"
}
```

| Status | Meaning |
|--------|---------|
| 400 | Bad Request — invalid input |
| 401 | Unauthorized — missing/invalid token |
| 403 | Forbidden — insufficient permissions |
| 404 | Not Found — resource doesn't exist |
| 409 | Conflict — duplicate resource |
| 422 | Validation Error — schema mismatch |
| 429 | Rate Limited |

---

## 1. Authentication (`/auth`)

### POST `/auth/register`
Create a new user account.

**Auth:** None

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepass123",
  "first_name": "John",
  "last_name": "Doe"
}
```

**Response (201):**
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "bearer"
}
```

**Errors:** 409 (email already registered)

**curl:**
```bash
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"securepass123","first_name":"John","last_name":"Doe"}'
```

---

### POST `/auth/login`
Authenticate user. Returns tokens or 2FA challenge.

**Auth:** None

**Request Body:**
```json
{
  "email": "user@example.com",
  "password": "securepass123"
}
```

**Response (no 2FA):**
```json
{
  "access_token": "eyJ...",
  "refresh_token": "eyJ...",
  "token_type": "bearer"
}
```

**Response (2FA enabled):**
```json
{
  "requires_2fa": true,
  "temp_token": "eyJ...",
  "method": "totp"
}
```

**Errors:** 401 (invalid credentials), 403 (inactive/locked)

---

### POST `/auth/refresh`
Refresh access token.

**Request Body:**
```json
{
  "refresh_token": "eyJ..."
}
```

**Response:** Same as login (new token pair)

---

### GET `/auth/me`
Get current user info with wallet and profile.

**Auth:** Required

**Response:**
```json
{
  "id": "uuid",
  "email": "user@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "role": "user",
  "is_active": true,
  "is_verified": false,
  "is_2fa_enabled": false,
  "created_at": "2026-01-01T00:00:00Z",
  "wallet_balance": 50000.0,
  "wallet_currency": "KES",
  "tier": "silver",
  "points_balance": 2500,
  "phone": "+254712345678"
}
```

---

### POST `/auth/change-password`
**Auth:** Required

**Request:** `{ "old_password": "...", "new_password": "..." }`
**Response:** `{ "message": "Password changed successfully" }`

### POST `/auth/forgot-password`
**Auth:** None

**Request:** `{ "email": "user@example.com" }`
**Response:** `{ "message": "If the email exists, a password reset link has been sent." }`

---

### 2FA Endpoints

| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/auth/2fa/setup` | POST | Required | Generate TOTP secret & QR URI |
| `/auth/2fa/verify` | POST | Required | Verify code & enable 2FA (returns backup codes) |
| `/auth/2fa/validate` | POST | None | Exchange temp_token + TOTP code for full tokens |
| `/auth/2fa/disable` | POST | Required | Disable 2FA (requires TOTP code) |
| `/auth/2fa/backup-codes` | POST | Required | Regenerate backup codes |
| `/auth/2fa/recover` | POST | None | Login with backup code |

---

## 2. Users (`/users`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/users/me` | Required | Get current user profile |
| PUT | `/users/me` | Required | Update current user profile |
| GET | `/users` | Admin+ | List all users (paginated) |
| GET | `/users/{id}` | Admin+ | Get user by ID |
| PUT | `/users/{id}/activate` | Admin+ | Activate user |
| PUT | `/users/{id}/deactivate` | Admin+ | Deactivate user |
| GET | `/users/{id}/activity` | Auth | Get activity logs |
| GET | `/users/{id}/profile` | Public | Get user profile |
| DELETE | `/users/{id}` | SuperAdmin | Delete user |

---

## 3. Destinations (`/destinations`)

### GET `/destinations`
List destinations with filtering.

**Auth:** None

**Query Parameters:**
| Param | Type | Description |
|-------|------|-------------|
| skip | int | Offset (default 0) |
| limit | int | Page size (default 20) |
| search | string | Search name/country |
| continent | string | Filter by continent |
| country | string | Filter by country |
| min_price | float | Minimum price |
| max_price | float | Maximum price |
| featured_only | bool | Only featured |
| sort_by | string | Sort field |

**curl:**
```bash
curl "http://localhost:8000/api/v1/destinations?country=Kenya&featured_only=true" \
  -H "Authorization: Bearer $TOKEN"
```

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/destinations/{id}` | None | Get destination details |
| POST | `/destinations` | Admin+ | Create destination |
| PUT | `/destinations/{id}` | Admin+ | Update destination |
| DELETE | `/destinations/{id}` | SuperAdmin | Delete destination |
| POST | `/destinations/{id}/images` | Admin+ | Add image |
| GET | `/destinations/{id}/reviews` | None | Get reviews |
| POST | `/destinations/{id}/reviews` | Required | Add review |

---

## 4. Bookings (`/bookings`)

### POST `/bookings`
Create a new booking.

**Auth:** Required

**Request Body:**
```json
{
  "destination_id": "uuid",
  "booking_type": "trip",
  "start_date": "2026-06-01T00:00:00Z",
  "end_date": "2026-06-07T00:00:00Z",
  "travelers_count": 2,
  "total_amount": 150000,
  "currency": "KES",
  "special_requests": "Vegetarian meals"
}
```

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/bookings` | Required | List user's bookings (paginated, filter by status/type) |
| GET | `/bookings/{id}` | Required | Get booking details |
| PUT | `/bookings/{id}/confirm` | Required | Confirm booking |
| PUT | `/bookings/{id}/cancel` | Required | Cancel (query: reason) |
| PUT | `/bookings/{id}/payment` | Required | Process payment (query: amount, payment_method) |
| GET | `/bookings/{id}/hotel` | Required | Get hotel booking |
| GET | `/bookings/{id}/flight` | Required | Get flight booking |
| GET | `/bookings/{id}/car` | Required | Get car booking |

---

## 5. Wallet (`/wallet`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/wallet` | Required | Get wallet details |
| POST | `/wallet/top-up` | Required | Top-up wallet |
| POST | `/wallet/pay` | Required | Make payment |
| POST | `/wallet/transfer` | Required | Transfer to user |
| GET | `/wallet/history` | Required | Transaction history (paginated) |
| GET | `/wallet/balance` | Required | Get balance |
| PUT | `/wallet/freeze` | Admin | Freeze wallet |
| PUT | `/wallet/unfreeze` | Admin | Unfreeze wallet |

### POST `/wallet/top-up`
```json
{
  "amount": 5000,
  "payment_method": "mpesa",
  "phone_number": "+254712345678"
}
```

---

## 6. Payments (`/payments`)

### M-Pesa

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/payments/mpesa/stk-push` | Required | Initiate STK Push |
| POST | `/payments/mpesa/callback` | None | Webhook callback |
| GET | `/payments/mpesa/status/{checkout_id}` | None | Check status |

### Card

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/payments/card/charge` | Required | Charge card |
| POST | `/payments/card/tokenize` | Required | Tokenize card |
| GET | `/payments/card/saved` | Required | List saved cards |
| DELETE | `/payments/card/{token_id}` | Required | Delete card |

### PayPal

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/payments/paypal/create-order` | Required | Create order |
| POST | `/payments/paypal/capture` | None | Capture order |
| GET | `/payments/paypal/status/{order_id}` | None | Check status |

### Bank Transfer

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/payments/bank/initiate` | Required | Initiate transfer |
| POST | `/payments/bank/confirm` | Staff | Confirm transfer |

### Admin Payment Operations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/payments/admin/initiate` | Staff | Staff-initiated payment |
| POST | `/payments/admin/refund` | Staff | Process refund |
| POST | `/payments/admin/adjust` | Admin+ | Balance adjustment |
| GET | `/payments/admin/transactions` | Staff | List all transactions |
| GET | `/payments/admin/reconciliation` | Finance+ | Reconciliation report |

---

## 7. Savings (`/savings`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/savings` | Required | Create savings goal |
| GET | `/savings` | Required | List goals (paginated) |
| GET | `/savings/{id}` | Required | Get goal details |
| PUT | `/savings/{id}` | Required | Update goal |
| DELETE | `/savings/{id}` | Required | Delete goal |
| POST | `/savings/{id}/deposit` | Required | Deposit (query: amount) |
| POST | `/savings/{id}/withdrawal` | Required | Withdraw (query: amount) |
| GET | `/savings/{id}/transactions` | Required | Goal transactions |
| POST | `/savings/{id}/auto-save/enable` | Required | Enable auto-save |
| POST | `/savings/{id}/auto-save/disable` | Required | Disable auto-save |

---

## 8. Guides (`/guides`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/guides` | None | List guides (filter: search, country, city, languages, verified/featured/available) |
| GET | `/guides/{id}` | None | Get guide details |
| POST | `/guides` | GuideManager+ | Create guide |
| PUT | `/guides/{id}` | GuideManager+ | Update guide |
| DELETE | `/guides/{id}` | SuperAdmin | Delete guide |
| POST | `/guides/{id}/book` | Required | Book guide |
| GET | `/guides/{id}/reviews` | None | Get reviews |
| POST | `/guides/{id}/reviews` | Required | Add review |
| GET | `/guides/{id}/availability` | None | Check availability |

---

## 9. Support (`/support`)

### Tickets

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/support/tickets` | Required | Create ticket |
| GET | `/support/tickets` | Required | List tickets (filter: status, priority, category) |
| GET | `/support/tickets/{id}` | Required | Get ticket |
| PUT | `/support/tickets/{id}` | Staff | Update ticket |
| POST | `/support/tickets/{id}/messages` | Required | Add message |
| GET | `/support/tickets/{id}/messages` | Required | Get messages |

### FAQs

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/support/faqs` | None | List FAQs |
| GET | `/support/faqs/{id}` | None | Get FAQ |
| POST | `/support/faqs` | SupportAgent+ | Create FAQ |

### Live Chat

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/support/chat/my-sessions` | Required | My sessions |
| GET | `/support/chat/sessions` | Staff | All sessions |
| POST | `/support/chat/sessions` | Required | Create session |
| GET | `/support/chat/sessions/{id}` | Required | Get session |
| POST | `/support/chat/sessions/{id}/messages` | Required | Send message |
| GET | `/support/chat/sessions/{id}/messages` | Required | Get messages |
| PUT | `/support/chat/sessions/{id}/accept` | Staff | Accept chat |
| PUT | `/support/chat/sessions/{id}/release` | Staff | Release chat |
| PUT | `/support/chat/sessions/{id}/close` | Required | Close session |

---

## 10. CMS (`/cms`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/cms/pages` | ContentManager+ | Create page |
| GET | `/cms/pages` | None | List pages |
| GET | `/cms/pages/{id}` | None | Get page |
| GET | `/cms/pages/slug/{slug}` | None | Get by slug |
| PUT | `/cms/pages/{id}` | ContentManager+ | Update page |
| DELETE | `/cms/pages/{id}` | SuperAdmin | Delete page |
| POST | `/cms/pages/{id}/sections` | ContentManager+ | Add section |
| PUT | `/cms/sections/{id}` | ContentManager+ | Update section |
| DELETE | `/cms/sections/{id}` | ContentManager+ | Delete section |
| POST | `/cms/media` | Required | Upload media |
| GET | `/cms/media` | None | List media |
| DELETE | `/cms/media/{id}` | Required | Delete media |
| POST | `/cms/themes` | Admin+ | Create theme |
| GET | `/cms/themes` | None | List themes |
| PUT | `/cms/themes/{id}` | Admin+ | Update theme |
| POST | `/cms/themes/{id}/activate` | Admin+ | Activate theme |

---

## 11. Analytics (`/analytics`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/analytics/events` | None | Track event |
| GET | `/analytics/events` | DataAnalyst+ | List events |
| POST | `/analytics/insights` | DataAnalyst+ | Create insight |
| GET | `/analytics/insights` | DataAnalyst+ | List insights |
| GET | `/analytics/insights/{id}` | DataAnalyst+ | Get insight |
| POST | `/analytics/reports` | DataAnalyst+ | Create report |
| GET | `/analytics/reports` | DataAnalyst+ | List reports |
| GET | `/analytics/reports/{id}` | DataAnalyst+ | Get report |
| DELETE | `/analytics/reports/{id}` | SuperAdmin | Delete report |
| GET | `/analytics/dashboard/stats` | Admin+ | Dashboard stats |
| GET | `/analytics/dashboard/trends` | Admin+ | Trend analysis |
| POST | `/analytics/dashboard/export` | Admin+ | Export data |

---

## 12. Admin (`/admin`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/admin/dashboard` | Admin+ | Admin dashboard overview |
| GET | `/admin/users` | Admin+ | List users (filter: role, is_active) |
| PUT | `/admin/users/{id}/role` | SuperAdmin | Change role |
| POST | `/admin/users/{id}/staff` | Admin+ | Create staff profile |
| GET | `/admin/staff` | Admin+ | List staff |
| GET | `/admin/staff/{id}` | Admin+ | Get staff details |
| PUT | `/admin/staff/{id}` | Admin+ | Update staff |
| GET | `/admin/themes` | Admin+ | List themes |
| POST | `/admin/themes/{id}/set-default` | Admin+ | Set default theme |
| GET | `/admin/settings` | Admin+ | Get system settings |
| PUT | `/admin/settings` | SuperAdmin | Update settings |
| GET | `/admin/status` | Admin+ | System status |
| POST | `/admin/maintenance/start` | SuperAdmin | Start maintenance |
| POST | `/admin/maintenance/end` | SuperAdmin | End maintenance |

---

## 13. Rewards (`/rewards`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/rewards/tiers` | Admin+ | Create tier |
| GET | `/rewards/tiers` | None | List tiers |
| GET | `/rewards/tiers/{id}` | None | Get tier |
| PUT | `/rewards/tiers/{id}` | Admin+ | Update tier |
| POST | `/rewards` | Admin+ | Create reward |
| GET | `/rewards` | None | List rewards |
| GET | `/rewards/{id}` | None | Get reward |
| PUT | `/rewards/{id}` | Admin+ | Update reward |
| DELETE | `/rewards/{id}` | SuperAdmin | Delete reward |
| POST | `/rewards/redeem/{id}` | Required | Redeem reward |
| GET | `/rewards/my-rewards` | Required | My rewards |
| GET | `/rewards/balance` | Required | Points balance |
| POST | `/rewards/{id}/use` | Required | Use reward |

---

## 14. AI (`/ai`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/ai/trip-plan` | Required | AI trip planning |
| POST | `/ai/recommendations` | Required | Personalized recommendations |
| POST | `/ai/budget-optimizer` | Required | Budget optimization |
| GET | `/ai/safety-advisor/{destination_id}` | None | Safety advice |
| GET | `/ai/insights/{booking_id}` | Required | Trip insights |
| GET | `/ai/smart-alerts` | Required | AI alerts |
| POST | `/ai/optimize-itinerary` | Required | Optimize itinerary |

---

## 15. Community (`/community`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/community/posts` | Required | Create post |
| GET | `/community/posts` | None | List posts |
| GET | `/community/posts/{id}` | None | Get post |
| PUT | `/community/posts/{id}` | Owner/Staff | Update post |
| DELETE | `/community/posts/{id}` | Owner/Staff | Delete post |
| POST | `/community/posts/{id}/like` | Required | Like post |
| POST | `/community/posts/{id}/flag` | Required | Flag post |
| POST | `/community/posts/{id}/comments` | Required | Add comment |
| GET | `/community/posts/{id}/comments` | None | Get comments |
| PUT | `/community/posts/{id}/approve` | ContentManager+ | Approve post |
| PUT | `/community/posts/{id}/feature` | ContentManager+ | Feature post |

---

## 16. Notifications (`/notifications`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/notifications` | Required | Create notification |
| GET | `/notifications` | Required | List (filter: unread, type) |
| PUT | `/notifications/{id}/read` | Required | Mark read |
| PUT | `/notifications/read-all` | Required | Mark all read |
| DELETE | `/notifications/{id}` | Required | Delete |
| GET | `/notifications/stats` | Required | Stats |
| POST | `/notifications/send-to-user/{id}` | Required | Send to user |
| POST | `/notifications/broadcast` | Required | Broadcast |

---

## 17. Communications (`/communications`)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/communications/preferences` | Required | Get prefs |
| PUT | `/communications/preferences` | Required | Update prefs |
| GET | `/communications/history` | Required | Message history |
| POST | `/communications/admin/send` | Staff | Send message |
| POST | `/communications/admin/broadcast` | Staff | Broadcast |
| GET | `/communications/admin/logs` | Staff | Admin logs |
| GET | `/communications/admin/stats` | Staff | Stats |

---

## 18–27. Enterprise Endpoints

### Travel Buddies (`/buddies`)

| Method | Path | Auth |
|--------|------|------|
| POST | `/buddies` | Required |
| GET | `/buddies` | None |
| GET | `/buddies/my-requests` | Required |
| GET | `/buddies/matches` | Required |
| POST | `/buddies/matches/{id}/accept` | Required |
| POST | `/buddies/matches/{id}/decline` | Required |

### Weather (`/weather`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/weather/destinations/{id}` | None |
| GET | `/weather/destinations/{id}/advisories` | None |

### Gamification (`/gamification`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/gamification/badges` | Required |
| GET | `/gamification/my-stats` | Required |
| GET | `/gamification/leaderboard` | None |

### Group Savings (`/group-savings`)

| Method | Path | Auth |
|--------|------|------|
| POST | `/group-savings` | Required |
| GET | `/group-savings` | Required |
| GET | `/group-savings/{id}` | None |
| POST | `/group-savings/join` | Required |
| POST | `/group-savings/{id}/deposit` | Required |

### Price Alerts (`/price-alerts`)

| Method | Path | Auth |
|--------|------|------|
| POST | `/price-alerts` | Required |
| GET | `/price-alerts` | Required |
| DELETE | `/price-alerts/{id}` | Required |
| GET | `/price-alerts/price-history/{destination_id}` | None |

### Insurance (`/insurance`)

| Method | Path | Auth |
|--------|------|------|
| POST | `/insurance/quote` | None |
| POST | `/insurance/purchase` | Required |
| GET | `/insurance/policies` | Required |

### Carbon (`/carbon`)

| Method | Path | Auth |
|--------|------|------|
| POST | `/carbon/estimate` | None |
| GET | `/carbon/my-footprint` | Required |

### Search (`/search`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/search?q=...&type=...&limit=...` | None |

### Wishlist (`/wishlist`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/wishlist` | Required |
| POST | `/wishlist/{destination_id}` | Required |
| DELETE | `/wishlist/{destination_id}` | Required |
| GET | `/wishlist/count/{destination_id}` | None |

### Currency (`/currency`)

| Method | Path | Auth |
|--------|------|------|
| GET | `/currency/rates?base=KES` | None |
| GET | `/currency/convert?amount=1000&from_currency=KES&to_currency=USD` | None |
| PUT | `/currency/rates` | Finance+ |

---

## WebSocket

### Live Chat

**URL:** `ws://localhost:8000/ws/chat/{session_id}`

**Protocol:**
1. Client connects with session ID
2. Send text messages as plain text
3. Messages broadcast to other clients in same session
4. Connection closes on disconnect

---

## Test Credentials

| Email | Password | Role |
|-------|----------|------|
| admin@travelsaver.com | Admin123! | super_admin |
| john@example.com | Password123! | user |
| jane@example.com | Password123! | user |
| support@travelsaver.com | Support123! | support_agent |
| finance@travelsaver.com | Finance123! | finance_manager |

## Test Payment Details

| Gateway | Test Data |
|---------|-----------|
| M-Pesa | Phone: +254712345678 |
| Card (success) | 4242424242424242 |
| Card (decline) | 4000000000000002 |
| PayPal | test@paypal.com |
| Bank | Any reference |

---

*230+ endpoints documented from TravelSaver V2 codebase — March 2026*
