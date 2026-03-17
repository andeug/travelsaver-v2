# TravelSaver V2 — Deployment Guide

> **Version:** 2.0.0 | **Infrastructure:** Docker Compose | **Database:** PostgreSQL 16

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Docker | 24+ | Container runtime |
| Docker Compose | 2.20+ | Orchestration |
| Git | 2.40+ | Source control |
| Node.js | 20 LTS | Frontend development |
| Python | 3.12+ | Backend development |
| Expo CLI | Latest | Mobile development |

---

## Quick Start (Docker)

```bash
# 1. Clone repository
git clone https://github.com/travelsaver/travelsaver-v2.git
cd travelsaver-v2

# 2. Start all services
docker-compose up -d --build

# 3. Wait for health checks (~30 seconds)
docker-compose ps

# 4. Access applications
# Backend API:    http://localhost:8000
# Admin Portal:   http://localhost:3010
# Website:        http://localhost:3011
# Nginx Proxy:    http://localhost:8880

# 5. Seed data is auto-loaded on first start
# Login: admin@travelsaver.com / Admin123!
```

---

## Environment Variables

### Backend

| Variable | Type | Default | Required | Description |
|----------|------|---------|----------|-------------|
| `DATABASE_URL` | string | - | Yes | PostgreSQL connection (asyncpg) |
| `REDIS_URL` | string | - | Yes | Redis connection URL |
| `SECRET_KEY` | string | - | Yes | App secret key |
| `JWT_SECRET_KEY` | string | - | Yes | JWT signing key |
| `CORS_ORIGINS` | JSON array | `["*"]` | No | Allowed CORS origins |
| `DEBUG` | bool | `false` | No | Debug mode |
| `ENVIRONMENT` | string | `production` | No | Environment name |

### Docker Compose Defaults

```yaml
DATABASE_URL: postgresql+asyncpg://travelsaver:travelsaver@db:5432/travelsaver_v2
REDIS_URL: redis://redis:6379/0
SECRET_KEY: your-secret-key-change-in-production
JWT_SECRET_KEY: your-jwt-secret-change-in-production
```

### Frontend (Build Args)

| Variable | Default | Description |
|----------|---------|-------------|
| `REACT_APP_API_URL` | `http://localhost:8000` | Backend API base URL |

---

## Development Setup

### Backend (Local)

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# Start PostgreSQL and Redis (via Docker)
docker-compose up -d db redis

# Run with auto-reload
DATABASE_URL="postgresql+asyncpg://travelsaver:travelsaver@localhost:5434/travelsaver_v2" \
REDIS_URL="redis://localhost:6381/0" \
SECRET_KEY="dev-secret" \
JWT_SECRET_KEY="dev-jwt-secret" \
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Admin Portal (Local)

```bash
cd admin-portal
npm install
REACT_APP_API_URL=http://localhost:8000 npm run dev
# Available at http://localhost:5173 (Vite default)
```

### Website (Local)

```bash
cd website
npm install
REACT_APP_API_URL=http://localhost:8000 npm run dev
# Available at http://localhost:5174
```

### Mobile App (Local)

```bash
cd mobile
npm install
npx expo start
# Scan QR code with Expo Go app
# Or press 'i' for iOS simulator / 'a' for Android emulator
```

---

## Production Deployment

### Docker Compose (Single Server)

1. **Prepare environment:**
```bash
# Create .env file with production values
cat > .env << 'EOF'
SECRET_KEY=your-production-secret-key-min-32-chars
JWT_SECRET_KEY=your-jwt-production-secret-min-32-chars
CORS_ORIGINS=["https://yourdomain.com","https://admin.yourdomain.com"]
DEBUG=false
ENVIRONMENT=production
EOF
```

2. **SSL with Let's Encrypt:**
```bash
# Install certbot
sudo apt install certbot

# Generate certificate
sudo certbot certonly --standalone -d yourdomain.com -d admin.yourdomain.com

# Copy to nginx/ssl/
cp /etc/letsencrypt/live/yourdomain.com/fullchain.pem nginx/ssl/
cp /etc/letsencrypt/live/yourdomain.com/privkey.pem nginx/ssl/
```

3. **Update nginx config** (`nginx/default.conf`):
```nginx
server {
    listen 80;
    server_name yourdomain.com admin.yourdomain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl;
    server_name yourdomain.com;

    ssl_certificate /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;

    location /api/ {
        proxy_pass http://backend:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    location /ws/ {
        proxy_pass http://backend:8000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
    }

    location / {
        proxy_pass http://website:80;
    }
}

server {
    listen 443 ssl;
    server_name admin.yourdomain.com;

    ssl_certificate /etc/nginx/ssl/fullchain.pem;
    ssl_certificate_key /etc/nginx/ssl/privkey.pem;

    location / {
        proxy_pass http://admin-portal:80;
    }
}
```

4. **Deploy:**
```bash
docker-compose -f docker-compose.yml up -d --build
```

---

### AWS Deployment (ECS/Fargate)

1. **Push images to ECR:**
```bash
aws ecr create-repository --repository-name travelsaver-backend
aws ecr create-repository --repository-name travelsaver-admin
aws ecr create-repository --repository-name travelsaver-website

# Login, tag, push each image
aws ecr get-login-password | docker login --username AWS --password-stdin $ECR_URI
docker build -t travelsaver-backend ./backend
docker tag travelsaver-backend:latest $ECR_URI/travelsaver-backend:latest
docker push $ECR_URI/travelsaver-backend:latest
```

