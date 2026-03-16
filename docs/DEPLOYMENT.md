# TravelSaver V2 - Deployment Guide

## Prerequisites

### System Requirements
- Docker Engine 20.10+
- Docker Compose 2.0+
- Git
- 2GB RAM minimum
- 10GB disk space minimum

### Development Machine Setup
```bash
# macOS with Homebrew
brew install docker docker-compose git

# Ubuntu/Debian
sudo apt-get update
sudo apt-get install docker.io docker-compose git
sudo usermod -aG docker $USER

# Windows
# Download Docker Desktop from https://www.docker.com/products/docker-desktop
```

### Environment Variables
Copy `.env.example` to `.env` and update with your values:
```bash
cp .env.example .env
```

Essential variables to update:
- `SECRET_KEY`: Generate with `openssl rand -hex 32`
- `JWT_SECRET_KEY`: Generate with `openssl rand -hex 32`
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_URL`: Redis connection string
- `CORS_ORIGINS`: Comma-separated list of allowed origins

## Quick Start (Development)

### 1. Clone Repository
```bash
git clone https://github.com/yourusername/travelsaver-v2.git
cd travelsaver-v2
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your settings
nano .env
```

### 3. Start Services
```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f backend
docker-compose logs -f db
```

### 4. Initialize Database
```bash
# Run migrations
docker-compose exec backend alembic upgrade head

# Seed test data (optional)
docker-compose exec backend python -m scripts.seed_data
```

### 5. Access Services
- Website: http://localhost:3001
- Admin Portal: http://localhost:3000
- API: http://localhost:8000
- API Docs: http://localhost:8000/docs

### 6. Stop Services
```bash
docker-compose down

# With volume cleanup
docker-compose down -v
```

## Production Deployment

### 1. Server Setup

#### Infrastructure
- Linux server (Ubuntu 22.04 LTS recommended)
- Minimum 4GB RAM, 2 CPU cores
- 50GB SSD storage
- Open ports: 80 (HTTP), 443 (HTTPS)

#### System Configuration
```bash
# Update system
sudo apt-get update && sudo apt-get upgrade -y

# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Install Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/download/v2.20.0/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose

# Create application user
sudo useradd -m -s /bin/bash travelsaver
sudo usermod -aG docker travelsaver
```

### 2. Deployment Preparation

#### Clone Repository
```bash
sudo -u travelsaver git clone https://github.com/yourusername/travelsaver-v2.git /home/travelsaver/app
cd /home/travelsaver/app
```

#### Configure Production Environment
```bash
# Create production .env
sudo -u travelsaver cp .env.example .env
sudo -u travelsaver nano .env
```

Production `.env` essential variables:
```
ENVIRONMENT=production
DEBUG=false
SECRET_KEY=<generate-secure-key>
JWT_SECRET_KEY=<generate-secure-key>
DATABASE_URL=postgresql://travelsaver:<password>@db:5432/travelsaver_v2
REDIS_URL=redis://redis:6379/0
CORS_ORIGINS=https://yourdomain.com,https://admin.yourdomain.com
STRIPE_API_KEY=sk_live_<your-key>
STRIPE_WEBHOOK_SECRET=<your-secret>
```

### 3. Deploy Services

#### Build and Deploy
```bash
# Use production compose file
sudo -u travelsaver docker-compose -f docker-compose.yml -f docker-compose.prod.yml build

# Start services in background
sudo -u travelsaver docker-compose -f docker-compose.yml -f docker-compose.prod.yml up -d

# Verify services
docker-compose ps
```

#### Initialize Database
```bash
sudo -u travelsaver docker-compose exec backend alembic upgrade head
sudo -u travelsaver docker-compose exec backend python -m scripts.seed_admin_user
```

### 4. SSL/TLS Setup with Let's Encrypt

#### Install Certbot
```bash
sudo apt-get install certbot python3-certbot-nginx -y
```

#### Generate Certificates
```bash
sudo certbot certonly --standalone -d yourdomain.com -d admin.yourdomain.com -d api.yourdomain.com

