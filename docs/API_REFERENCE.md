# TravelSaver V2 - API Reference

## Base URL

```
Development: http://localhost:8000/api
Production: https://api.yourdomain.com/api
```

## Authentication

All protected endpoints require the `Authorization` header with a JWT token:

```
Authorization: Bearer <your-jwt-token>
```

### Token Format
- Access Token: Valid for 24 hours
- Refresh Token: Valid for 7 days
- Algorithm: HS256
- Payload: User ID, email, role, expiration time

## Response Format

All responses follow standard JSON format:

### Success Response
```json
{
  "success": true,
  "data": { /* response data */ },
  "message": "Operation successful"
}
```

### Error Response
```json
{
  "success": false,
  "error": "ERROR_CODE",
  "message": "Human readable error message",
  "details": { /* additional details */ }
}
```

## HTTP Status Codes

| Code | Meaning |
|------|---------|
| 200 | OK - Request successful |
| 201 | Created - Resource created |
| 204 | No Content - Successful with no response body |
| 400 | Bad Request - Invalid input |
| 401 | Unauthorized - Missing/invalid token |
| 403 | Forbidden - Insufficient permissions |
| 404 | Not Found - Resource not found |
| 409 | Conflict - Resource already exists |
| 422 | Unprocessable Entity - Validation failed |
| 429 | Too Many Requests - Rate limit exceeded |
| 500 | Internal Server Error |
| 503 | Service Unavailable |

## Rate Limiting

API endpoints have rate limits:
- General endpoints: 30 requests per minute per IP
- Authentication endpoints: 5 requests per minute per IP
- WebSocket connections: 100 frames per second

Rate limit headers included in response:
```
X-RateLimit-Limit: 30
X-RateLimit-Remaining: 29
X-RateLimit-Reset: 1642598400
```

---

## Authentication Endpoints

### Register User

Create a new user account.

**Endpoint**: `POST /auth/register`

**Authentication**: Not required

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123!",
  "first_name": "John",
  "last_name": "Doe",
  "phone": "+1234567890"
}
```

**Response** (201):
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+1234567890",
    "is_email_verified": false,
    "created_at": "2024-01-15T10:30:00Z"
  },
  "message": "User registered successfully. Please verify your email."
}
```

**Errors**:
- `INVALID_EMAIL` - Email format invalid
- `EMAIL_ALREADY_EXISTS` - Email already registered
- `WEAK_PASSWORD` - Password doesn't meet requirements
- `VALIDATION_ERROR` - Missing or invalid fields

---

### Login

Authenticate user and obtain tokens.

**Endpoint**: `POST /auth/login`

**Authentication**: Not required

**Request Body**:
```json
{
  "email": "user@example.com",
  "password": "SecurePassword123!"
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "Bearer",
    "expires_in": 86400,
    "user": {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "email": "user@example.com",
      "first_name": "John",
      "last_name": "Doe"
    }
  }
}
```

**Errors**:
- `INVALID_CREDENTIALS` - Email or password incorrect
- `ACCOUNT_INACTIVE` - Account disabled
- `EMAIL_NOT_VERIFIED` - Email not verified

---

### Refresh Token

Obtain new access token using refresh token.

**Endpoint**: `POST /auth/refresh`

**Authentication**: Not required

**Request Body**:
```json
{
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "token_type": "Bearer",
    "expires_in": 86400
  }
}
```

**Errors**:
- `INVALID_TOKEN` - Token invalid or expired
- `TOKEN_EXPIRED` - Refresh token expired

---

### Logout

Invalidate user session.

**Endpoint**: `POST /auth/logout`

**Authentication**: Required

**Response** (200):
```json
{
  "success": true,
  "message": "Logged out successfully"
}
```

---

### Get Current User

Retrieve authenticated user information.

**Endpoint**: `GET /auth/me`

**Authentication**: Required

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+1234567890",
    "profile_picture": "https://s3.amazonaws.com/profiles/user-id.jpg",
    "is_email_verified": true,
    "created_at": "2024-01-15T10:30:00Z"
  }
}
```

---

## User Endpoints

### Get User Profile

Retrieve user profile information.

**Endpoint**: `GET /users/{user_id}`

**Authentication**: Required

**Parameters**:
- `user_id` (path, required): User UUID

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "email": "user@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+1234567890",
    "profile_picture": "https://s3.amazonaws.com/profiles/user-id.jpg",
    "is_email_verified": true,
    "created_at": "2024-01-15T10:30:00Z"
  }
}
```

