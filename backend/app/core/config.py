import os
from typing import List
from pydantic_settings import BaseSettings
from pydantic import field_validator
from functools import lru_cache


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Application
    APP_NAME: str = "TravelSaver V2"
    APP_ENV: str = "development"
    DEBUG: bool = True
    LOG_LEVEL: str = "INFO"

    # Server
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    WORKERS: int = 4

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///travelsaver.db"
    DATABASE_ECHO: bool = False
    DATABASE_POOL_SIZE: int = 5
    DATABASE_MAX_OVERFLOW: int = 10
    DATABASE_POOL_PRE_PING: bool = True

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_ENABLED: bool = False
    REDIS_DB: int = 0
    REDIS_PORT: int = 6379
    REDIS_HOST: str = "localhost"
    REDIS_PASSWORD: str = ""
    REDIS_CACHE_TTL: int = 300  # Default cache TTL in seconds (5 min)

    # Security
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:8080",
        "http://localhost:8081",
        "http://localhost:19006",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:19006",
    ]

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, v):
        if isinstance(v, str):
            return [i.strip() for i in v.split(",")]
        return v
    CORS_ALLOW_CREDENTIALS: bool = True
    CORS_ALLOW_METHODS: List[str] = ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]
    CORS_ALLOW_HEADERS: List[str] = ["Content-Type", "Authorization", "Accept", "X-Request-ID", "X-Requested-With"]

    # Email
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = "your-email@gmail.com"
    SMTP_PASSWORD: str = "your-app-password"
    SMTP_FROM_EMAIL: str = "noreply@travelsaver.com"
    SMTP_FROM_NAME: str = "TravelSaver Team"
    SMTP_USE_TLS: bool = True

    # URLs
    FRONTEND_URL: str = "http://localhost:3000"
    BACKEND_URL: str = "http://localhost:8000"

    # Payment Gateways
    STRIPE_SECRET_KEY: str = "sk_test_your_key_here"
    STRIPE_PUBLIC_KEY: str = "pk_test_your_key_here"
    STRIPE_WEBHOOK_SECRET: str = "whsec_test_your_webhook_secret"

    PAYPAL_CLIENT_ID: str = "your_paypal_client_id"
    PAYPAL_CLIENT_SECRET: str = "your_paypal_client_secret"
    PAYPAL_MODE: str = "sandbox"

    # M-Pesa (Safaricom Daraja API)
    MPESA_CONSUMER_KEY: str = ""
    MPESA_CONSUMER_SECRET: str = ""
    MPESA_PASSKEY: str = ""
    MPESA_SHORTCODE: str = ""
    MPESA_CALLBACK_URL: str = ""
    MPESA_ENV: str = "sandbox"  # "sandbox" or "production"

    # Bank Transfer
    BANK_NAME: str = "KCB Bank Kenya"
    BANK_ACCOUNT_NUMBER: str = ""
    BANK_ACCOUNT_NAME: str = "TravelSaver Ltd"
    BANK_BRANCH: str = "Nairobi Main"
    BANK_SWIFT_CODE: str = ""

    # PesaLink
    PESALINK_API_KEY: str = ""
    PESALINK_API_SECRET: str = ""
    PESALINK_MERCHANT_CODE: str = ""
    PESALINK_CALLBACK_URL: str = ""
    PESALINK_ENV: str = "sandbox"  # "sandbox" or "production"

    # Twilio SMS
    TWILIO_PHONE_NUMBER: str = ""

    # AWS
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    AWS_REGION: str = "us-east-1"
    AWS_S3_BUCKET: str = "travelsaver-bucket"

    # Google OAuth
    GOOGLE_OAUTH_CLIENT_ID: str = ""
    GOOGLE_OAUTH_CLIENT_SECRET: str = ""

    # Apple Sign-In
    APPLE_CLIENT_ID: str = ""

    # JWT
    JWT_SECRET_KEY: str = "your-jwt-secret-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRATION: int = 3600

    # API
    API_V1_PREFIX: str = "/api/v1"

    # Rate Limiting
    RATE_LIMIT_ENABLED: bool = True
    RATE_LIMIT_REQUESTS: int = 100
    RATE_LIMIT_PERIOD: int = 60

    # API Keys
    OPENAI_API_KEY: str = ""
    WEATHER_API_KEY: str = ""

    # Logging
    LOG_FILE: str = "logs/travelsaver.log"
    LOG_FORMAT: str = "json"

    # Feature Flags
    ENABLE_ANALYTICS: bool = True
    ENABLE_AI_RECOMMENDATIONS: bool = True
    ENABLE_EMAIL_NOTIFICATIONS: bool = True
    ENABLE_SMS_NOTIFICATIONS: bool = False
    ENABLE_PUSH_NOTIFICATIONS: bool = True

    # Sentry
    SENTRY_DSN: str = ""

    # Monitoring
    PROMETHEUS_ENABLED: bool = True
    PROMETHEUS_PORT: int = 9090

    # Backup
    BACKUP_ENABLED: bool = True
    BACKUP_INTERVAL_HOURS: int = 24

    # Pagination
    DEFAULT_PAGE_SIZE: int = 20
    MAX_PAGE_SIZE: int = 100

    # Elasticsearch
    ELASTICSEARCH_ENABLED: bool = False
    ELASTICSEARCH_HOST: str = "localhost"
    ELASTICSEARCH_PORT: int = 9200

    # Third-party
    SENDGRID_API_KEY: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""

    # Feature Toggles
    ENABLE_BOOKING_OPTIMIZATION: bool = True
    ENABLE_PRICE_PREDICTION: bool = True
    ENABLE_RECOMMENDATION_ENGINE: bool = True

    # User Rate Limiting
    USER_RATE_LIMIT_REQUESTS: int = 1000
    USER_RATE_LIMIT_PERIOD: int = 3600

    # Auto Migration
    AUTO_MIGRATE: bool = True

    # Cache
    CACHE_BACKEND: str = "memory"
    CACHE_TTL: int = 3600
    CACHE_MAX_SIZE: int = 1000

    # Webhooks
    WEBHOOK_TIMEOUT: int = 30
    WEBHOOK_MAX_RETRIES: int = 3

    # Admin
    ADMIN_EMAIL: str = "admin@travelsaver.com"
    ADMIN_PASSWORD: str = "secure_admin_password_here"

    # Testing
    TESTING: bool = False
    TEST_DATABASE_URL: str = "sqlite+aiosqlite:///test.db"

    # Security Headers
    SECURITY_HEADERS_ENABLED: bool = True
    X_FRAME_OPTIONS: str = "DENY"
    X_CONTENT_TYPE_OPTIONS: str = "nosniff"
    X_XSS_PROTECTION: str = "1; mode=block"

    # HTTPS
    HTTPS_ONLY: bool = False
    SSL_CERT_PATH: str = ""
    SSL_KEY_PATH: str = ""

    # Session
    SESSION_TIMEOUT_MINUTES: int = 30
    SESSION_COOKIE_SECURE: bool = False
    SESSION_COOKIE_HTTPONLY: bool = True
    SESSION_COOKIE_SAMESITE: str = "lax"

    # Rate Limit Strategy
    RATE_LIMIT_STRATEGY: str = "memory"

    # Timezone
    TIMEZONE: str = "UTC"

    # API Version
    API_VERSION: str = "v1"

    # Documentation
    DOCS_ENABLED: bool = True
    REDOC_ENABLED: bool = True
    OPENAPI_ENABLED: bool = True

    class Config:
        env_file = ".env"
        case_sensitive = True


