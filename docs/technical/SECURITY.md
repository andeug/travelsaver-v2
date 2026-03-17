# TravelSaver V2 — Security Documentation

> **Version:** 2.0.0 | **Classification:** Internal | **Last Review:** March 2026

---

## 1. Authentication

### JWT Implementation

| Parameter | Value |
|-----------|-------|
| Algorithm | HS256 |
| Access Token TTL | 30 minutes |
| Refresh Token TTL | 7 days |
| Token Storage (Web) | Memory / httpOnly cookie |
| Token Storage (Mobile) | Expo SecureStore |
| Signing Key | `JWT_SECRET_KEY` env var |

**Token Payload:**
```json
{
  "sub": "user-uuid",
  "type": "access|refresh|2fa_temp|reset",
  "exp": 1711929600,
  "iat": 1711928000
}
```

**Token Flow:**
1. User authenticates via `/auth/login`
2. Server issues access + refresh token pair
3. Client includes access token in `Authorization: Bearer <token>` header
4. On 401, client uses refresh token to get new pair via `/auth/refresh`
5. Refresh tokens are single-use (new pair issued each time)

### Account Lockout

- **Threshold:** 5 consecutive failed login attempts
- **Lock Duration:** 30 minutes
- **Counter Reset:** On successful login
- **Implementation:** `failed_login_attempts` and `locked_until` fields on User model

---

## 2. Two-Factor Authentication (2FA)

### TOTP Implementation

| Parameter | Value |
|-----------|-------|
| Algorithm | TOTP (RFC 6238) |
| Library | pyotp |
| Time Step | 30 seconds |
| Valid Window | ±1 step (90-second tolerance) |
| Secret Length | 32 characters (base32) |
| QR Code | otpauth:// URI for Google Authenticator/Authy |

### Setup Flow

1. `POST /auth/2fa/setup` → Returns `{ secret, qr_uri }`
2. User scans QR code with authenticator app
3. `POST /auth/2fa/verify` with TOTP code → Enables 2FA, returns 10 backup codes
4. Subsequent logins require TOTP verification

### Login with 2FA

1. `POST /auth/login` → `{ requires_2fa: true, temp_token }` (5-min TTL)
2. `POST /auth/2fa/validate` with temp_token + TOTP code → Full tokens

### Backup Codes

- **Count:** 10 codes per user
- **Format:** 16-character hex strings (`secrets.token_hex(8)`)
- **Storage:** SHA-256 hashed, stored as JSON array in `two_factor_auth.backup_codes`
- **Usage:** Single-use, removed from array after use
- **Regeneration:** Requires current TOTP code via `POST /auth/2fa/backup-codes`
- **Recovery:** `POST /auth/2fa/recover` with temp_token + backup_code

### 2FA Enforcement

- **Staff accounts:** 2FA recommended (enforceable via admin policy)
- **Customers:** Optional, encouraged via security settings

---

## 3. Authorization (RBAC)

### Role Hierarchy

```
super_admin (Level 8) — Full system access
    └── admin (Level 7) — Most admin operations
        ├── finance_manager (Level 6) — Financial operations, reconciliation
        ├── guide_manager (Level 5) — Guide CRUD
        ├── content_manager (Level 4) — CMS, moderation
        ├── data_analyst (Level 3) — Analytics, insights
        └── support_agent (Level 2) — Tickets, chat, FAQs
user (Level 1) — Own resources only
```

### Permission Matrix

| Resource | user | support_agent | content_manager | data_analyst | guide_manager | finance_manager | admin | super_admin |
|----------|------|---------------|-----------------|--------------|---------------|-----------------|-------|-------------|
| Own Profile | RW | RW | RW | RW | RW | RW | RW | RW |
| Other Users | - | R | R | R | R | R | RW | RWD |
| Bookings | Own | R | - | R | R | R | RW | RWD |
| Wallet (own) | RW | RW | - | - | - | - | RW | RW |
| Wallet (others) | - | - | - | - | - | RW | RW | RW |
| Destinations | R | R | R | R | R | R | RW | RWD |
| Guides | R | R | - | - | RW | - | RW | RWD |
| Tickets | Own | RW | - | - | - | - | RW | RWD |
| CMS Pages | - | - | RW | - | - | - | RW | RWD |
| Analytics | - | - | - | RW | - | R | RW | RWD |
| Support Chat | Own | RW | - | - | - | - | RW | RW |
| Community | RW | RW | RW(mod) | - | - | - | RW | RWD |
| Payments (admin) | - | R | - | - | - | RW | RW | RW |
| System Settings | - | - | - | - | - | - | R | RW |
| Role Changes | - | - | - | - | - | - | - | RW |

*R=Read, W=Write, D=Delete, mod=Moderation*

### Implementation

```python
# Dependency injection for role checks
from app.api.deps import require_role

@router.get("/admin/dashboard")
async def admin_dashboard(
    user: User = Depends(require_role(UserRole.ADMIN, UserRole.SUPER_ADMIN))
):
    ...
```

---

## 4. Password Security

| Parameter | Value |
|-----------|-------|
| Hashing Algorithm | bcrypt |
| Salt Rounds | 12 (library default) |
| Minimum Length | 8 characters |
| Storage | `users.hashed_password` |
| Transmission | HTTPS only |

**Password Reset Flow:**
1. `POST /auth/forgot-password` with email
2. Server generates reset token (JWT, 1-hour TTL, type=reset)
3. Token sent via email (TODO: email integration)
4. User submits token + new password
5. Activity logged

---

## 5. Payment Security

### PCI Compliance Approach