---

### Update User Profile

Update user information.

**Endpoint**: `PUT /users/{user_id}`

**Authentication**: Required

**Parameters**:
- `user_id` (path, required): User UUID

**Request Body** (all fields optional):
```json
{
  "first_name": "John",
  "last_name": "Doe",
  "phone": "+1234567890",
  "profile_picture": "data:image/jpeg;base64,/9j/4AAQSkZJRg..."
}
```

**Response** (200):
```json
{
  "success": true,
  "data": { /* updated user object */ },
  "message": "Profile updated successfully"
}
```

---

### Delete User Account

Permanently delete user account and associated data.

**Endpoint**: `DELETE /users/{user_id}`

**Authentication**: Required

**Parameters**:
- `user_id` (path, required): User UUID

**Response** (204): No content

**Errors**:
- `ACCOUNT_HAS_ACTIVE_BOOKINGS` - Active bookings must be cancelled first

---

## Destination Endpoints

### List Destinations

Retrieve paginated list of destinations.

**Endpoint**: `GET /destinations`

**Authentication**: Not required

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 20): Items per page
- `sort_by` (optional, default: "rating"): Sort field (name, rating, created_at)
- `sort_order` (optional, default: "desc"): Sort order (asc, desc)
- `category` (optional): Filter by category

**Response** (200):
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "name": "Paris, France",
        "slug": "paris-france",
        "description": "The City of Light",
        "location": "Paris, France",
        "latitude": 48.8566,
        "longitude": 2.3522,
        "country": "FR",
        "category": "city",
        "rating": 4.8,
        "image_url": "https://s3.amazonaws.com/destinations/paris.jpg",
        "created_at": "2024-01-01T00:00:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 150,
      "pages": 8
    }
  }
}
```

---

### Search Destinations

Search destinations by name, location, or category.

**Endpoint**: `GET /destinations/search`

**Authentication**: Not required

**Query Parameters**:
- `q` (required): Search query
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 20): Items per page

**Response** (200): Same as List Destinations

**Example**:
```
GET /destinations/search?q=beach&limit=10
```

---

### Get Destination Details

Retrieve full details of a specific destination.

**Endpoint**: `GET /destinations/{destination_id}`

**Authentication**: Not required

**Parameters**:
- `destination_id` (path, required): Destination UUID

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "660e8400-e29b-41d4-a716-446655440001",
    "name": "Paris, France",
    "slug": "paris-france",
    "description": "The City of Light",
    "location": "Paris, France",
    "latitude": 48.8566,
    "longitude": 2.3522,
    "country": "FR",
    "category": "city",
    "rating": 4.8,
    "image_url": "https://s3.amazonaws.com/destinations/paris.jpg",
    "gallery": [
      "https://s3.amazonaws.com/destinations/paris-1.jpg",
      "https://s3.amazonaws.com/destinations/paris-2.jpg"
    ],
    "attractions": [
      {
        "name": "Eiffel Tower",
        "description": "Iconic iron lattice tower",
        "category": "landmark"
      }
    ],
    "average_rating": 4.8,
    "review_count": 1250,
    "created_at": "2024-01-01T00:00:00Z"
  }
}
```

---

### Get Destination Reviews

Retrieve reviews for a destination.

**Endpoint**: `GET /destinations/{destination_id}/reviews`

**Authentication**: Not required

**Parameters**:
- `destination_id` (path, required): Destination UUID

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 10): Items per page
- `sort_by` (optional, default: "recent"): Sort order

