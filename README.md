# TravelSaver V2 - Enterprise Travel Booking & Wallet Platform

TravelSaver V2 is a modern, enterprise-grade travel booking and digital wallet management platform. The system enables users to discover destinations, book travel accommodations, and manage digital wallet payments across a seamlessly integrated ecosystem.

## Features

- **User Management**: Secure authentication with JWT tokens, user profiles, and email verification
- **Destination Discovery**: Browse, search, and filter travel destinations with detailed information
- **Booking System**: Create, manage, and cancel travel bookings with real-time status tracking
- **Digital Wallet**: Secure wallet management with multiple payment methods and transaction history
- **Admin Dashboard**: Comprehensive admin portal for system management and analytics
- **Real-time Notifications**: WebSocket support for live updates on bookings and wallet transactions
- **Payment Integration**: Support for Stripe, PayPal, and bank transfers
- **Multi-currency Support**: Handle transactions in multiple currencies
- **Rate Limiting**: Built-in protection against abuse
- **Comprehensive API**: RESTful API with full documentation

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────┐
│                    External Traffic (80/443)                │
└────────────────────┬────────────────────────────────────────┘
                     │
        ┌────────────▼────────────┐
        │    Nginx Reverse Proxy   │
        │  - SSL/TLS Termination   │
        │  - Request Routing       │
        │  - Rate Limiting         │
        └────────┬────────┬────────┘
                 │        │
        ┌────────▼────┐   │      ┌──────────────────┐
        │   Backend    │   │      │  Admin Portal    │
        │   (FastAPI)  │   │      │   (React)        │
        │   :8000      │   │      │   :3000          │
        │              │   │      │                  │
        │ - REST API   │   │      └──────────────────┘
        │ - WebSocket  │   │
        │ - Auth       │   │      ┌──────────────────┐
        │ - Business   │   └─────▶│    Website       │
        │   Logic      │          │   (React)        │
        └────┬───┬─────┘          │   :3001          │
             │   │                │                  │
    ┌────────▼─┐ │       ┌────────▼──────────────────┘
    │   Redis  │ │       │
    │  Cache   │ │       │
    │  :6379   │ │       │
    └──────────┘ │       │
                 │       │
        ┌────────▼───────▼──────┐
        │   PostgreSQL Database  │
        │   Persistence Layer    │
        │       :5432            │
        │                        │
        │  - Users              │
        │  - Destinations       │
        │  - Bookings           │
        │  - Wallets            │
        │  - Transactions       │
        └────────────────────────┘
```

## Quick Start

### Prerequisites

- Docker & Docker Compose 2.0+
- Git
- 2GB RAM minimum
- 10GB disk space

### Installation & Running

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/travelsaver-v2.git
   cd travelsaver-v2
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start the application**
   ```bash
   docker-compose up -d
   ```

4. **Initialize database**
   ```bash
   docker-compose exec backend alembic upgrade head
   docker-compose exec backend python -m scripts.seed_data
   ```

5. **Access the application**
   - Website: http://localhost:3001
   - Admin Portal: http://localhost:3000
   - API: http://localhost:8000
   - API Docs: http://localhost:8000/docs

### Demo Credentials

| Role | Email | Password | Notes |
|------|-------|----------|-------|
| User | user@example.com | User123!Pass | Standard user account |
| User | demo@example.com | Demo123!Pass | Demo account with sample bookings |
| Admin | admin@example.com | Admin123!Pass | Administrator account |
| Admin | support@example.com | Support123!Pass | Support staff account |

**Note**: Demo credentials are only available after running seed data script.

## Technology Stack

### Frontend
- **Framework**: React 18+
- **State Management**: Redux or Context API
- **HTTP Client**: Axios
- **Styling**: Tailwind CSS / Material-UI
- **Build Tool**: Vite / Create React App
- **Type Safety**: TypeScript (optional)

### Backend
- **Language**: Python 3.10+
- **Framework**: FastAPI with async/await
- **ORM**: SQLAlchemy 2.0
- **Database**: PostgreSQL 16
- **Cache**: Redis 7
- **Authentication**: JWT (JSON Web Tokens)
- **Validation**: Pydantic v2
- **API Documentation**: Swagger/OpenAPI

### Infrastructure
- **Containerization**: Docker & Docker Compose
- **Reverse Proxy**: Nginx
- **Load Balancing**: Nginx built-in
- **Orchestration**: Docker Compose (dev), Kubernetes-ready (prod)

## Project Structure

```
travelsaver-v2/
├── backend/                          # FastAPI application
│   ├── app/
│   │   ├── main.py                  # Application entry point
│   │   ├── core/
│   │   │   ├── config.py            # Configuration management
│   │   │   ├── security.py          # Authentication & encryption
│   │   │   └── constants.py         # Application constants
│   │   ├── models/                  # Database models
│   │   │   ├── user.py
│   │   │   ├── destination.py
│   │   │   ├── booking.py
│   │   │   ├── wallet.py
│   │   │   └── review.py
│   │   ├── schemas/                 # Pydantic request/response models
│   │   │   ├── user.py
│   │   │   ├── destination.py
│   │   │   ├── booking.py
│   │   │   └── wallet.py
│   │   ├── routes/                  # API endpoints
│   │   │   ├── auth.py
│   │   │   ├── users.py
│   │   │   ├── destinations.py
│   │   │   ├── bookings.py
│   │   │   ├── wallet.py
│   │   │   └── admin.py
│   │   ├── services/                # Business logic
│   │   │   ├── auth_service.py
│   │   │   ├── booking_service.py
│   │   │   ├── wallet_service.py
│   │   │   └── payment_service.py
│   │   ├── db/
│   │   │   ├── base.py              # SQLAlchemy base
│   │   │   ├── session.py           # Database session
│   │   │   └── migrations/          # Alembic migrations
│   │   └── middleware/              # Request/response middleware
│   ├── tests/
│   │   ├── conftest.py              # Pytest fixtures
│   │   ├── test_auth.py
│   │   ├── test_bookings.py
│   │   ├── test_wallet.py
│   │   └── test_destinations.py
│   ├── Dockerfile
│   ├── requirements.txt
│   └── pyproject.toml
│
├── admin-portal/                     # React admin dashboard
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── store/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── index.tsx
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
├── website/                          # React public website
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── store/
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   └── index.tsx
│   ├── Dockerfile
│   ├── package.json
│   └── tsconfig.json
│
├── nginx/
│   └── default.conf                 # Nginx reverse proxy config
│
├── docs/
│   ├── ARCHITECTURE.md              # System architecture
│   ├── DEPLOYMENT.md                # Deployment guide
│   └── API_REFERENCE.md             # API documentation
│
├── docker-compose.yml               # Development stack
├── docker-compose.prod.yml          # Production overrides
├── .env.example                     # Environment template
└── README.md                        # This file
```

## Development Setup

### Install Development Dependencies

```bash
# Backend
cd backend
pip install -r requirements.txt