- **No raw card storage:** Card details processed through gateway, only tokens stored
- **Card tokenization:** `POST /payments/card/tokenize` stores masked card via `payment_methods.details_json`
- **Masked display:** Only last 4 digits visible (e.g., `****4242`)
- **Fee transparency:** Fees calculated and shown before confirmation

### M-Pesa Security

- STK Push initiated server-side (phone number validated)
- Callback verification via checkout request ID
- Transaction codes auto-generated

### Gateway Security

| Gateway | Security Feature |
|---------|-----------------|
| M-Pesa | Server-side STK Push, callback verification |
| Card | Tokenization, 3D Secure for >50K KES |
| PayPal | Server-side order creation, capture verification |
| Bank | Staff confirmation required |

### Refund Controls

- Staff-only refund initiation (`POST /payments/admin/refund`)
- Refund linked to original transaction (`refund_of` field)
- Activity logged with initiator ID
- Wallet automatically credited

---

## 6. Data Protection

### Encryption

| Layer | Method |
|-------|--------|
| In Transit | HTTPS/TLS (Nginx SSL termination) |
| At Rest | PostgreSQL disk encryption (cloud provider) |
| Passwords | bcrypt hashing (irreversible) |
| 2FA Secrets | Plain in DB (access-controlled) |
| Backup Codes | SHA-256 hashed |
| Card Details | Tokenized, no raw storage |

### Sensitive Field Handling

| Field | Protection |
|-------|-----------|
| `hashed_password` | bcrypt, never returned in API |
| `two_factor_auth.secret_key` | Only returned during setup |
| `two_factor_auth.backup_codes` | SHA-256 hashed, plain codes shown once |
| `payment_methods.details_json` | Masked card numbers |
| `user_profiles.passport_number` | Stored, access-controlled |

---

## 7. API Security

### Rate Limiting

Rate limiting is implemented at the application level:

| Tier | Limit | Endpoints |
|------|-------|-----------|
| Public | 100 req/min | Destinations, FAQs, search |
| Authenticated | 300 req/min | User endpoints |
| Staff | 500 req/min | Admin operations |
| Webhooks | 50 req/min | Payment callbacks |

### CORS Policy

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,  # Configurable
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

**Production:** Restrict `CORS_ORIGINS` to actual domains only.

### Input Validation

- **Pydantic models** for all request bodies — automatic type validation
- **SQLAlchemy ORM** — parameterized queries prevent SQL injection
- **Email validation** via `EmailStr` Pydantic type
- **Password minimum length** enforced (8 characters)
- **UUID validation** on all resource IDs

### SQL Injection Prevention

All database queries use SQLAlchemy ORM with parameterized queries:

```python
stmt = select(User).where(User.email == request.email)  # Parameterized
```

---

## 8. Audit Trail

### Activity Logging

Every significant action creates an `ActivityLog` entry:

| Field | Content |
|-------|---------|
| user_id | Acting user |
| action | login, change_password, forgot_password, login_2fa, login_backup_code |
| resource_type | Entity type (user, booking, etc.) |
| resource_id | Entity UUID |
| details | Additional context |
| ip_address | Client IP |
| user_agent | Client browser/app |
| created_at | Timestamp |

### Logged Actions

- User login (standard and 2FA)
- Password changes
- Password reset requests
- Backup code usage
- Admin role changes
- Payment processing
- Refund initiation
- Account activation/deactivation

---

## 9. GDPR & Kenya Data Protection Act 2019

### User Rights

| Right | Implementation |
|-------|---------------|
| Access | `GET /users/me` — full profile data export |
| Rectification | `PUT /users/me` — update personal data |
| Erasure | `DELETE /users/{id}` — account deletion (super_admin) |
| Portability | Activity logs exportable via API |
| Consent | `NotificationPreference` for marketing opt-in/out |

### Data Retention

| Data Type | Retention |
|-----------|-----------|
| User accounts | Until deletion requested |
| Transaction records | 7 years (financial compliance) |
| Activity logs | 2 years |
| Chat messages | 1 year |
| Analytics events | 1 year |
| Support tickets | 3 years |

### Cookie Policy

- **Session cookies:** Authentication tokens
- **No third-party tracking cookies** in current implementation
- **Local storage:** Theme preference, language

---

## 10. Incident Response

### Security Incident Classification

| Severity | Examples | Response Time |
|----------|----------|---------------|
| Critical | Data breach, unauthorized admin access | Immediate |
| High | Payment fraud, account takeover | 1 hour |
| Medium | Brute force attempt, suspicious activity | 4 hours |
| Low | Failed login spike, minor vulnerability | 24 hours |

### Response Steps

1. **Detect** — Monitor logs, alerts, user reports
2. **Contain** — Freeze affected accounts, revoke tokens
3. **Assess** — Determine scope via activity logs
4. **Remediate** — Patch vulnerability, rotate secrets
5. **Notify** — Inform affected users per KDPA requirements
6. **Review** — Post-incident analysis, update procedures

### Emergency Contacts

- **Security Lead:** CTO (to be assigned)
- **Data Protection Officer:** DPO (to be assigned)
- **Incident Email:** security@travelsaver.com

---

## Security Checklist (Production)

- [ ] Change all default SECRET_KEY and JWT_SECRET_KEY values
- [ ] Enable HTTPS on all endpoints
- [ ] Restrict CORS_ORIGINS to production domains
- [ ] Enable 2FA for all staff accounts
- [ ] Set up database SSL connections
- [ ] Configure firewall rules
- [ ] Enable automated security scanning
- [ ] Set up intrusion detection
- [ ] Configure log aggregation and alerting
- [ ] Perform penetration testing before launch
- [ ] Review and sign off security documentation
- [ ] Register as Data Controller under KDPA 2019

---

*Security documentation for TravelSaver V2 — March 2026*