**Response** (200):
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "770e8400-e29b-41d4-a716-446655440002",
        "user": {
          "id": "550e8400-e29b-41d4-a716-446655440000",
          "first_name": "Jane",
          "last_name": "Smith"
        },
        "rating": 5,
        "title": "Amazing experience!",
        "content": "Had the best trip of my life...",
        "helpful_count": 42,
        "created_at": "2024-01-10T14:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 10,
      "total": 1250,
      "pages": 125
    }
  }
}
```

---

## Booking Endpoints

### Create Booking

Create a new travel booking.

**Endpoint**: `POST /bookings`

**Authentication**: Required

**Request Body**:
```json
{
  "destination_id": "660e8400-e29b-41d4-a716-446655440001",
  "check_in": "2024-06-01",
  "check_out": "2024-06-07",
  "guests": 2,
  "notes": "Late arrival expected"
}
```

**Response** (201):
```json
{
  "success": true,
  "data": {
    "id": "880e8400-e29b-41d4-a716-446655440003",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "destination_id": "660e8400-e29b-41d4-a716-446655440001",
    "check_in": "2024-06-01",
    "check_out": "2024-06-07",
    "guests": 2,
    "total_price": 1500.00,
    "currency": "USD",
    "status": "PENDING",
    "payment_method": null,
    "notes": "Late arrival expected",
    "created_at": "2024-01-15T10:45:00Z"
  },
  "message": "Booking created. Please proceed to payment."
}
```

**Errors**:
- `INVALID_DATES` - Check-out before check-in
- `DESTINATION_NOT_FOUND` - Destination doesn't exist
- `UNAVAILABLE_DATES` - Dates already booked

---

### List User Bookings

Retrieve all bookings for the authenticated user.

**Endpoint**: `GET /bookings`

**Authentication**: Required

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 20): Items per page
- `status` (optional): Filter by status (PENDING, CONFIRMED, CANCELLED, COMPLETED)

**Response** (200):
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "880e8400-e29b-41d4-a716-446655440003",
        "destination": {
          "id": "660e8400-e29b-41d4-a716-446655440001",
          "name": "Paris, France"
        },
        "check_in": "2024-06-01",
        "check_out": "2024-06-07",
        "total_price": 1500.00,
        "currency": "USD",
        "status": "CONFIRMED",
        "created_at": "2024-01-15T10:45:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 5,
      "pages": 1
    }
  }
}
```

---

### Get Booking Details

Retrieve full details of a specific booking.

**Endpoint**: `GET /bookings/{booking_id}`

**Authentication**: Required

**Parameters**:
- `booking_id` (path, required): Booking UUID

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "880e8400-e29b-41d4-a716-446655440003",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "destination": {
      "id": "660e8400-e29b-41d4-a716-446655440001",
      "name": "Paris, France",
      "location": "Paris, France"
    },
    "check_in": "2024-06-01",
    "check_out": "2024-06-07",
    "guests": 2,
    "total_price": 1500.00,
    "currency": "USD",
    "status": "CONFIRMED",
    "payment_method": "WALLET",
    "notes": "Late arrival expected",
    "confirmation_number": "TS-2024-001234",
    "created_at": "2024-01-15T10:45:00Z",
    "updated_at": "2024-01-15T11:00:00Z"
  }
}
```

---

### Update Booking

Modify an existing booking (before confirmation).

**Endpoint**: `PUT /bookings/{booking_id}`

**Authentication**: Required

**Parameters**:
- `booking_id` (path, required): Booking UUID

**Request Body** (partial update allowed):
```json
{
  "check_in": "2024-06-02",
  "check_out": "2024-06-08",
  "notes": "Updated notes"
}
```

**Response** (200): Updated booking object

**Errors**:
- `BOOKING_NOT_FOUND` - Booking doesn't exist
- `BOOKING_IMMUTABLE` - Booking status doesn't allow updates
- `UNAUTHORIZED` - User doesn't own booking

---

### Cancel Booking

Cancel an existing booking.

**Endpoint**: `DELETE /bookings/{booking_id}`

**Authentication**: Required

**Parameters**:
- `booking_id` (path, required): Booking UUID

**Request Body** (optional):
```json
{
  "reason": "Change of plans"
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "880e8400-e29b-41d4-a716-446655440003",
    "status": "CANCELLED",
    "refund_amount": 1500.00,
    "refund_policy": "FULL_REFUND",
    "refund_status": "PROCESSING"
  },
  "message": "Booking cancelled. Refund will be processed."
}
```

**Errors**:
- `BOOKING_NOT_CANCELLABLE` - Booking status doesn't allow cancellation
- `CANCELLATION_PERIOD_EXPIRED` - Non-refundable period passed

---

### Process Booking Payment

Pay for a pending booking.

**Endpoint**: `POST /bookings/{booking_id}/payment`

**Authentication**: Required

**Parameters**:
- `booking_id` (path, required): Booking UUID

**Request Body**:
```json
{
  "payment_method": "WALLET",
  "amount": 1500.00,
  "payment_details": {
    "transaction_id": "stripe_pi_1234567890"
  }
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "880e8400-e29b-41d4-a716-446655440003",
    "status": "CONFIRMED",
    "payment_method": "WALLET",
    "paid_at": "2024-01-15T11:00:00Z",
    "confirmation_number": "TS-2024-001234"
  },
  "message": "Payment processed successfully"
}
```

**Errors**:
- `INSUFFICIENT_WALLET_BALANCE` - Not enough wallet funds
- `PAYMENT_FAILED` - Payment processing failed
- `INVALID_PAYMENT_METHOD` - Unsupported payment method

---

## Wallet Endpoints

### Get Wallet Balance

Retrieve wallet information and current balance.

**Endpoint**: `GET /wallet`

**Authentication**: Required

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "990e8400-e29b-41d4-a716-446655440004",
    "user_id": "550e8400-e29b-41d4-a716-446655440000",
    "balance": 2500.50,
    "currency": "USD",
    "created_at": "2024-01-01T00:00:00Z",
    "updated_at": "2024-01-15T10:30:00Z"
  }
}
```