# Certificates will be at:
# /etc/letsencrypt/live/yourdomain.com/
```

#### Configure Nginx
Update `nginx/default.conf` with certificate paths:
```nginx
ssl_certificate /etc/letsencrypt/live/yourdomain.com/fullchain.pem;
ssl_certificate_key /etc/letsencrypt/live/yourdomain.com/privkey.pem;
```

#### Auto-Renewal
```bash
# Test renewal
sudo certbot renew --dry-run

# Renewal runs automatically via cron
```

### 5. Firewall Configuration

```bash
# Enable UFW
sudo ufw enable

# Allow SSH
sudo ufw allow 22/tcp

# Allow HTTP
sudo ufw allow 80/tcp

# Allow HTTPS
sudo ufw allow 443/tcp

# Check status
sudo ufw status
```

### 6. Monitoring Setup

#### Health Checks
```bash
# Setup monitoring endpoint
curl http://localhost/health

# Expected response: healthy
```

#### Log Monitoring
```bash
# View container logs
docker-compose logs --tail=100 backend

# Follow logs in real-time
docker-compose logs -f

# Specific time range
docker-compose logs --since 2024-01-01 --until 2024-01-02
```

#### Metrics Collection
```bash
# Install Prometheus (optional)
docker run -d -p 9090:9090 prom/prometheus

# Install Grafana (optional)
docker run -d -p 3000:3000 grafana/grafana
```

### 7. Backup Strategy

#### Database Backups
```bash
#!/bin/bash
# backup-db.sh

BACKUP_DIR="/home/travelsaver/backups"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="$BACKUP_DIR/travelsaver_db_$TIMESTAMP.sql.gz"

mkdir -p $BACKUP_DIR

docker-compose exec -T db pg_dump -U travelsaver travelsaver_v2 | gzip > $BACKUP_FILE

# Keep last 30 days
find $BACKUP_DIR -name "*.sql.gz" -mtime +30 -delete

# Upload to cloud storage (optional)
aws s3 cp $BACKUP_FILE s3://your-bucket/backups/
```

#### Automated Backup Schedule
```bash
# Add to crontab
0 2 * * * /home/travelsaver/backup-db.sh
```

#### Restore from Backup
```bash
# Extract and restore
gunzip < travelsaver_db_20240115_020000.sql.gz | docker-compose exec -T db psql -U travelsaver travelsaver_v2
```

### 8. Scaling for Production

#### Multiple Backend Instances
```yaml
# docker-compose.prod.yml
backend:
  deploy:
    replicas: 3

# Nginx will distribute traffic
```

#### Database Connection Pooling
```python
# In app/core/config.py
SQLALCHEMY_POOL_SIZE = 20
SQLALCHEMY_POOL_RECYCLE = 3600
SQLALCHEMY_POOL_PRE_PING = True
```

#### Redis Clustering
For high availability, use Redis Sentinel or Redis Cluster:
```bash
# Redis Sentinel setup
docker-compose -f docker-compose.sentinel.yml up -d
```

### 9. Maintenance

#### Regular Maintenance Tasks
```bash
# Weekly database optimization
docker-compose exec db vacuumdb -U travelsaver travelsaver_v2

# Monthly log rotation
docker-compose logs --tail=0 > /dev/null

# Update dependencies (monthly)
docker-compose build --no-cache
```

#### Service Restart
```bash
# Restart specific service
docker-compose restart backend

# Restart all services
docker-compose restart

# Rolling update
docker-compose up -d --no-deps --build backend
```

#### Database Maintenance
```bash
# Analyze tables
docker-compose exec db analyzedb -U travelsaver travelsaver_v2

# Rebuild indexes
docker-compose exec db reindexdb -U travelsaver travelsaver_v2
```

## Troubleshooting

### Service Won't Start
```bash
# Check logs
docker-compose logs backend

# Check resource limits
docker stats

# Rebuild images
docker-compose build --no-cache backend
```

### Database Connection Issues
```bash
# Test database connection
docker-compose exec backend psql -h db -U travelsaver -d travelsaver_v2 -c "SELECT 1"

