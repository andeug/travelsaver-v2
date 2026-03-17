# TravelSaver V2 — Database Schema Reference

> **Database:** PostgreSQL 16 | **ORM:** SQLAlchemy 2.0 (Async) | **Driver:** asyncpg

---

## Overview

TravelSaver V2 uses **50+ database tables** organized into 14 logical groups. All tables use:
- **UUID v4** primary keys (auto-generated)
- **Timezone-aware timestamps** for all datetime fields
- **SQLAlchemy `mapped_column`** with `Mapped` type hints (Python 3.10+)

---

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o| UserProfile : has
    User ||--o| StaffProfile : has
    User ||--o| TwoFactorAuth : has
    User ||--o| Wallet : has
    User ||--o{ SavingsGoal : creates
    User ||--o{ Booking : makes
    User ||--o{ Ticket : submits
    User ||--o{ Notification : receives
    User ||--o{ ActivityLog : generates
    User ||--o{ PaymentTransaction : initiates
    User ||--o{ PaymentMethod : stores

    Wallet ||--o{ WalletTransaction : contains

    SavingsGoal ||--o{ Transaction : records
    SavingsGoal }o--o| Destination : targets

    Booking }o--|| User : belongs_to
    Booking }o--o| Destination : for
    Booking ||--o| HotelBooking : includes
    Booking ||--o| FlightBooking : includes
    Booking ||--o| CarBooking : includes
    Booking ||--o| TravelInsurance : includes

    Destination ||--o{ DestinationImage : has
    Destination ||--o{ Review : receives

    TourismGuide ||--o{ GuideBooking : has
    TourismGuide ||--o{ GuideReview : receives

    Ticket ||--o{ TicketMessage : contains
    LiveChatSession ||--o{ ChatMessage : contains

    Page ||--o{ Section : contains

    Post ||--o{ Comment : has

    GroupSavingsGoal ||--o{ GroupMember : has
```

---

## Table Definitions

### 1. User Management

#### `users`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| email | VARCHAR(255) | NO | - | UNIQUE, INDEX |
| hashed_password | VARCHAR(255) | NO | - | |
| first_name | VARCHAR(100) | NO | - | |
| last_name | VARCHAR(100) | NO | - | |
| role | ENUM(UserRole) | NO | 'user' | |
| is_active | BOOLEAN | NO | true | |
| is_verified | BOOLEAN | NO | false | |
| is_2fa_enabled | BOOLEAN | NO | false | |
| last_login | TIMESTAMP(tz) | YES | - | |
| login_count | INTEGER | NO | 0 | |
| failed_login_attempts | INTEGER | NO | 0 | |
| locked_until | TIMESTAMP(tz) | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

**UserRole Enum:** `user`, `support_agent`, `content_manager`, `data_analyst`, `guide_manager`, `finance_manager`, `admin`, `super_admin`

**Relationships:** profile (1:1), staff_profile (0..1), wallet (0..1), two_factor (0..1), savings_goals (*), bookings (*), tickets (*), notifications (*), activity_logs (*), payment_transactions (*), payment_methods (*)

---

#### `user_profiles`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id, UNIQUE |
| phone | VARCHAR(20) | YES | - | |
| avatar_url | VARCHAR(500) | YES | - | |
| country | VARCHAR(100) | YES | - | |
| city | VARCHAR(100) | YES | - | |
| address | TEXT | YES | - | |
| date_of_birth | TIMESTAMP | YES | - | |
| passport_number | VARCHAR(50) | YES | - | |
| nationality | VARCHAR(100) | YES | - | |
| tier | VARCHAR(20) | NO | 'bronze' | |
| total_savings | FLOAT | NO | 0.0 | |
| cashback_earned | FLOAT | NO | 0.0 | |
| points_balance | INTEGER | NO | 0 | |
| travel_preferences | TEXT | YES | - | |
| preferred_climate | VARCHAR(50) | YES | - | |
| budget_range | VARCHAR(50) | YES | - | |
| preferred_languages | VARCHAR(200) | YES | - | |
| dietary_restrictions | VARCHAR(200) | YES | - | |
| accessibility_needs | TEXT | YES | - | |
| emergency_contact_name | VARCHAR(200) | YES | - | |
| emergency_contact_phone | VARCHAR(20) | YES | - | |
| referral_code | VARCHAR(20) | YES | - | UNIQUE |
| referred_by | VARCHAR(20) | YES | - | |

---

#### `staff_profiles`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id, UNIQUE |
| department | VARCHAR(100) | NO | - | |
| position | VARCHAR(100) | NO | - | |
| employee_id | VARCHAR(50) | NO | - | UNIQUE |
| hire_date | TIMESTAMP(tz) | YES | - | |
| permissions | TEXT | YES | - | JSON |
| max_ticket_capacity | INTEGER | NO | 20 | |
| active_tickets | INTEGER | NO | 0 | |
| resolved_tickets_count | INTEGER | NO | 0 | |
| average_resolution_time | FLOAT | NO | 0.0 | hours |
| satisfaction_rating | FLOAT | NO | 0.0 | |
| is_available | BOOLEAN | NO | true | |
| shift_start | VARCHAR(10) | YES | - | |
| shift_end | VARCHAR(10) | YES | - | |

---

#### `activity_logs`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| action | VARCHAR(100) | NO | - | |
| resource_type | VARCHAR(50) | YES | - | |
| resource_id | VARCHAR(100) | YES | - | |
| details | TEXT | YES | - | |
| ip_address | VARCHAR(45) | YES | - | |
| user_agent | VARCHAR(500) | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

#### `two_factor_auth`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id, UNIQUE |
| secret_key | VARCHAR(32) | NO | - | |
| is_enabled | BOOLEAN | NO | false | |
| backup_codes | TEXT | YES | - | JSON (SHA-256 hashes) |
| verified_at | TIMESTAMP(tz) | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

### 2. Bookings

#### `bookings`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| destination_id | UUID | YES | - | FK→destinations.id |
| booking_type | ENUM(BookingType) | NO | 'trip' | |
| status | ENUM(BookingStatus) | NO | 'pending' | |
| total_amount | FLOAT | NO | - | |
| paid_amount | FLOAT | NO | 0.0 | |
| currency | VARCHAR(10) | NO | 'USD' | |
| start_date | TIMESTAMP(tz) | NO | - | |
| end_date | TIMESTAMP(tz) | NO | - | |
| travelers_count | INTEGER | NO | 1 | |
| special_requests | TEXT | YES | - | |
| booking_reference | VARCHAR(50) | YES | - | UNIQUE |
| payment_method | VARCHAR(50) | YES | - | |
| payment_reference | VARCHAR(200) | YES | - | |
| cancellation_reason | TEXT | YES | - | |
| cancelled_at | TIMESTAMP(tz) | YES | - | |
| confirmed_at | TIMESTAMP(tz) | YES | - | |
| completed_at | TIMESTAMP(tz) | YES | - | |
| cashback_earned | FLOAT | NO | 0.0 | |
| points_earned | INTEGER | NO | 0 | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

**BookingType Enum:** `trip`, `hotel`, `flight`, `car`, `package`, `guide`
**BookingStatus Enum:** `pending`, `confirmed`, `in_progress`, `completed`, `cancelled`, `refunded`

---

#### `hotel_bookings`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| booking_id | UUID | NO | - | FK→bookings.id, UNIQUE |
| hotel_name | VARCHAR(300) | NO | - | |
| hotel_address | TEXT | YES | - | |
| hotel_star_rating | INTEGER | NO | 3 | |
| room_type | VARCHAR(100) | NO | 'Standard' | |
| room_count | INTEGER | NO | 1 | |
| check_in_date | TIMESTAMP(tz) | NO | - | |
| check_out_date | TIMESTAMP(tz) | NO | - | |
| nights | INTEGER | NO | - | |
| price_per_night | FLOAT | NO | - | |
| includes_breakfast | BOOLEAN | NO | false | |
| includes_airport_transfer | BOOLEAN | NO | false | |
| amenities | TEXT | YES | - | |
| confirmation_number | VARCHAR(100) | YES | - | |
| hotel_phone | VARCHAR(20) | YES | - | |
| hotel_email | VARCHAR(200) | YES | - | |
| latitude | FLOAT | YES | - | |
| longitude | FLOAT | YES | - | |

---

#### `flight_bookings`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| booking_id | UUID | NO | - | FK→bookings.id, UNIQUE |
| airline | VARCHAR(200) | NO | - | |
| flight_number | VARCHAR(20) | NO | - | |
| departure_airport | VARCHAR(10) | NO | - | |
| arrival_airport | VARCHAR(10) | NO | - | |
| departure_time | TIMESTAMP(tz) | NO | - | |
| arrival_time | TIMESTAMP(tz) | NO | - | |
| cabin_class | VARCHAR(20) | NO | 'economy' | |
| seat_number | VARCHAR(10) | YES | - | |
| baggage_allowance | VARCHAR(50) | YES | - | |
| is_round_trip | BOOLEAN | NO | false | |
| return_flight_number | VARCHAR(20) | YES | - | |
| return_departure_time | TIMESTAMP(tz) | YES | - | |
| return_arrival_time | TIMESTAMP(tz) | YES | - | |
| pnr_code | VARCHAR(20) | YES | - | |
| e_ticket_number | VARCHAR(50) | YES | - | |
| price | FLOAT | NO | - | |

---

#### `car_bookings`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| booking_id | UUID | NO | - | FK→bookings.id, UNIQUE |
| provider | VARCHAR(200) | NO | - | |
| vehicle_type | VARCHAR(100) | NO | - | |
| vehicle_model | VARCHAR(200) | YES | - | |
| pickup_location | VARCHAR(300) | NO | - | |
| dropoff_location | VARCHAR(300) | NO | - | |
| pickup_time | TIMESTAMP(tz) | NO | - | |
| dropoff_time | TIMESTAMP(tz) | NO | - | |
| daily_rate | FLOAT | NO | - | |
| total_days | INTEGER | NO | - | |
| includes_insurance | BOOLEAN | NO | false | |
| includes_gps | BOOLEAN | NO | false | |
| fuel_policy | VARCHAR(50) | NO | 'full-to-full' | |
| driver_age_min | INTEGER | NO | 21 | |
| confirmation_number | VARCHAR(100) | YES | - | |

---

#### `travel_insurance`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| booking_id | UUID | NO | - | FK→bookings.id, UNIQUE |
| plan_name | VARCHAR(100) | NO | - | |
| coverage_type | VARCHAR(50) | NO | - | |
| premium_amount | FLOAT | NO | - | |
| coverage_amount | FLOAT | NO | - | |
| includes_medical | BOOLEAN | NO | true | |
| includes_cancellation | BOOLEAN | NO | true | |
| includes_baggage | BOOLEAN | NO | false | |
| includes_flight_delay | BOOLEAN | NO | false | |
| policy_number | VARCHAR(50) | YES | - | |
| is_active | BOOLEAN | NO | true | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

### 3. Destinations

#### `destinations`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| name | VARCHAR(200) | NO | - | |
| slug | VARCHAR(250) | NO | - | UNIQUE, INDEX |
| country | VARCHAR(100) | NO | - | |
| continent | VARCHAR(50) | NO | - | |
| description | TEXT | NO | - | |
| short_description | VARCHAR(500) | NO | - | |
| price_from | FLOAT | NO | - | |
| currency | VARCHAR(10) | NO | 'USD' | |
| min_tier | VARCHAR(20) | NO | 'bronze' | |
| rating | FLOAT | NO | 0.0 | |
| review_count | INTEGER | NO | 0 | |
| climate | VARCHAR(50) | YES | - | |
| best_season | VARCHAR(100) | YES | - | |
| safety_score | FLOAT | NO | 0.0 | |
| visa_required | BOOLEAN | NO | false | |
| visa_info | TEXT | YES | - | |
| activities | TEXT | YES | - | |
| tags | VARCHAR(500) | YES | - | |
| is_featured | BOOLEAN | NO | false | |
| is_active | BOOLEAN | NO | true | |
| latitude | FLOAT | YES | - | |
| longitude | FLOAT | YES | - | |
| timezone_name | VARCHAR(50) | YES | - | |
| local_currency | VARCHAR(10) | YES | - | |
| language | VARCHAR(100) | YES | - | |
| avg_daily_cost | FLOAT | YES | - | |
| health_advisory | TEXT | YES | - | |
| local_emergency_number | VARCHAR(20) | YES | - | |
| airport_code | VARCHAR(10) | YES | - | |
| popularity_score | INTEGER | NO | 0 | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

---

#### `destination_images`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| destination_id | UUID | NO | - | FK→destinations.id |
| url | VARCHAR(500) | NO | - | |
| alt_text | VARCHAR(200) | YES | - | |
| is_primary | BOOLEAN | NO | false | |
| sort_order | INTEGER | NO | 0 | |

---

#### `reviews`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| destination_id | UUID | NO | - | FK→destinations.id |
| user_id | UUID | NO | - | FK→users.id |
| rating | FLOAT | NO | - | |
| title | VARCHAR(200) | YES | - | |
| content | TEXT | YES | - | |
| is_approved | BOOLEAN | NO | false | |
| helpful_count | INTEGER | NO | 0 | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

### 4. Financial

#### `wallets`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id, UNIQUE |
| balance | FLOAT | NO | 0.0 | |
| currency | VARCHAR(10) | NO | 'KES' | |
| is_active | BOOLEAN | NO | true | |
| is_frozen | BOOLEAN | NO | false | |
| daily_limit | FLOAT | NO | 500000.0 | |
| monthly_limit | FLOAT | NO | 5000000.0 | |
| total_deposited | FLOAT | NO | 0.0 | |
| total_withdrawn | FLOAT | NO | 0.0 | |
| total_spent | FLOAT | NO | 0.0 | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

**WalletTransactionType Enum:** `top_up`, `payment`, `refund`, `cashback`, `transfer_in`, `transfer_out`, `savings_deposit`, `savings_withdraw`

---

#### `wallet_transactions`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| wallet_id | UUID | NO | - | FK→wallets.id |
| type | ENUM(WalletTransactionType) | NO | - | |
| amount | FLOAT | NO | - | |
| balance_after | FLOAT | NO | - | |
| currency | VARCHAR(10) | NO | 'KES' | |
| description | VARCHAR(500) | YES | - | |
| reference | VARCHAR(100) | YES | - | |
| metadata_json | TEXT | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

#### `savings_goals`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| name | VARCHAR(200) | NO | - | |
| description | TEXT | YES | - | |
| target_amount | FLOAT | NO | - | |
| current_amount | FLOAT | NO | 0.0 | |
| currency | VARCHAR(10) | NO | 'KES' | |
| destination_id | UUID | YES | - | FK→destinations.id |
| target_date | TIMESTAMP(tz) | YES | - | |
| auto_save_enabled | BOOLEAN | NO | false | |
| auto_save_amount | FLOAT | YES | - | |
| auto_save_frequency | VARCHAR(20) | YES | - | |
| interest_rate | FLOAT | NO | 0.0 | |
| interest_earned | FLOAT | NO | 0.0 | |
| is_completed | BOOLEAN | NO | false | |
| completed_at | TIMESTAMP(tz) | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |

**TransactionType Enum:** `deposit`, `withdrawal`, `cashback`, `bonus`, `refund`, `transfer`, `payment`, `interest`

---

#### `transactions` (savings transactions)

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| savings_goal_id | UUID | NO | - | FK→savings_goals.id |
| type | ENUM(TransactionType) | NO | - | |
| amount | FLOAT | NO | - | |
| currency | VARCHAR(10) | NO | 'KES' | |
| description | VARCHAR(500) | YES | - | |
| reference | VARCHAR(100) | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

#### `payment_transactions`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| reference | VARCHAR(50) | NO | - | UNIQUE, INDEX |
| gateway | VARCHAR(20) | NO | - | |
| gateway_reference | VARCHAR(100) | YES | - | |
| transaction_type | VARCHAR(20) | NO | - | |
| amount | FLOAT | NO | - | |
| fee | FLOAT | NO | 0.0 | |
| net_amount | FLOAT | NO | - | |
| currency | VARCHAR(10) | NO | 'KES' | |
| status | VARCHAR(20) | NO | 'pending' | |
| description | VARCHAR(500) | YES | - | |
| metadata_json | TEXT | YES | - | |
| initiated_by | UUID | YES | - | |
| refund_of | UUID | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| completed_at | TIMESTAMP(tz) | YES | - | |

---

#### `payment_methods`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| method_type | VARCHAR(20) | NO | - | |
| label | VARCHAR(100) | NO | - | |
| details_json | TEXT | YES | - | |
| is_default | BOOLEAN | NO | false | |
| is_active | BOOLEAN | NO | true | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

### 5. Guides

#### `tourism_guides`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| first_name | VARCHAR(100) | NO | - | |
| last_name | VARCHAR(100) | NO | - | |
| email | VARCHAR(255) | NO | - | UNIQUE |
| phone | VARCHAR(20) | YES | - | |
| avatar_url | VARCHAR(500) | YES | - | |
| bio | TEXT | YES | - | |
| specializations | TEXT | YES | - | JSON array |
| languages | VARCHAR(300) | NO | - | |
| certifications | TEXT | YES | - | |
| experience_years | INTEGER | NO | 0 | |
| country | VARCHAR(100) | NO | - | |
| city | VARCHAR(100) | NO | - | |
| destinations_covered | TEXT | YES | - | JSON array |
| hourly_rate | FLOAT | NO | - | |
| daily_rate | FLOAT | NO | - | |
| currency | VARCHAR(10) | NO | 'USD' | |
| status | ENUM(GuideStatus) | NO | 'available' | |
| rating | FLOAT | NO | 0.0 | |
| review_count | INTEGER | NO | 0 | |
| total_tours | INTEGER | NO | 0 | |
| is_verified | BOOLEAN | NO | false | |
| is_featured | BOOLEAN | NO | false | |
| max_group_size | INTEGER | NO | 10 | |
| provides_transport | BOOLEAN | NO | false | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

**GuideStatus Enum:** `available`, `booked`, `on_trip`, `on_leave`, `inactive`

---

#### `guide_bookings`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| guide_id | UUID | NO | - | FK→tourism_guides.id |
| booking_id | UUID | NO | - | FK→bookings.id |
| user_id | UUID | NO | - | FK→users.id |
| start_date | TIMESTAMP(tz) | NO | - | |
| end_date | TIMESTAMP(tz) | NO | - | |
| total_cost | FLOAT | NO | - | |
| notes | TEXT | YES | - | |
| status | VARCHAR(20) | NO | 'pending' | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

#### `guide_reviews`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| guide_id | UUID | NO | - | FK→tourism_guides.id |
| user_id | UUID | NO | - | FK→users.id |
| rating | FLOAT | NO | - | |
| title | VARCHAR(200) | YES | - | |
| content | TEXT | YES | - | |
| is_approved | BOOLEAN | NO | false | |
| created_at | TIMESTAMP(tz) | NO | now() | |

---

### 6. Support

#### `tickets`

| Column | Type | Nullable | Default | Constraints |
|--------|------|----------|---------|-------------|
| id | UUID | NO | uuid4() | PK |
| user_id | UUID | NO | - | FK→users.id |
| assigned_to | UUID | YES | - | FK→users.id |
| subject | VARCHAR(300) | NO | - | |
| description | TEXT | NO | - | |
| status | ENUM(TicketStatus) | NO | 'open' | |
| priority | ENUM(TicketPriority) | NO | 'medium' | |
| category | ENUM(TicketCategory) | NO | 'general' | |
| ticket_number | VARCHAR(20) | NO | - | UNIQUE |
| resolved_at | TIMESTAMP(tz) | YES | - | |
| closed_at | TIMESTAMP(tz) | YES | - | |
| satisfaction_rating | INTEGER | YES | - | |
| created_at | TIMESTAMP(tz) | NO | now() | |
| updated_at | TIMESTAMP(tz) | NO | now() | |

**TicketStatus:** `open`, `in_progress`, `waiting_customer`, `waiting_internal`, `resolved`, `closed`
**TicketPriority:** `low`, `medium`, `high`, `urgent`
**TicketCategory:** `booking`, `payment`, `savings`, `account`, `technical`, `guide`, `general`

---

#### `ticket_messages`, `faqs`, `live_chat_sessions`, `chat_messages`

*(See full column definitions in source: `backend/app/models/support.py`)*

Key fields:
- **ticket_messages:** ticket_id (FK), sender_id (FK→users), content, is_internal_note, attachment_url
- **faqs:** question, answer, category, sort_order, is_published, view_count, helpful_count
- **live_chat_sessions:** user_id, agent_id, status (waiting/active/closed), satisfaction_rating
- **chat_messages:** session_id (FK), sender_id, content, message_type

---

### 7. Content & CMS

#### `pages`, `sections`, `media_assets`, `theme_configs`

- **pages:** title, slug (UNIQUE), content, meta_title, meta_description, template, is_published, author_id
- **sections:** page_id (FK), title, content, section_type, sort_order, settings_json, is_visible
- **media_assets:** filename, file_path, file_type, file_size, mime_type, folder, uploaded_by
- **theme_configs:** name (UNIQUE), primary/secondary/accent/background/text colors, font_family, is_active, is_default, custom_css

---

### 8. Community

- **posts:** user_id, title, content, image_url, destination_id, likes_count, comments_count, is_approved, is_featured, is_flagged
- **comments:** post_id (FK), user_id, content, likes_count, is_approved

---

### 9. Analytics

- **analytics_events:** event_type (12 types), user_id, session_id, page_url, device_type, metadata_json
- **ai_insights:** insight_type (5 types), title, description, confidence, impact_score, is_actionable
- **data_reports:** title, report_type, data_json, date_range_start/end, is_scheduled

**EventType:** `page_view`, `search`, `booking_start`, `booking_complete`, `deposit`, `login`, `signup`, `destination_view`, `guide_view`, `ai_recommendation`, `wallet_action`, `support_ticket`

**InsightType:** `trend`, `anomaly`, `recommendation`, `forecast`, `segment`

---

### 10. Rewards

- **tiers:** name (UNIQUE), level, min_savings, cashback_rate, points_multiplier, benefits, color
- **rewards:** name, points_cost, reward_type, value, min_tier, quantity_available, expires_at
- **user_rewards:** user_id (FK), reward_id (FK), redeemed_at, is_used, code

---

### 11. Communications

- **communication_logs:** user_id, template, channels, priority, data_json, results_json, status
- **notification_preferences:** user_id (UNIQUE), email/sms/push/whatsapp_enabled, quiet_hours_start/end
- **notifications:** user_id, title, message, notification_type, is_read, action_url

---

### 12. Enterprise Features

| Table | Key Columns |
|-------|-------------|
| travel_buddy_requests | user_id, destination_id, date_start/end, budget_min/max, interests, max_group |
| buddy_matches | request_id, matched_user_id, match_score, status |
| destination_weather | destination_id, date, temp_high/low, condition, humidity, rain_chance |
| travel_advisories | destination_id, advisory_type, title, severity, valid_from/to |
| user_badges | user_id, badge_type, earned_at, metadata_json |
| savings_streaks | user_id (UNIQUE), current_streak_weeks, longest_streak, xp_total, level |
| group_savings_goals | name, target, current_amount, destination_id, created_by, invite_code (UNIQUE) |
| group_members | group_id, user_id, role, contributed_amount |
| price_alerts | user_id, destination_id, target_price, is_triggered |
| price_history | destination_id, date, price, season_modifier, demand_modifier |
| insurance_policies | booking_id, user_id, tier, coverage_start/end, premium, claim_count |
| carbon_footprints | booking_id, user_id, flight/hotel/car/total_co2, offset_purchased |
| wishlists | user_id, destination_id |
| exchange_rates | from_currency, to_currency, rate |
| referrals | referrer_id, referee_id, referee_email, status, points_awarded |
| recurring_payments | user_id, amount, gateway, frequency, next_run, payment_method_id |

---

## Seed Data Summary

The `seed.py` module populates the database with realistic demo data:

| Entity | Count | Details |
|--------|-------|---------|
| Users | 20 | 12 customers + 8 staff (incl. super_admin, admins, support agents) |
| Destinations | 30+ | Kenya, Tanzania, Uganda, Rwanda, South Africa, Morocco, Egypt, Seychelles, etc. |
| Tourism Guides | 15 | Verified, with specializations and ratings |
| Bookings | 40+ | Various statuses with hotel/flight/car/insurance sub-bookings |
| Wallet Transactions | 50+ | Top-ups, payments, transfers across all gateways |
| Savings Goals | 25+ | Individual and group goals |
| Tickets | 15+ | Various categories and statuses |
| FAQs | 10+ | Covering common customer questions |
| Posts | 10+ | Community content with comments |
| Tiers | 5 | Bronze, Silver, Gold, Platinum, Diamond |
| Rewards | 10+ | Various types and point costs |
| Theme Configs | 5 | Default, Ocean, Sunset, Forest, Midnight |
| Exchange Rates | 7 | KES, USD, EUR, GBP, ZAR, TZS, UGX |

---

*Document generated from TravelSaver V2 codebase analysis — March 2026*