---

### Get Transaction History

Retrieve wallet transaction history.

**Endpoint**: `GET /wallet/transactions`

**Authentication**: Required

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 20): Items per page
- `type` (optional): Filter by type (TOPUP, PAYMENT, REFUND, BONUS)
- `start_date` (optional): ISO date filter
- `end_date` (optional): ISO date filter

**Response** (200):
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "aa0e8400-e29b-41d4-a716-446655440005",
        "type": "PAYMENT",
        "amount": 1500.00,
        "balance_before": 4000.50,
        "balance_after": 2500.50,
        "description": "Booking payment for Paris trip",
        "reference_id": "880e8400-e29b-41d4-a716-446655440003",
        "created_at": "2024-01-15T11:00:00Z"
      },
      {
        "id": "bb0e8400-e29b-41d4-a716-446655440006",
        "type": "TOPUP",
        "amount": 1000.00,
        "balance_before": 1500.50,
        "balance_after": 2500.50,
        "description": "Wallet top-up",
        "reference_id": "cc0e8400-e29b-41d4-a716-446655440007",
        "created_at": "2024-01-10T14:30:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 25,
      "pages": 2
    }
  }
}
```

---

### Initiate Wallet Top-up

Start wallet top-up process.

**Endpoint**: `POST /wallet/topup`

**Authentication**: Required

**Request Body**:
```json
{
  "amount": 500.00,
  "currency": "USD",
  "payment_method": "STRIPE"
}
```

**Response** (201):
```json
{
  "success": true,
  "data": {
    "id": "cc0e8400-e29b-41d4-a716-446655440007",
    "wallet_id": "990e8400-e29b-41d4-a716-446655440004",
    "amount": 500.00,
    "currency": "USD",
    "payment_method": "STRIPE",
    "payment_status": "PENDING",
    "payment_url": "https://checkout.stripe.com/pay/cs_test_...",
    "created_at": "2024-01-15T12:00:00Z"
  },
  "message": "Top-up initiated. Please complete payment."
}
```

---

### Confirm Wallet Top-up

Confirm and complete wallet top-up.

**Endpoint**: `POST /wallet/topup/{topup_id}/confirm`

**Authentication**: Required

**Parameters**:
- `topup_id` (path, required): Top-up UUID

**Request Body**:
```json
{
  "payment_id": "stripe_pi_1234567890"
}
```

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "cc0e8400-e29b-41d4-a716-446655440007",
    "payment_status": "COMPLETED",
    "wallet_balance": 2500.50,
    "completed_at": "2024-01-15T12:05:00Z"
  },
  "message": "Top-up completed successfully"
}
```

---

### Check Top-up Status

Get status of a wallet top-up.

**Endpoint**: `GET /wallet/topup/{topup_id}/status`

**Authentication**: Required

**Parameters**:
- `topup_id` (path, required): Top-up UUID

**Response** (200):
```json
{
  "success": true,
  "data": {
    "id": "cc0e8400-e29b-41d4-a716-446655440007",
    "amount": 500.00,
    "payment_status": "COMPLETED",
    "payment_method": "STRIPE",
    "created_at": "2024-01-15T12:00:00Z",
    "completed_at": "2024-01-15T12:05:00Z"
  }
}
```

---

## Admin Endpoints

### List All Users

Retrieve all users (admin only).

**Endpoint**: `GET /admin/users`

**Authentication**: Required (admin role)

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 50): Items per page
- `search` (optional): Search by email or name

**Response** (200): Paginated user list