2. **Infrastructure:**
   - **RDS PostgreSQL** — db.t3.medium, Multi-AZ
   - **ElastiCache Redis** — cache.t3.micro
   - **ECS Fargate** — Backend (2 tasks), Admin (1 task), Website (1 task)
   - **ALB** — Application Load Balancer with SSL
   - **S3** — Media uploads
   - **CloudFront** — Static asset CDN

3. **Task Definition** (backend):
```json
{
  "family": "travelsaver-backend",
  "cpu": "512",
  "memory": "1024",
  "containerDefinitions": [{
    "name": "backend",
    "image": "<ecr-uri>/travelsaver-backend:latest",
    "portMappings": [{"containerPort": 8000}],
    "environment": [
      {"name": "DATABASE_URL", "value": "postgresql+asyncpg://..."},
      {"name": "REDIS_URL", "value": "redis://..."}
    ]
  }]
}
```

---

### GCP Deployment (Cloud Run)

```bash
# Build and push
gcloud builds submit --tag gcr.io/$PROJECT_ID/travelsaver-backend ./backend

# Deploy
gcloud run deploy travelsaver-backend \
  --image gcr.io/$PROJECT_ID/travelsaver-backend \
  --platform managed \
  --region africa-south1 \
  --set-env-vars DATABASE_URL=...,REDIS_URL=... \
  --allow-unauthenticated
```

Use **Cloud SQL** for PostgreSQL and **Memorystore** for Redis.

---

### DigitalOcean Deployment

```bash
# Create droplet (Ubuntu 22.04, 4GB RAM)
doctl compute droplet create travelsaver \
  --image ubuntu-22-04-x64 --size s-2vcpu-4gb --region lon1

# SSH in and deploy
ssh root@<droplet-ip>
git clone <repo>
cd travelsaver-v2
docker-compose up -d --build
```

Use **Managed PostgreSQL** and **Managed Redis** for production.

---

## Database Management

### Migrations (Alembic)

```bash
# Initialize (one-time)
cd backend
alembic init alembic

# Generate migration
alembic revision --autogenerate -m "description"

# Apply migrations
alembic upgrade head

# Rollback
alembic downgrade -1
```

### Backup

```bash
# Backup database
docker exec travelsaver_db pg_dump -U travelsaver travelsaver_v2 > backup_$(date +%Y%m%d).sql

# Restore
docker exec -i travelsaver_db psql -U travelsaver travelsaver_v2 < backup_20260317.sql
```

### Reset Data

```bash
# Drop and recreate (development only!)
docker-compose down -v
docker-compose up -d --build
# Seed data auto-loads on startup
```

---

## Monitoring

### Prometheus Metrics

```bash
# Scrape endpoint
curl http://localhost:8000/metrics
```

Metrics available:
- `travelsaver_requests_total{method, endpoint, status}` — Request counter

### Health Check

```bash
curl http://localhost:8000/health
# {"status": "healthy", "service": "travelsaver-v2", "version": "2.0.0"}
```

### Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend

# Last 100 lines
docker-compose logs --tail=100 backend
```

---

## Scaling Considerations

| Component | Current | Recommended at Scale |
|-----------|---------|---------------------|
| Backend | 1 instance | 3+ behind load balancer |
| Database | Single instance | Primary + read replica |
| Connection Pool | Default | pgbouncer (100 connections) |
| Redis | Single instance | Redis Cluster |
| Static Assets | Nginx | CloudFront CDN |
| Media Uploads | Local volume | S3/GCS bucket |
| Background Jobs | Synchronous | Celery + RabbitMQ |
| Search | SQL LIKE | Elasticsearch |

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| Database connection refused | Check if `db` container is healthy: `docker-compose ps` |
| Port already in use | Change ports in docker-compose.yml (5434, 6381, 8000, 3010, 3011) |
| Migrations fail | Reset: `docker-compose down -v && docker-compose up -d` |
| CORS errors | Update `CORS_ORIGINS` in docker-compose.yml |
| 401 on API calls | Token expired; refresh via `/auth/refresh` |
| Redis connection error | Check Redis health: `docker exec travelsaver_redis redis-cli ping` |
| Build fails (frontend) | Clear node_modules: `rm -rf node_modules && npm install` |
| Seed data missing | Check backend logs: `docker-compose logs backend | grep seed` |

---

## Security Hardening (Production)

- [ ] Change all default passwords and secret keys
- [ ] Enable SSL/TLS on all endpoints
- [ ] Set `DEBUG=false` and `ENVIRONMENT=production`
- [ ] Restrict `CORS_ORIGINS` to actual domains
- [ ] Configure firewall (allow only 80, 443)
- [ ] Use Docker secrets or AWS Secrets Manager for credentials
- [ ] Enable database SSL connections
- [ ] Set up log rotation
- [ ] Configure automatic backups (daily)
- [ ] Enable rate limiting at Nginx level
- [ ] Set up monitoring alerts (Prometheus + Grafana)

---

*Deployment guide for TravelSaver V2 — March 2026*
