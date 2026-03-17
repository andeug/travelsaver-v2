# TravelSaver V2 — Architecture Diagrams

> All diagrams use [Mermaid](https://mermaid.js.org/) syntax for rendering.

---

## 1. High-Level System Architecture

```mermaid
graph TB
    subgraph Clients
        Browser["Browser<br/>(Admin Portal :3010)"]
        Website["Browser<br/>(Website :3011)"]
        Mobile["Mobile App<br/>(React Native Expo)"]
    end

    subgraph Reverse Proxy
        Nginx["Nginx :8880/:8443<br/>SSL Termination"]
    end

    subgraph Backend
        API["FastAPI Backend :8000<br/>27 Router Modules<br/>230+ Endpoints"]
        WS["WebSocket Server<br/>/ws/chat/{session_id}"]
    end

    subgraph Data Stores
        PG["PostgreSQL 16 :5434<br/>50+ Tables"]
        Redis["Redis 7 :6381<br/>Cache / PubSub"]
    end

    subgraph External Services
        MPesa["M-Pesa Gateway<br/>STK Push"]
        Card["Card Processor<br/>Visa / Mastercard"]
        PayPal["PayPal<br/>Checkout API"]
        Bank["Bank Transfer<br/>Manual Confirm"]
    end

    subgraph Communication
        Email["Email Service"]
        SMS["SMS Service"]
        Push["Push Notifications"]
        WhatsApp["WhatsApp API"]
    end

    Browser --> Nginx
    Website --> Nginx
    Mobile --> API
    Nginx --> API
    Nginx --> WS

    API --> PG
    API --> Redis
    API --> MPesa
    API --> Card
    API --> PayPal
    API --> Bank
    API --> Email
    API --> SMS
    API --> Push
    API --> WhatsApp
```

---

## 2. Authentication Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Auth API
    participant DB as Database
    participant T as TOTP Service

    Note over C,T: Standard Login (No 2FA)
    C->>A: POST /auth/login {email, password}
    A->>DB: SELECT user WHERE email
    A->>A: verify_password(bcrypt)
    A->>A: create_access_token(30min)
    A->>A: create_refresh_token(7d)
    A-->>C: {access_token, refresh_token}

    Note over C,T: Login with 2FA
    C->>A: POST /auth/login {email, password}
    A->>DB: SELECT user + two_factor
    A->>A: verify_password(bcrypt)
    A->>A: 2FA enabled → create temp_token(5min)
    A-->>C: {requires_2fa: true, temp_token}

    C->>A: POST /auth/2fa/validate {temp_token, code}
    A->>A: decode temp_token
    A->>DB: SELECT user + two_factor
    A->>T: TOTP.verify(code, valid_window=1)
    T-->>A: valid
    A->>A: create full tokens
    A->>DB: UPDATE last_login, login_count
    A-->>C: {access_token, refresh_token}

    Note over C,T: Token Refresh
    C->>A: POST /auth/refresh {refresh_token}
    A->>A: decode_token(type=refresh)
    A->>A: create new token pair
    A-->>C: {access_token, refresh_token}

    Note over C,T: Protected Request
    C->>A: GET /api/v1/resource (Bearer token)
    A->>A: decode_token → user_id
    A->>DB: SELECT user WHERE id
    A->>A: check role permissions
    A-->>C: Resource data
```

---

## 3. Booking Flow

```mermaid
sequenceDiagram
    participant U as User
    participant W as Website/App
    participant API as Backend API
    participant DB as Database
    participant PS as PaymentService
    participant CS as CommunicationService

    U->>W: Browse destinations
    W->>API: GET /destinations
    API->>DB: Query destinations
    API-->>W: Destination list

    U->>W: Select destination + dates
    W->>API: POST /bookings
    API->>DB: Create booking (status: pending)
    API->>DB: Create hotel/flight/car sub-bookings
    API-->>W: {booking_id, reference, status: pending}

    U->>W: Choose payment method
    W->>API: PUT /bookings/{id}/payment
    API->>PS: process_payment(gateway, amount)
    PS->>PS: Route to gateway (mpesa/card/paypal/bank)
    PS-->>API: {status: completed, reference}

    API->>DB: Update booking (paid_amount, status)
    API->>DB: Update wallet (deduct balance)
    API->>DB: Create WalletTransaction
    API->>DB: Award points + cashback

    API->>CS: notify(booking_confirmation)
    CS->>CS: Route to channels (email, SMS, push)

    API-->>W: {status: confirmed}
    W-->>U: Booking confirmed! 🎉
```

---

## 4. Payment Processing Flow

```mermaid
flowchart TD
    A[User Initiates Payment] --> B{Select Gateway}

    B -->|M-Pesa| C[STK Push Request]
    C --> C1[Generate checkout_id]
    C1 --> C2[User enters PIN on phone]
    C2 --> C3[M-Pesa Callback]
    C3 --> D

    B -->|Card| E[Card Charge]
    E --> E1{Amount > 50K KES?}
    E1 -->|Yes| E2[3D Secure Verification]
    E1 -->|No| E3[Direct Charge]
    E2 --> E4[Calculate fee: 2.9% + 30 KES]
    E3 --> E4
    E4 --> D

    B -->|PayPal| F[Create Order]
    F --> F1[User approves on PayPal]
    F1 --> F2[Capture Order]
    F2 --> F3[Convert USD→KES at 153]
    F3 --> D

    B -->|Bank| G[Initiate Transfer]
    G --> G1[User makes bank transfer]
    G1 --> G2[Staff confirms receipt]
    G2 --> D

    D[PaymentTransaction Created]
    D --> H[Wallet Balance Updated]
    H --> I[WalletTransaction Logged]
    I --> J[Notification Sent]
    J --> K[Activity Logged]

    style A fill:#0F766E,color:#fff
    style D fill:#F59E0B,color:#000
    style K fill:#1E293B,color:#fff
```

---

## 5. Savings Deposit Flow

```mermaid
sequenceDiagram
    participant U as User
    participant API as Backend API
    participant DB as Database
    participant NS as Notification Service

    U->>API: POST /savings/{id}/deposit?amount=5000
    API->>DB: SELECT wallet WHERE user_id
    API->>API: Check balance >= 5000

    alt Insufficient Balance
        API-->>U: 400 "Insufficient wallet balance"
    end

    API->>DB: UPDATE wallet SET balance -= 5000
    API->>DB: INSERT wallet_transaction (type: savings_deposit)
    API->>DB: UPDATE savings_goal SET current_amount += 5000
    API->>DB: INSERT transaction (type: deposit)

    API->>API: Check milestones

    alt 25% milestone reached
        API->>NS: notify("25% of your goal reached!")
        NS-->>U: Push notification
    end

    alt 50% milestone reached
        API->>NS: notify("Halfway there!")
        NS-->>U: Push notification
    end

    alt Goal completed (100%)
        API->>DB: UPDATE savings_goal SET is_completed=true
        API->>NS: notify("Goal completed! Ready to book!")
        NS-->>U: Push notification + email
    end

    API-->>U: {transaction_id, new_balance, goal_progress}
```

---

## 6. Data Model ER Diagram

```mermaid
erDiagram
    users {
        uuid id PK
        varchar email UK
        varchar hashed_password
        varchar first_name
        varchar last_name
        enum role
        boolean is_active
        boolean is_2fa_enabled
        timestamp created_at
    }

    user_profiles {
        uuid id PK
        uuid user_id FK
        varchar phone
        varchar country
        varchar tier
        integer points_balance
        varchar referral_code UK
    }

    wallets {
        uuid id PK
        uuid user_id FK
        float balance
        varchar currency
        boolean is_frozen
        float daily_limit
    }

    wallet_transactions {
        uuid id PK
        uuid wallet_id FK
        enum type
        float amount
        float balance_after
        varchar reference
    }

    savings_goals {
        uuid id PK
        uuid user_id FK
        uuid destination_id FK
        varchar name
        float target_amount
        float current_amount
        boolean auto_save_enabled
    }

    bookings {
        uuid id PK
        uuid user_id FK
        uuid destination_id FK
        enum booking_type
        enum status
        float total_amount
        float paid_amount
        varchar booking_reference UK
    }

    destinations {
        uuid id PK
        varchar name
        varchar slug UK
        varchar country
        float price_from
        float rating
        float safety_score
    }

    tourism_guides {
        uuid id PK
        varchar first_name
        varchar last_name
        varchar email UK
        enum status
        float rating
        float daily_rate
    }

    tickets {
        uuid id PK
        uuid user_id FK
        uuid assigned_to FK
        varchar subject
        enum status
        enum priority
        enum category
    }

    payment_transactions {
        uuid id PK
        uuid user_id FK
        varchar reference UK
        varchar gateway
        float amount
        varchar status
    }

    group_savings_goals {
        uuid id PK
        varchar name
        float target
        float current_amount
        uuid created_by FK
        varchar invite_code UK
    }

    users ||--o| user_profiles : has
    users ||--o| wallets : has
    users ||--o{ savings_goals : creates
    users ||--o{ bookings : makes
    users ||--o{ tickets : submits
    users ||--o{ payment_transactions : initiates
    wallets ||--o{ wallet_transactions : contains
    savings_goals ||--o| destinations : targets
    bookings }o--o| destinations : for
    group_savings_goals }o--|| users : created_by
```

---

## 7. Deployment Architecture (Docker Compose)

```mermaid
graph TB
    subgraph Docker Network: travelsaver_network
        subgraph Frontend Containers
            Admin["admin-portal<br/>:3010→:80<br/>React Build + Nginx"]
            Web["website<br/>:3011→:80<br/>React Build + Nginx"]
        end

        subgraph Backend Container
            API["backend<br/>:8000<br/>uvicorn --reload<br/>FastAPI + SQLAlchemy"]
        end

        subgraph Data Containers
            DB["db<br/>:5434→:5432<br/>postgres:16-alpine<br/>Volume: postgres_data"]
            Cache["redis<br/>:6381→:6379<br/>redis:7-alpine<br/>Volume: redis_data"]
        end

        subgraph Proxy Container
            Nginx["nginx<br/>:8880→:80<br/>:8443→:443<br/>nginx:alpine"]
        end
    end

    Nginx --> Admin
    Nginx --> Web
    Nginx --> API
    API --> DB
    API --> Cache
    Admin -.->|depends_on| API
    Web -.->|depends_on| API
    API -.->|depends_on| DB
    API -.->|depends_on| Cache

    style Nginx fill:#0F766E,color:#fff
    style API fill:#1E293B,color:#fff
    style DB fill:#F59E0B,color:#000
    style Cache fill:#F59E0B,color:#000
```

**Volumes:**
- `postgres_data` → `/var/lib/postgresql/data`
- `redis_data` → `/data`
- `uploads` → `/app/uploads`

---

## 8. RBAC Permission Model

```mermaid
graph TD
    SA["super_admin<br/>(Level 8)<br/>Full System Access"]
    A["admin<br/>(Level 7)<br/>Most Operations"]
    FM["finance_manager<br/>(Level 6)<br/>Financial Ops"]
    GM["guide_manager<br/>(Level 5)<br/>Guide CRUD"]
    CM["content_manager<br/>(Level 4)<br/>CMS + Moderation"]
    DA["data_analyst<br/>(Level 3)<br/>Analytics + Insights"]
    SU["support_agent<br/>(Level 2)<br/>Tickets + Chat"]
    U["user<br/>(Level 1)<br/>Own Resources"]

    SA --> A
    A --> FM
    A --> GM
    A --> CM
    A --> DA
    A --> SU
    SU --> U

    style SA fill:#0F766E,color:#fff
    style A fill:#1E293B,color:#fff
    style FM fill:#F59E0B,color:#000
    style GM fill:#F59E0B,color:#000
    style CM fill:#F59E0B,color:#000
    style DA fill:#F59E0B,color:#000
    style SU fill:#F59E0B,color:#000
    style U fill:#e2e8f0,color:#000
```

### Permission Matrix

| Module | super_admin | admin | finance_mgr | guide_mgr | content_mgr | data_analyst | support_agent | user |
|--------|:-----------:|:-----:|:-----------:|:---------:|:-----------:|:------------:|:-------------:|:----:|
| Users (all) | RWD | RW | R | R | R | R | R | Own |
| Bookings | RWD | RW | R | R | - | R | R | Own |
| Wallet (admin) | RW | RW | RW | - | - | - | - | Own |
| Destinations | RWD | RW | - | - | - | - | - | R |
| Guides | RWD | RW | - | RW | - | - | - | R |
| CMS | RWD | RW | - | - | RW | - | - | - |
| Analytics | RWD | RW | R | - | - | RW | - | - |
| Support | RWD | RW | - | - | - | - | RW | Own |
| Settings | RW | R | - | - | - | - | - | - |
| Roles | RW | - | - | - | - | - | - | - |

---

*Architecture diagrams for TravelSaver V2 — March 2026*