# Frontend (Admin Portal)
cd admin-portal
npm install

# Frontend (Website)
cd website
npm install
```

### Running Services Individually

```bash
# Backend development server
cd backend
uvicorn app.main:app --reload --port 8000

# Admin Portal
cd admin-portal
npm start

# Website
cd website
npm start
```

### Database Setup

```bash
# Create PostgreSQL database
createdb travelsaver_v2

# Run migrations
alembic upgrade head

# Seed test data
python -m scripts.seed_data
```

## Testing

### Run All Tests

```bash
cd backend
pytest

# With coverage
pytest --cov=app
```

### Run Specific Test Files

```bash
pytest tests/test_auth.py          # Authentication tests
pytest tests/test_bookings.py      # Booking tests
pytest tests/test_wallet.py        # Wallet tests
pytest tests/test_destinations.py  # Destination tests
```

### Run Tests by Category

```bash
pytest -m auth                     # Auth tests only
pytest -m booking                  # Booking tests only
pytest -m wallet                   # Wallet tests only
pytest -m unit                     # Unit tests only
pytest -m integration              # Integration tests only
```

### Generate Coverage Report

```bash
pytest --cov=app --cov-report=html
open htmlcov/index.html
```

## API Documentation

### Accessing API Docs

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc
- **OpenAPI Schema**: http://localhost:8000/openapi.json

### API Endpoints Summary

**Authentication**
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user

**Destinations**
- `GET /api/destinations` - List destinations
- `GET /api/destinations/search` - Search destinations
- `GET /api/destinations/{id}` - Get destination details
- `GET /api/destinations/{id}/reviews` - Get reviews

**Bookings**
- `POST /api/bookings` - Create booking
- `GET /api/bookings` - List user bookings
- `GET /api/bookings/{id}` - Get booking details
- `PUT /api/bookings/{id}` - Update booking
- `DELETE /api/bookings/{id}` - Cancel booking
- `POST /api/bookings/{id}/payment` - Process payment

**Wallet**
- `GET /api/wallet` - Get wallet balance
- `GET /api/wallet/transactions` - Get transaction history
- `POST /api/wallet/topup` - Initiate top-up
- `POST /api/wallet/topup/{id}/confirm` - Confirm top-up
- `GET /api/wallet/topup/{id}/status` - Check top-up status

See [API_REFERENCE.md](docs/API_REFERENCE.md) for complete API documentation.

## Deployment

### Quick Deployment

For complete deployment instructions, see [DEPLOYMENT.md](docs/DEPLOYMENT.md).

```bash
# Using production compose file
docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# With SSL/TLS
# Update nginx/default.conf with your domain and certificates
```

### Environment Variables

Copy `.env.example` to `.env` and update with your values:

```bash
cp .env.example .env
nano .env
```

Key variables to configure:
- `SECRET_KEY` - FastAPI secret key
- `JWT_SECRET_KEY` - JWT signing key
- `DATABASE_URL` - PostgreSQL connection
- `REDIS_URL` - Redis connection
- `CORS_ORIGINS` - Allowed frontend origins
- `STRIPE_API_KEY` - Stripe payment key
- Email and AWS S3 credentials

## System Architecture

See [ARCHITECTURE.md](docs/ARCHITECTURE.md) for detailed information on:
- System components and services
- Technology stack details
- Database schema
- API endpoints
- Authentication flow
- Deployment architecture
- Security considerations
- Scaling strategies

## Contributing

### Development Workflow

1. Create feature branch: `git checkout -b feature/new-feature`
2. Make changes and test: `pytest`
3. Commit changes: `git commit -am 'Add new feature'`
4. Push to repository: `git push origin feature/new-feature`
5. Create Pull Request

### Code Standards

- **Backend**: Follow PEP 8, use type hints
- **Frontend**: Use ESLint and Prettier
- **Commit Messages**: Use conventional commits
- **Testing**: Maintain >80% code coverage

### Pull Request Process

1. Update documentation
2. Add tests for new features
3. Ensure all tests pass
4. Update CHANGELOG
5. Request review from maintainers

## Monitoring & Logging

### View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# With time range
docker-compose logs --since 2024-01-01 --until 2024-01-02
```

