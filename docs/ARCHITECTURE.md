# TravelSaver V2 - System Architecture

## Overview

TravelSaver V2 is an enterprise-grade travel booking and wallet management platform. The system is built with a modern, scalable microservices-inspired architecture using containerized components that communicate through well-defined APIs.

## System Components

### Core Services

1. **Backend API (FastAPI)**
   - RESTful API service
   - WebSocket support for real-time features
   - Authentication and authorization
   - Business logic processing
   - Database interaction

2. **Admin Portal (React)**
   - Administrative dashboard
   - User management
   - Booking management
   - Analytics and reporting
   - System configuration

3. **Website (React)**
   - Customer-facing booking interface
   - Destination exploration
   - Booking management
   - Wallet operations
   - User profile management

4. **Database (PostgreSQL 16)**
   - Primary data storage
   - ACID compliance
   - Scalable to millions of records
   - Connection pooling ready

5. **Cache Layer (Redis 7)**
   - Session management
   - Real-time data caching
   - Rate limiting
   - Queue management

6. **Reverse Proxy (Nginx)**
   - Request routing
   - Load balancing
   - SSL/TLS termination
   - Rate limiting
   - Static asset serving

## Technology Stack

### Backend
- **Framework**: FastAPI (Python 3.10+)
- **ORM**: SQLAlchemy 2.0
- **Authentication**: JWT (JSON Web Tokens)
- **Async**: asyncio with uvicorn
- **Validation**: Pydantic v2
- **Testing**: pytest with pytest-asyncio

### Frontend
- **Library**: React 18+
- **State Management**: Redux or Context API
- **HTTP Client**: Axios
- **Styling**: Tailwind CSS or Material-UI
- **Build Tool**: Vite or Create React App

### Infrastructure
- **Containerization**: Docker & Docker Compose
- **Orchestration**: Docker Compose (development), Kubernetes-ready
- **Reverse Proxy**: Nginx
- **Load Balancing**: Nginx built-in

## Database Schema Overview

### Core Tables

#### users
- `id`: UUID primary key
- `email`: Unique email address
- `password_hash`: Hashed password
- `first_name`: User's first name
- `last_name`: User's last name
- `phone`: Contact number
- `profile_picture`: Avatar URL
- `is_active`: Account status
- `is_email_verified`: Email verification flag
- `created_at`: Account creation timestamp
- `updated_at`: Last update timestamp

#### destinations
- `id`: UUID primary key
- `name`: Destination name
- `slug`: URL-friendly identifier
- `description`: Destination description
- `location`: Geographic location
- `latitude`: GPS latitude
- `longitude`: GPS longitude
- `country`: Country code
- `category`: Destination type (beach, mountain, city, etc.)
- `rating`: Average user rating
- `image_url`: Primary image
- `created_at`: Creation timestamp

#### bookings
- `id`: UUID primary key
- `user_id`: Foreign key to users
- `destination_id`: Foreign key to destinations
- `check_in`: Check-in date
- `check_out`: Check-out date
- `status`: PENDING, CONFIRMED, CANCELLED, COMPLETED
- `total_price`: Final booking price
- `currency`: Currency code (USD, EUR, etc.)
- `payment_method`: WALLET, CREDIT_CARD, BANK_TRANSFER
- `notes`: Special requests or notes
- `created_at`: Booking creation timestamp
- `updated_at`: Last update timestamp

#### wallets
- `id`: UUID primary key
- `user_id`: Foreign key to users (unique)
- `balance`: Current wallet balance
- `currency`: Wallet currency (default USD)
- `created_at`: Wallet creation timestamp
- `updated_at`: Last update timestamp

#### wallet_transactions
- `id`: UUID primary key
- `wallet_id`: Foreign key to wallets
- `type`: TOPUP, PAYMENT, REFUND, BONUS
- `amount`: Transaction amount
- `balance_before`: Balance before transaction
- `balance_after`: Balance after transaction
- `description`: Transaction description
- `reference_id`: Related booking or refund ID
- `created_at`: Transaction timestamp

#### wallet_topups
- `id`: UUID primary key
- `wallet_id`: Foreign key to wallets
- `user_id`: Foreign key to users
- `amount`: Topup amount
- `currency`: Currency code
- `payment_status`: PENDING, COMPLETED, FAILED
- `payment_method`: STRIPE, PAYPAL, BANK_TRANSFER
- `payment_id`: Third-party payment ID
- `created_at`: Creation timestamp
- `completed_at`: Completion timestamp

#### reviews
- `id`: UUID primary key
- `booking_id`: Foreign key to bookings
- `user_id`: Foreign key to users
- `destination_id`: Foreign key to destinations
- `rating`: 1-5 star rating
- `title`: Review title
- `content`: Review text
- `helpful_count`: Helpful votes
- `created_at`: Creation timestamp
- `updated_at`: Last update timestamp

## API Endpoints Summary

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh JWT token
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user