---

### List All Bookings

Retrieve all bookings (admin only).

**Endpoint**: `GET /admin/bookings`

**Authentication**: Required (admin role)

**Query Parameters**:
- `page` (optional, default: 1): Page number
- `limit` (optional, default: 50): Items per page
- `status` (optional): Filter by status

**Response** (200): Paginated booking list

---

### Get System Analytics

Retrieve system analytics and metrics (admin only).

**Endpoint**: `GET /admin/analytics`

**Authentication**: Required (admin role)

**Query Parameters**:
- `period` (optional, default: "month"): month, quarter, year

**Response** (200):
```json
{
  "success": true,
  "data": {
    "total_users": 5420,
    "total_bookings": 12850,
    "total_revenue": 2450000.00,
    "active_bookings": 250,
    "average_booking_value": 190.50,
    "top_destinations": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "name": "Paris, France",
        "booking_count": 850
      }
    ]
  }
}
```

---

## WebSocket Endpoints

WebSocket connections available at `ws://localhost:8000/ws/`

### Real-time Notifications

Connect to receive real-time booking and wallet updates.

**Endpoint**: `ws://localhost:8000/ws/notifications`

**Authentication**: Requires valid JWT token in query parameter

```javascript
// Connect with token
const ws = new WebSocket(`ws://localhost:8000/ws/notifications?token=${accessToken}`);

// Listen for messages
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  console.log(data);
};
```

**Message Types**:
- `booking_created`: New booking created
- `booking_confirmed`: Booking confirmed
- `booking_cancelled`: Booking cancelled
- `payment_received`: Payment processed
- `wallet_topped_up`: Wallet balance updated
- `message`: Custom message

---

## Error Codes Reference

| Code | Description |
|------|-------------|
| `VALIDATION_ERROR` | Input validation failed |
| `UNAUTHORIZED` | Authentication required |
| `FORBIDDEN` | Insufficient permissions |
| `NOT_FOUND` | Resource not found |
| `CONFLICT` | Resource already exists |
| `RATE_LIMITED` | Too many requests |
| `INTERNAL_ERROR` | Server error |
| `INVALID_CREDENTIALS` | Login failed |
| `INVALID_TOKEN` | Token invalid or expired |
| `EMAIL_ALREADY_EXISTS` | Email already in use |
| `WEAK_PASSWORD` | Password doesn't meet requirements |
| `ACCOUNT_INACTIVE` | Account disabled |
| `EMAIL_NOT_VERIFIED` | Email not verified |
| `DESTINATION_NOT_FOUND` | Destination doesn't exist |
| `BOOKING_NOT_FOUND` | Booking doesn't exist |
| `INSUFFICIENT_WALLET_BALANCE` | Not enough funds |
| `PAYMENT_FAILED` | Payment processing failed |

---

## Rate Limiting Examples

```bash
# Make request
curl -H "Authorization: Bearer YOUR_TOKEN" \
  https://api.yourdomain.com/api/bookings

# Check rate limit headers
# X-RateLimit-Limit: 30
# X-RateLimit-Remaining: 29
# X-RateLimit-Reset: 1642598400

# If rate limited (429 response)
# Wait until reset timestamp, then retry
```

---

## Pagination

All list endpoints support pagination:

```json
{
  "success": true,
  "data": {
    "items": [ /* array of items */ ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 150,
      "pages": 8
    }
  }
}
```

**Default pagination**: 20 items per page
**Maximum limit**: 100 items per page

---

## Testing API Endpoints

### Using cURL

```bash
# Register
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"SecurePass123!","first_name":"Test","last_name":"User"}'

# Login
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"SecurePass123!"}'

# Get bookings (authenticated)
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  http://localhost:8000/api/bookings
```

### Using Postman

1. Import collection from `https://api.yourdomain.com/api/openapi.json`
2. Configure environment variables (base_url, token)
3. Execute requests from collection

### Using Python

```python
import httpx

client = httpx.Client(base_url="http://localhost:8000/api")

# Login
response = client.post("/auth/login", json={
    "email": "test@example.com",
    "password": "SecurePass123!"
})
token = response.json()["data"]["access_token"]

# Make authenticated request
headers = {"Authorization": f"Bearer {token}"}
response = client.get("/bookings", headers=headers)
print(response.json())
```

---

## API Documentation UI

- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`
- OpenAPI schema: `http://localhost:8000/openapi.json`