### Health Checks

```bash
# Check service health
curl http://localhost/health

# Database health
docker-compose exec db pg_isready -U travelsaver

# Redis health
docker-compose exec redis redis-cli ping
```

### Performance Monitoring

```bash
# Container resource usage
docker stats

# Database query logs
docker-compose logs backend | grep "SELECT\|INSERT\|UPDATE\|DELETE"

# Slow queries
docker-compose exec db psql -U travelsaver -d travelsaver_v2 -c "SELECT * FROM pg_stat_statements;"
```

## Troubleshooting

### Common Issues

**Services won't start**
```bash
# Check logs
docker-compose logs backend

# Rebuild images
docker-compose build --no-cache

# Clear volumes and restart
docker-compose down -v
docker-compose up -d
```

**Database connection errors**
```bash
# Verify database is running
docker-compose ps db

# Reset database
docker-compose exec db dropdb -U travelsaver travelsaver_v2
docker-compose exec db createdb -U travelsaver travelsaver_v2
docker-compose exec backend alembic upgrade head
```

**Redis connection issues**
```bash
# Test connection
docker-compose exec redis redis-cli ping

# Clear cache
docker-compose exec redis redis-cli FLUSHALL
```

**High memory usage**
```bash
# Check memory allocation
docker stats

# Reduce backend workers
WORKERS=2 docker-compose up -d

# Increase swap space
sudo fallocate -l 2G /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

## Performance Optimization

### Backend Optimization
- Connection pooling for database
- Redis caching for frequent queries
- Async/await for I/O operations
- Request rate limiting

### Frontend Optimization
- Code splitting and lazy loading
- Image optimization
- Minification and tree-shaking
- Service workers for offline support

### Database Optimization
- Index frequently queried columns
- Query optimization
- Connection pooling
- Regular vacuum and analyze

## Security Considerations

- Passwords hashed with bcrypt (rounds: 12)
- JWT tokens with expiration
- CORS configured per environment
- SQL injection prevention via ORM
- CSRF protection on state-changing operations
- HTTPS/TLS for production
- Rate limiting on all endpoints
- Input validation with Pydantic

## Backup & Recovery

### Regular Backups

```bash
# Backup database
docker-compose exec -T db pg_dump -U travelsaver travelsaver_v2 | gzip > backup.sql.gz

# Restore from backup
gunzip < backup.sql.gz | docker-compose exec -T db psql -U travelsaver travelsaver_v2
```

### Automated Backups

Set up cron job for daily backups:
```bash
0 2 * * * /path/to/backup-script.sh
```

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support & Contact

- **Documentation**: See `/docs` directory
- **Issue Tracker**: GitHub Issues
- **Email Support**: support@travelsaver.com
- **Bug Reports**: issues@travelsaver.com

## Changelog

### Version 2.0.0 (Current)
- Complete system redesign with microservices architecture
- Added digital wallet functionality
- Implemented real-time notifications via WebSocket
- Enhanced security with JWT and bcrypt
- Comprehensive API documentation
- Full test coverage
- Production-ready Docker setup

### Version 1.0.0
- Initial release with basic booking functionality
- Simple user authentication
- Destination browsing

## Acknowledgments

- FastAPI framework
- React.js team
- PostgreSQL database
- Redis cache
- Nginx server
- Docker containerization