_INSECURE_DEFAULT_KEYS = {
    "your-secret-key-change-in-production",
    "your-jwt-secret-change-in-production",
}


@lru_cache()
def get_settings() -> Settings:
    """Get cached settings instance."""
    import logging
    _settings = Settings()

    _logger = logging.getLogger("travelsaver.config")

    # Warn (loudly) when running with default insecure secrets
    if _settings.SECRET_KEY in _INSECURE_DEFAULT_KEYS:
        _logger.critical(
            "SECRET_KEY is set to the default insecure value! "
            "Set SECRET_KEY in your environment before deploying to production."
        )
    if _settings.JWT_SECRET_KEY in _INSECURE_DEFAULT_KEYS:
        _logger.critical(
            "JWT_SECRET_KEY is set to the default insecure value! "
            "Set JWT_SECRET_KEY in your environment before deploying to production."
        )

    # In non-debug production mode, refuse to start with defaults
    if not _settings.DEBUG and _settings.APP_ENV == "production":
        if _settings.SECRET_KEY in _INSECURE_DEFAULT_KEYS or _settings.JWT_SECRET_KEY in _INSECURE_DEFAULT_KEYS:
            raise RuntimeError(
                "Cannot start in production with default SECRET_KEY or JWT_SECRET_KEY. "
                "Set secure values in your environment."
            )

    return _settings


# Export singleton instance
settings = get_settings()