# Reset database
docker-compose down -v
docker-compose up -d db
docker-compose exec db psql -U travelsaver -d travelsaver_v2 < init.sql
```

### Redis Issues
```bash
# Test Redis connection
docker-compose exec redis redis-cli ping

# Clear cache
docker-compose exec redis redis-cli FLUSHALL
```

### High Memory Usage
```bash
# Check memory allocation
docker stats

# Reduce backend workers
WORKERS=2 docker-compose up -d

# Increase swap space
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

## Environment Variables Reference

### Database
- `DATABASE_URL`: PostgreSQL connection string
- `DATABASE_POOL_SIZE`: Max concurrent connections (default: 20)
- `DATABASE_POOL_RECYCLE`: Connection recycle time (default: 3600)

### Redis
- `REDIS_URL`: Redis connection string
- `REDIS_DECODE_RESPONSES`: Decode responses to strings (default: true)

### Security
- `SECRET_KEY`: FastAPI secret key
- `JWT_SECRET_KEY`: JWT signing key
- `JWT_ALGORITHM`: JWT algorithm (default: HS256)
- `JWT_EXPIRATION_HOURS`: Access token expiration (default: 24)
- `JWT_REFRESH_EXPIRATION_DAYS`: Refresh token expiration (default: 7)

### CORS
- `CORS_ORIGINS`: Comma-separated allowed origins

### Application
- `ENVIRONMENT`: development, staging, production
- `DEBUG`: Enable debug mode (default: false in production)
- `LOG_LEVEL`: Logging level (default: INFO)
- `WORKERS`: Number of worker processes (default: 4)

### Email
- `SMTP_HOST`: SMTP server hostname
- `SMTP_PORT`: SMTP port (default: 587)
- `SMTP_USER`: SMTP username
- `SMTP_PASSWORD`: SMTP password
- `EMAIL_SENDER`: From address

### Payment
- `STRIPE_API_KEY`: Stripe API key
- `STRIPE_WEBHOOK_SECRET`: Stripe webhook secret

### Storage
- `AWS_ACCESS_KEY_ID`: AWS access key
- `AWS_SECRET_ACCESS_KEY`: AWS secret key
- `AWS_STORAGE_BUCKET_NAME`: S3 bucket name
- `AWS_S3_REGION_NAME`: AWS region

## Monitoring Commands

```bash
# Check service health
curl http://yourdomain.com/health

# View container statistics
docker stats

# Check disk usage
docker system df

# Clean up unused resources
docker system prune -a

# View network connections
docker network inspect travelsaver_network

# Check logs for errors
docker-compose logs | grep -i error
```

## Security Checklist

- [ ] Change default credentials
- [ ] Generate secure SECRET_KEY and JWT_SECRET_KEY
- [ ] Configure CORS_ORIGINS for your domain
- [ ] Set ENVIRONMENT to production
- [ ] Enable HTTPS with valid SSL certificate
- [ ] Configure firewall rules
- [ ] Set up automated backups
- [ ] Enable monitoring and alerting
- [ ] Configure rate limiting
- [ ] Enable database encryption
- [ ] Set up log aggregation
- [ ] Configure fail2ban for brute force protection

## Performance Optimization

### Frontend Optimization
```nginx
# In nginx config
gzip on;
gzip_types text/plain text/css application/json application/javascript;
gzip_min_length 1000;
```

### Database Optimization
```sql
-- Create indexes for common queries
CREATE INDEX idx_bookings_user ON bookings(user_id);
CREATE INDEX idx_bookings_status ON bookings(status);
CREATE INDEX idx_transactions_wallet ON wallet_transactions(wallet_id);
```

### Caching Strategy
```python
# Cache destinations list
@app.get("/api/destinations")
@cache(expire=3600)
async def list_destinations():
    # ...
```

## Disaster Recovery Plan

1. **Regular Backups**: Daily automated database backups
2. **Offsite Storage**: Cloud storage (AWS S3, Google Cloud)
3. **Recovery Testing**: Monthly backup restoration tests
4. **Documentation**: Keep runbooks for common issues
5. **Monitoring**: Set up alerts for critical failures
6. **Redundancy**: Multiple replicas for critical services