### Users
- `GET /api/users/{user_id}` - Get user profile
- `PUT /api/users/{user_id}` - Update user profile
- `DELETE /api/users/{user_id}` - Delete user account

### Destinations
- `GET /api/destinations` - List all destinations (paginated)
- `GET /api/destinations/search` - Search destinations
- `GET /api/destinations/{destination_id}` - Get destination details
- `GET /api/destinations/{destination_id}/reviews` - Get destination reviews

### Bookings
- `POST /api/bookings` - Create booking
- `GET /api/bookings` - List user bookings
- `GET /api/bookings/{booking_id}` - Get booking details
- `PUT /api/bookings/{booking_id}` - Update booking
- `DELETE /api/bookings/{booking_id}` - Cancel booking
- `POST /api/bookings/{booking_id}/payment` - Process payment

### Wallet
- `GET /api/wallet` - Get wallet balance
- `GET /api/wallet/transactions` - Get transaction history
- `POST /api/wallet/topup` - Initiate wallet topup
- `POST /api/wallet/topup/{topup_id}/confirm` - Confirm topup
- `GET /api/wallet/topup/{topup_id}/status` - Check topup status

### Admin
- `GET /api/admin/users` - List all users
- `GET /api/admin/bookings` - List all bookings
- `GET /api/admin/analytics` - Get system analytics
- `GET /api/admin/transactions` - Get payment transactions

## Authentication Flow

### User Registration
1. User submits registration form with email and password
2. Backend validates input and checks email uniqueness
3. Password is hashed using bcrypt
4. User record is created in database
5. Verification email is sent
6. User is redirected to email verification page

### User Login
1. User submits email and password
2. Backend validates credentials
3. JWT token pair is generated (access + refresh)
4. Tokens are returned to frontend
5. Access token stored in memory or secure cookie
6. Refresh token stored securely (httpOnly cookie)

### Token Refresh
1. Access token expires after configured duration (typically 24 hours)
2. Frontend uses refresh token to obtain new access token
3. Backend validates refresh token and issues new access token
4. User session continues without re-login

### API Request Authentication
1. Frontend includes access token in Authorization header
2. Backend middleware validates token signature and expiration
3. Token payload is decoded to extract user information
4. Request is processed with authenticated user context
5. Invalid or expired tokens return 401 Unauthorized

## Deployment Architecture

### Development Environment
- All services run in Docker containers
- Single-host Docker Compose deployment
- Services communicate over internal bridge network
- Volumes mounted for live code reloading
- Exposed ports for direct access

### Production Environment
- Services run on Kubernetes cluster (recommended) or Docker Swarm
- Horizontal scaling with load balancer
- Database with connection pooling and replication
- Redis cluster for high availability
- Nginx reverse proxy with SSL/TLS
- Separate CI/CD pipeline for deployments
- Monitoring and logging infrastructure

### Network Architecture
- All services on isolated Docker network
- Nginx as entry point from external traffic
- Backend communicates with database and Redis
- Frontend services receive API traffic through Nginx
- WebSocket connections routed through Nginx

## Security Considerations

### Authentication
- Passwords hashed with bcrypt (rounds: 12)
- JWT tokens with HS256 algorithm
- Refresh token rotation on each refresh
- Token expiration enforced

### Data Protection
- Database credentials managed through environment variables
- Secrets never hardcoded or committed
- Database encryption at rest (recommended for production)
- HTTPS/TLS for all external traffic

### API Security
- CORS configured for allowed origins
- Rate limiting on all endpoints
- Input validation using Pydantic models
- SQL injection prevention through ORM
- CSRF protection on state-changing operations

### Infrastructure
- Network isolation using Docker networks
- Non-root user in container images
- Read-only filesystems where possible
- Security headers in Nginx configuration

## Scaling Considerations

### Horizontal Scaling
- Backend API is stateless (JWT-based auth)
- Load balancer distributes traffic
- Multiple backend instances supported
- Session data stored in Redis cluster

### Vertical Scaling
- Container resource limits configurable
- Database connection pooling
- Caching layer for frequent queries
- Async operations for long-running tasks

### Database Optimization
- Connection pooling for concurrent requests
- Query optimization and indexing
- Read replicas for heavy read operations
- Archive old data to separate storage

## Monitoring and Observability

### Logging
- Application logs to stdout/stderr
- Docker log drivers for centralization
- Structured logging with timestamps
- Log levels: INFO, WARNING, ERROR, DEBUG

### Metrics
- Request/response times
- Error rates and types
- Database query performance
- Cache hit/miss ratios
- Resource utilization

### Health Checks
- Service health endpoints
- Database connectivity validation
- Redis connectivity check
- API endpoint availability

## Disaster Recovery

### Backup Strategy
- Database daily backups
- Automated backup verification
- Off-site backup storage
- Point-in-time recovery capability

### High Availability
- Database replication
- Redis persistence
- Service restart policies
- Load balancer failover
