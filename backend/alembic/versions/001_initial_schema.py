"""Initial schema - create all tables.

Revision ID: 001_initial_schema
Revises:
Create Date: 2026-03-17

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "001_initial_schema"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # --- Enum types ---
    userrole_enum = sa.Enum(
        "user", "support_agent", "content_manager", "data_analyst",
        "guide_manager", "finance_manager", "admin", "super_admin",
        name="userrole",
    )
    bookingstatus_enum = sa.Enum(
        "pending", "confirmed", "in_progress", "completed", "cancelled", "refunded",
        name="bookingstatus",
    )
    bookingtype_enum = sa.Enum(
        "trip", "hotel", "flight", "car", "package", "guide",
        name="bookingtype",
    )
    transactiontype_enum = sa.Enum(
        "deposit", "withdrawal", "cashback", "bonus", "refund", "transfer", "payment", "interest",
        name="transactiontype",
    )
    wallettransactiontype_enum = sa.Enum(
        "top_up", "payment", "refund", "cashback", "transfer_in", "transfer_out",
        "savings_deposit", "savings_withdraw",
        name="wallettransactiontype",
    )
    ticketstatus_enum = sa.Enum(
        "open", "in_progress", "waiting_customer", "waiting_internal", "resolved", "closed",
        name="ticketstatus",
    )
    ticketpriority_enum = sa.Enum(
        "low", "medium", "high", "urgent",
        name="ticketpriority",
    )
    ticketcategory_enum = sa.Enum(
        "booking", "payment", "savings", "account", "technical", "guide", "general",
        name="ticketcategory",
    )
    guidestatus_enum = sa.Enum(
        "available", "booked", "on_trip", "on_leave", "inactive",
        name="guidestatus",
    )
    eventtype_enum = sa.Enum(
        "page_view", "search", "booking_start", "booking_complete", "deposit",
        "login", "signup", "destination_view", "guide_view", "ai_recommendation",
        "wallet_action", "support_ticket",
        name="eventtype",
    )
    insighttype_enum = sa.Enum(
        "trend", "anomaly", "recommendation", "forecast", "segment",
        name="insighttype",
    )

    # ==================== USERS ====================
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("email", sa.String(255), unique=True, index=True, nullable=False),
        sa.Column("hashed_password", sa.String(255), nullable=False),
        sa.Column("first_name", sa.String(100), nullable=False),
        sa.Column("last_name", sa.String(100), nullable=False),
        sa.Column("role", userrole_enum, server_default="user"),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("is_verified", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_2fa_enabled", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("last_login", sa.DateTime(timezone=True), nullable=True),
        sa.Column("login_count", sa.Integer(), server_default="0"),
        sa.Column("failed_login_attempts", sa.Integer(), server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== USER PROFILES ====================
    op.create_table(
        "user_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("avatar_url", sa.String(500), nullable=True),
        sa.Column("country", sa.String(100), nullable=True),
        sa.Column("city", sa.String(100), nullable=True),
        sa.Column("address", sa.Text(), nullable=True),
        sa.Column("date_of_birth", sa.DateTime(), nullable=True),
        sa.Column("passport_number", sa.String(50), nullable=True),
        sa.Column("nationality", sa.String(100), nullable=True),
        sa.Column("tier", sa.String(20), server_default="bronze"),
        sa.Column("total_savings", sa.Float(), server_default="0.0"),
        sa.Column("cashback_earned", sa.Float(), server_default="0.0"),
        sa.Column("points_balance", sa.Integer(), server_default="0"),
        sa.Column("travel_preferences", sa.Text(), nullable=True),
        sa.Column("preferred_climate", sa.String(50), nullable=True),
        sa.Column("budget_range", sa.String(50), nullable=True),
        sa.Column("preferred_languages", sa.String(200), nullable=True),
        sa.Column("dietary_restrictions", sa.String(200), nullable=True),
        sa.Column("accessibility_needs", sa.Text(), nullable=True),
        sa.Column("emergency_contact_name", sa.String(200), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(20), nullable=True),
        sa.Column("referral_code", sa.String(20), unique=True, nullable=True),
        sa.Column("referred_by", sa.String(20), nullable=True),
    )

    # ==================== STAFF PROFILES ====================
    op.create_table(
        "staff_profiles",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("department", sa.String(100), nullable=False),
        sa.Column("position", sa.String(100), nullable=False),
        sa.Column("employee_id", sa.String(50), unique=True),
        sa.Column("hire_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("permissions", sa.Text(), nullable=True),
        sa.Column("max_ticket_capacity", sa.Integer(), server_default="20"),
        sa.Column("active_tickets", sa.Integer(), server_default="0"),
        sa.Column("resolved_tickets_count", sa.Integer(), server_default="0"),
        sa.Column("average_resolution_time", sa.Float(), server_default="0.0"),
        sa.Column("satisfaction_rating", sa.Float(), server_default="0.0"),
        sa.Column("is_available", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("shift_start", sa.String(10), nullable=True),
        sa.Column("shift_end", sa.String(10), nullable=True),
    )

    # ==================== ACTIVITY LOGS ====================
    op.create_table(
        "activity_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("resource_type", sa.String(50), nullable=True),
        sa.Column("resource_id", sa.String(100), nullable=True),
        sa.Column("details", sa.Text(), nullable=True),
        sa.Column("ip_address", sa.String(45), nullable=True),
        sa.Column("user_agent", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TWO FACTOR AUTH ====================
    op.create_table(
        "two_factor_auth",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("secret_key", sa.String(32), nullable=False),
        sa.Column("is_enabled", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("backup_codes", sa.Text(), nullable=True),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== DESTINATIONS ====================
    op.create_table(
        "destinations",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("slug", sa.String(250), unique=True, index=True),
        sa.Column("country", sa.String(100), nullable=False),
        sa.Column("continent", sa.String(50), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("short_description", sa.String(500)),
        sa.Column("price_from", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), server_default="USD"),
        sa.Column("min_tier", sa.String(20), server_default="bronze"),
        sa.Column("rating", sa.Float(), server_default="0.0"),
        sa.Column("review_count", sa.Integer(), server_default="0"),
        sa.Column("climate", sa.String(50), nullable=True),
        sa.Column("best_season", sa.String(100), nullable=True),
        sa.Column("safety_score", sa.Float(), server_default="0.0"),
        sa.Column("visa_required", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("visa_info", sa.Text(), nullable=True),
        sa.Column("activities", sa.Text(), nullable=True),
        sa.Column("tags", sa.String(500), nullable=True),
        sa.Column("is_featured", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("timezone_name", sa.String(50), nullable=True),
        sa.Column("local_currency", sa.String(10), nullable=True),
        sa.Column("language", sa.String(100), nullable=True),
        sa.Column("avg_daily_cost", sa.Float(), nullable=True),
        sa.Column("health_advisory", sa.Text(), nullable=True),
        sa.Column("local_emergency_number", sa.String(20), nullable=True),
        sa.Column("airport_code", sa.String(10), nullable=True),
        sa.Column("popularity_score", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== DESTINATION IMAGES ====================
    op.create_table(
        "destination_images",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("url", sa.String(500), nullable=False),
        sa.Column("alt_text", sa.String(200), nullable=True),
        sa.Column("is_primary", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("sort_order", sa.Integer(), server_default="0"),
    )

    # ==================== REVIEWS ====================
    op.create_table(
        "reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("rating", sa.Float(), nullable=False),
        sa.Column("title", sa.String(200), nullable=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("is_approved", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("helpful_count", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== BOOKINGS ====================
    op.create_table(
        "bookings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=True),
        sa.Column("booking_type", bookingtype_enum, server_default="trip"),
        sa.Column("status", bookingstatus_enum, server_default="pending"),
        sa.Column("total_amount", sa.Float(), nullable=False),
        sa.Column("paid_amount", sa.Float(), server_default="0.0"),
        sa.Column("currency", sa.String(10), server_default="USD"),
        sa.Column("start_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("travelers_count", sa.Integer(), server_default="1"),
        sa.Column("special_requests", sa.Text(), nullable=True),
        sa.Column("booking_reference", sa.String(50), unique=True, nullable=True),
        sa.Column("payment_method", sa.String(50), nullable=True),
        sa.Column("payment_reference", sa.String(200), nullable=True),
        sa.Column("cancellation_reason", sa.Text(), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cashback_earned", sa.Float(), server_default="0.0"),
        sa.Column("points_earned", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== HOTEL BOOKINGS ====================
    op.create_table(
        "hotel_bookings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), unique=True, nullable=False),
        sa.Column("hotel_name", sa.String(300), nullable=False),
        sa.Column("hotel_address", sa.Text(), nullable=True),
        sa.Column("hotel_star_rating", sa.Integer(), server_default="3"),
        sa.Column("room_type", sa.String(100), server_default="Standard"),
        sa.Column("room_count", sa.Integer(), server_default="1"),
        sa.Column("check_in_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("check_out_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("nights", sa.Integer(), nullable=False),
        sa.Column("price_per_night", sa.Float(), nullable=False),
        sa.Column("includes_breakfast", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("includes_airport_transfer", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("amenities", sa.Text(), nullable=True),
        sa.Column("confirmation_number", sa.String(100), nullable=True),
        sa.Column("hotel_phone", sa.String(20), nullable=True),
        sa.Column("hotel_email", sa.String(200), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
    )

    # ==================== FLIGHT BOOKINGS ====================
    op.create_table(
        "flight_bookings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), unique=True, nullable=False),
        sa.Column("airline", sa.String(200), nullable=False),
        sa.Column("flight_number", sa.String(20), nullable=False),
        sa.Column("departure_airport", sa.String(10), nullable=False),
        sa.Column("arrival_airport", sa.String(10), nullable=False),
        sa.Column("departure_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("arrival_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("cabin_class", sa.String(20), server_default="economy"),
        sa.Column("seat_number", sa.String(10), nullable=True),
        sa.Column("baggage_allowance", sa.String(50), nullable=True),
        sa.Column("is_round_trip", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("return_flight_number", sa.String(20), nullable=True),
        sa.Column("return_departure_time", sa.DateTime(timezone=True), nullable=True),
        sa.Column("return_arrival_time", sa.DateTime(timezone=True), nullable=True),
        sa.Column("pnr_code", sa.String(20), nullable=True),
        sa.Column("e_ticket_number", sa.String(50), nullable=True),
        sa.Column("price", sa.Float(), nullable=False),
    )

    # ==================== CAR BOOKINGS ====================
    op.create_table(
        "car_bookings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), unique=True, nullable=False),
        sa.Column("provider", sa.String(200), nullable=False),
        sa.Column("vehicle_type", sa.String(100), nullable=False),
        sa.Column("vehicle_model", sa.String(200), nullable=True),
        sa.Column("pickup_location", sa.String(300), nullable=False),
        sa.Column("dropoff_location", sa.String(300), nullable=False),
        sa.Column("pickup_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("dropoff_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("daily_rate", sa.Float(), nullable=False),
        sa.Column("total_days", sa.Integer(), nullable=False),
        sa.Column("includes_insurance", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("includes_gps", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("fuel_policy", sa.String(50), server_default="full-to-full"),
        sa.Column("driver_age_min", sa.Integer(), server_default="21"),
        sa.Column("confirmation_number", sa.String(100), nullable=True),
    )

    # ==================== TRAVEL INSURANCE ====================
    op.create_table(
        "travel_insurance",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), unique=True, nullable=False),
        sa.Column("plan_name", sa.String(100), nullable=False),
        sa.Column("coverage_type", sa.String(50), nullable=False),
        sa.Column("premium_amount", sa.Float(), nullable=False),
        sa.Column("coverage_amount", sa.Float(), nullable=False),
        sa.Column("includes_medical", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("includes_cancellation", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("includes_baggage", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("includes_flight_delay", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("policy_number", sa.String(50), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== WALLETS ====================
    op.create_table(
        "wallets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("balance", sa.Float(), server_default="0.0"),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("is_frozen", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("daily_limit", sa.Float(), server_default="500000.0"),
        sa.Column("monthly_limit", sa.Float(), server_default="5000000.0"),
        sa.Column("total_deposited", sa.Float(), server_default="0.0"),
        sa.Column("total_withdrawn", sa.Float(), server_default="0.0"),
        sa.Column("total_spent", sa.Float(), server_default="0.0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== WALLET TRANSACTIONS ====================
    op.create_table(
        "wallet_transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("wallet_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("wallets.id"), nullable=False),
        sa.Column("type", wallettransactiontype_enum, nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("balance_after", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("reference", sa.String(100), nullable=True),
        sa.Column("metadata_json", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== SAVINGS GOALS ====================
    op.create_table(
        "savings_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("target_amount", sa.Float(), nullable=False),
        sa.Column("current_amount", sa.Float(), server_default="0.0"),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=True),
        sa.Column("target_date", sa.DateTime(timezone=True), nullable=True),
        sa.Column("auto_save_enabled", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("auto_save_amount", sa.Float(), nullable=True),
        sa.Column("auto_save_frequency", sa.String(20), nullable=True),
        sa.Column("interest_rate", sa.Float(), server_default="0.0"),
        sa.Column("interest_earned", sa.Float(), server_default="0.0"),
        sa.Column("is_completed", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TRANSACTIONS (savings) ====================
    op.create_table(
        "transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("savings_goal_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("savings_goals.id"), nullable=False),
        sa.Column("type", transactiontype_enum, nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("reference", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== PAYMENT TRANSACTIONS ====================
    op.create_table(
        "payment_transactions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("reference", sa.String(50), unique=True, index=True, nullable=False),
        sa.Column("gateway", sa.String(20), nullable=False),
        sa.Column("gateway_reference", sa.String(100), nullable=True),
        sa.Column("transaction_type", sa.String(20), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("fee", sa.Float(), server_default="0.0"),
        sa.Column("net_amount", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("status", sa.String(20), server_default="pending"),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("metadata_json", sa.Text(), nullable=True),
        sa.Column("initiated_by", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("refund_of", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )

    # ==================== PAYMENT METHODS ====================
    op.create_table(
        "payment_methods",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("method_type", sa.String(20), nullable=False),
        sa.Column("label", sa.String(100), nullable=False),
        sa.Column("details_json", sa.Text(), nullable=True),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TIERS ====================
    op.create_table(
        "tiers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(50), unique=True, nullable=False),
        sa.Column("level", sa.Integer(), nullable=False),
        sa.Column("min_savings", sa.Float(), nullable=False),
        sa.Column("cashback_rate", sa.Float(), nullable=False),
        sa.Column("points_multiplier", sa.Float(), server_default="1.0"),
        sa.Column("benefits", sa.Text(), nullable=True),
        sa.Column("color", sa.String(20), server_default="'#CD7F32'"),
        sa.Column("icon", sa.String(50), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
    )

    # ==================== REWARDS ====================
    op.create_table(
        "rewards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("points_cost", sa.Integer(), nullable=False),
        sa.Column("reward_type", sa.String(50), nullable=False),
        sa.Column("value", sa.Float(), server_default="0.0"),
        sa.Column("min_tier", sa.String(20), server_default="bronze"),
        sa.Column("quantity_available", sa.Integer(), server_default="-1"),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== USER REWARDS ====================
    op.create_table(
        "user_rewards",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("reward_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("rewards.id"), nullable=False),
        sa.Column("redeemed_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("is_used", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("code", sa.String(50), nullable=True),
    )

    # ==================== NOTIFICATIONS ====================
    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("notification_type", sa.String(50), server_default="info"),
        sa.Column("is_read", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("action_url", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== FAQS ====================
    op.create_table(
        "faqs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("question", sa.Text(), nullable=False),
        sa.Column("answer", sa.Text(), nullable=False),
        sa.Column("category", sa.String(50), server_default="general"),
        sa.Column("sort_order", sa.Integer(), server_default="0"),
        sa.Column("is_published", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("view_count", sa.Integer(), server_default="0"),
        sa.Column("helpful_count", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TICKETS ====================
    op.create_table(
        "tickets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("assigned_to", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("subject", sa.String(300), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("status", ticketstatus_enum, server_default="open"),
        sa.Column("priority", ticketpriority_enum, server_default="medium"),
        sa.Column("category", ticketcategory_enum, server_default="general"),
        sa.Column("ticket_number", sa.String(20), unique=True, nullable=False),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("satisfaction_rating", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TICKET MESSAGES ====================
    op.create_table(
        "ticket_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("ticket_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tickets.id"), nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("is_internal_note", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("attachment_url", sa.String(500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== LIVE CHAT SESSIONS ====================
    op.create_table(
        "live_chat_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("agent_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("status", sa.String(20), server_default="waiting"),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("satisfaction_rating", sa.Integer(), nullable=True),
    )

    # ==================== CHAT MESSAGES ====================
    op.create_table(
        "chat_messages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("session_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("live_chat_sessions.id"), nullable=False),
        sa.Column("sender_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("message_type", sa.String(20), server_default="text"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== TOURISM GUIDES ====================
    op.create_table(
        "tourism_guides",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("first_name", sa.String(100), nullable=False),
        sa.Column("last_name", sa.String(100), nullable=False),
        sa.Column("email", sa.String(255), unique=True),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("avatar_url", sa.String(500), nullable=True),
        sa.Column("bio", sa.Text(), nullable=True),
        sa.Column("specializations", sa.Text(), nullable=True),
        sa.Column("languages", sa.String(300), nullable=False),
        sa.Column("certifications", sa.Text(), nullable=True),
        sa.Column("experience_years", sa.Integer(), server_default="0"),
        sa.Column("country", sa.String(100), nullable=False),
        sa.Column("city", sa.String(100), nullable=False),
        sa.Column("destinations_covered", sa.Text(), nullable=True),
        sa.Column("hourly_rate", sa.Float(), nullable=False),
        sa.Column("daily_rate", sa.Float(), nullable=False),
        sa.Column("currency", sa.String(10), server_default="USD"),
        sa.Column("status", guidestatus_enum, server_default="available"),
        sa.Column("rating", sa.Float(), server_default="0.0"),
        sa.Column("review_count", sa.Integer(), server_default="0"),
        sa.Column("total_tours", sa.Integer(), server_default="0"),
        sa.Column("is_verified", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_featured", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("max_group_size", sa.Integer(), server_default="10"),
        sa.Column("provides_transport", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== GUIDE BOOKINGS ====================
    op.create_table(
        "guide_bookings",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("guide_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tourism_guides.id"), nullable=False),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("start_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("total_cost", sa.Float(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("status", sa.String(20), server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== GUIDE REVIEWS ====================
    op.create_table(
        "guide_reviews",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("guide_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("tourism_guides.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("rating", sa.Float(), nullable=False),
        sa.Column("title", sa.String(200), nullable=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("is_approved", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== PAGES (CMS) ====================
    op.create_table(
        "pages",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("slug", sa.String(300), unique=True, index=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("meta_title", sa.String(200), nullable=True),
        sa.Column("meta_description", sa.String(500), nullable=True),
        sa.Column("template", sa.String(50), server_default="default"),
        sa.Column("is_published", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("author_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("sort_order", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== SECTIONS (CMS) ====================
    op.create_table(
        "sections",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("page_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("pages.id"), nullable=False),
        sa.Column("title", sa.String(300), nullable=True),
        sa.Column("content", sa.Text(), nullable=True),
        sa.Column("section_type", sa.String(50), server_default="text"),
        sa.Column("sort_order", sa.Integer(), server_default="0"),
        sa.Column("settings_json", sa.Text(), nullable=True),
        sa.Column("is_visible", sa.Boolean(), server_default=sa.text("true")),
    )

    # ==================== MEDIA ASSETS ====================
    op.create_table(
        "media_assets",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("filename", sa.String(300), nullable=False),
        sa.Column("original_filename", sa.String(300), nullable=False),
        sa.Column("file_path", sa.String(500), nullable=False),
        sa.Column("file_type", sa.String(50), nullable=False),
        sa.Column("file_size", sa.Integer(), nullable=False),
        sa.Column("mime_type", sa.String(100)),
        sa.Column("alt_text", sa.String(300), nullable=True),
        sa.Column("width", sa.Integer(), nullable=True),
        sa.Column("height", sa.Integer(), nullable=True),
        sa.Column("uploaded_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("folder", sa.String(200), server_default="general"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== THEME CONFIGS ====================
    op.create_table(
        "theme_configs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(50), unique=True, nullable=False),
        sa.Column("display_name", sa.String(100), nullable=False),
        sa.Column("primary_color", sa.String(20), nullable=False),
        sa.Column("secondary_color", sa.String(20), nullable=False),
        sa.Column("accent_color", sa.String(20), nullable=False),
        sa.Column("background_color", sa.String(20), nullable=False),
        sa.Column("text_color", sa.String(20), nullable=False),
        sa.Column("sidebar_color", sa.String(20), nullable=True),
        sa.Column("header_color", sa.String(20), nullable=True),
        sa.Column("font_family", sa.String(100), server_default="Inter"),
        sa.Column("border_radius", sa.String(10), server_default="8px"),
        sa.Column("logo_url", sa.String(500), nullable=True),
        sa.Column("favicon_url", sa.String(500), nullable=True),
        sa.Column("custom_css", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_default", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== ANALYTICS EVENTS ====================
    op.create_table(
        "analytics_events",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("event_type", eventtype_enum, nullable=False),
        sa.Column("user_id", sa.String(100), nullable=True),
        sa.Column("session_id", sa.String(100), nullable=True),
        sa.Column("page_url", sa.String(500), nullable=True),
        sa.Column("referrer", sa.String(500), nullable=True),
        sa.Column("device_type", sa.String(20), nullable=True),
        sa.Column("browser", sa.String(50), nullable=True),
        sa.Column("country", sa.String(100), nullable=True),
        sa.Column("city", sa.String(100), nullable=True),
        sa.Column("metadata_json", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== AI INSIGHTS ====================
    op.create_table(
        "ai_insights",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("insight_type", insighttype_enum, nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("data_json", sa.Text(), nullable=True),
        sa.Column("confidence", sa.Float(), server_default="0.0"),
        sa.Column("impact_score", sa.Float(), server_default="0.0"),
        sa.Column("category", sa.String(50), nullable=False),
        sa.Column("is_actionable", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("is_read", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== DATA REPORTS ====================
    op.create_table(
        "data_reports",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("report_type", sa.String(50), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("data_json", sa.Text(), nullable=False),
        sa.Column("generated_by", sa.String(100), nullable=True),
        sa.Column("date_range_start", sa.DateTime(timezone=True)),
        sa.Column("date_range_end", sa.DateTime(timezone=True)),
        sa.Column("is_scheduled", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("schedule_cron", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== POSTS (Community) ====================
    op.create_table(
        "posts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("image_url", sa.String(500), nullable=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=True),
        sa.Column("likes_count", sa.Integer(), server_default="0"),
        sa.Column("comments_count", sa.Integer(), server_default="0"),
        sa.Column("is_approved", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("is_featured", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("is_flagged", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== COMMENTS ====================
    op.create_table(
        "comments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("post_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("posts.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("likes_count", sa.Integer(), server_default="0"),
        sa.Column("is_approved", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== COMMUNICATION LOGS ====================
    op.create_table(
        "communication_logs",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("template", sa.String(50)),
        sa.Column("channels", sa.Text(), nullable=True),
        sa.Column("priority", sa.String(20), server_default="medium"),
        sa.Column("data_json", sa.Text(), nullable=True),
        sa.Column("results_json", sa.Text(), nullable=True),
        sa.Column("status", sa.String(20), server_default="sent"),
        sa.Column("scheduled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== NOTIFICATION PREFERENCES ====================
    op.create_table(
        "notification_preferences",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("email_enabled", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("sms_enabled", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("push_enabled", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("whatsapp_enabled", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("marketing_enabled", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("booking_alerts", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("payment_alerts", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("savings_alerts", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("community_alerts", sa.Boolean(), server_default=sa.text("true")),
        sa.Column("quiet_hours_start", sa.String(5), server_default="22:00"),
        sa.Column("quiet_hours_end", sa.String(5), server_default="07:00"),
    )

    # ==================== ENTERPRISE: TRAVEL BUDDY REQUESTS ====================
    op.create_table(
        "travel_buddy_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=True),
        sa.Column("date_start", sa.DateTime(timezone=True), nullable=True),
        sa.Column("date_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column("budget_min", sa.Float(), server_default="0"),
        sa.Column("budget_max", sa.Float(), server_default="0"),
        sa.Column("interests", sa.Text(), nullable=True),
        sa.Column("max_group", sa.Integer(), server_default="4"),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("status", sa.String(20), server_default="active"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== BUDDY MATCHES ====================
    op.create_table(
        "buddy_matches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("request_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("travel_buddy_requests.id"), nullable=False),
        sa.Column("matched_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("match_score", sa.Float(), server_default="0"),
        sa.Column("status", sa.String(20), server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== DESTINATION WEATHER ====================
    op.create_table(
        "destination_weather",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("temp_high", sa.Float(), nullable=False),
        sa.Column("temp_low", sa.Float(), nullable=False),
        sa.Column("condition", sa.String(50), nullable=False),
        sa.Column("humidity", sa.Float(), server_default="0"),
        sa.Column("wind_speed", sa.Float(), server_default="0"),
        sa.Column("rain_chance", sa.Float(), server_default="0"),
    )

    # ==================== TRAVEL ADVISORIES ====================
    op.create_table(
        "travel_advisories",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("advisory_type", sa.String(50), nullable=False),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("severity", sa.String(20), server_default="low"),
        sa.Column("valid_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("valid_to", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== USER BADGES ====================
    op.create_table(
        "user_badges",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("badge_type", sa.String(50), nullable=False),
        sa.Column("earned_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("metadata_json", sa.Text(), nullable=True),
    )

    # ==================== SAVINGS STREAKS ====================
    op.create_table(
        "savings_streaks",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), unique=True, nullable=False),
        sa.Column("current_streak_weeks", sa.Integer(), server_default="0"),
        sa.Column("longest_streak", sa.Integer(), server_default="0"),
        sa.Column("last_deposit_week", sa.String(10), nullable=True),
        sa.Column("xp_total", sa.Integer(), server_default="0"),
        sa.Column("level", sa.String(30), server_default="Beginner Traveler"),
    )

    # ==================== GROUP SAVINGS GOALS ====================
    op.create_table(
        "group_savings_goals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("target", sa.Float(), nullable=False),
        sa.Column("current_amount", sa.Float(), server_default="0"),
        sa.Column("currency", sa.String(10), server_default="KES"),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=True),
        sa.Column("deadline", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("invite_code", sa.String(20), unique=True, nullable=False),
        sa.Column("status", sa.String(20), server_default="active"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== GROUP MEMBERS ====================
    op.create_table(
        "group_members",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("group_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("group_savings_goals.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("role", sa.String(20), server_default="member"),
        sa.Column("contributed_amount", sa.Float(), server_default="0"),
        sa.Column("joined_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== PRICE ALERTS ====================
    op.create_table(
        "price_alerts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("target_price", sa.Float(), nullable=False),
        sa.Column("current_price", sa.Float(), server_default="0"),
        sa.Column("is_triggered", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== PRICE HISTORY ====================
    op.create_table(
        "price_history",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("price", sa.Float(), nullable=False),
        sa.Column("season_modifier", sa.Float(), server_default="1.0"),
        sa.Column("demand_modifier", sa.Float(), server_default="1.0"),
    )

    # ==================== INSURANCE POLICIES ====================
    op.create_table(
        "insurance_policies",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("tier", sa.String(20), nullable=False),
        sa.Column("coverage_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("coverage_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("premium", sa.Float(), nullable=False),
        sa.Column("status", sa.String(20), server_default="active"),
        sa.Column("claim_count", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== CARBON FOOTPRINTS ====================
    op.create_table(
        "carbon_footprints",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("booking_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("bookings.id"), nullable=False),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("flight_co2", sa.Float(), server_default="0"),
        sa.Column("hotel_co2", sa.Float(), server_default="0"),
        sa.Column("car_co2", sa.Float(), server_default="0"),
        sa.Column("total_co2", sa.Float(), server_default="0"),
        sa.Column("offset_purchased", sa.Boolean(), server_default=sa.text("false")),
        sa.Column("offset_amount", sa.Float(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== WISHLISTS ====================
    op.create_table(
        "wishlists",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("destination_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("destinations.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== EXCHANGE RATES ====================
    op.create_table(
        "exchange_rates",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("from_currency", sa.String(10), nullable=False),
        sa.Column("to_currency", sa.String(10), nullable=False),
        sa.Column("rate", sa.Float(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== REFERRALS ====================
    op.create_table(
        "referrals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("referrer_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("referee_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("referee_email", sa.String(255), nullable=False),
        sa.Column("status", sa.String(20), server_default="pending"),
        sa.Column("points_awarded", sa.Integer(), server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # ==================== RECURRING PAYMENTS ====================
    op.create_table(
        "recurring_payments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("amount", sa.Float(), nullable=False),
        sa.Column("gateway", sa.String(20), nullable=False),
        sa.Column("frequency", sa.String(20), nullable=False),
        sa.Column("next_run", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.String(20), server_default="active"),
        sa.Column("payment_method_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("payment_methods.id"), nullable=True),
        sa.Column("description", sa.String(200), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

    # --- Indexes for performance ---
    op.create_index("ix_activity_logs_user_id", "activity_logs", ["user_id"])
    op.create_index("ix_activity_logs_created_at", "activity_logs", ["created_at"])
    op.create_index("ix_bookings_user_id", "bookings", ["user_id"])
    op.create_index("ix_bookings_status", "bookings", ["status"])
    op.create_index("ix_bookings_created_at", "bookings", ["created_at"])
    op.create_index("ix_wallet_transactions_wallet_id", "wallet_transactions", ["wallet_id"])
    op.create_index("ix_wallet_transactions_created_at", "wallet_transactions", ["created_at"])
    op.create_index("ix_transactions_savings_goal_id", "transactions", ["savings_goal_id"])
    op.create_index("ix_notifications_user_id", "notifications", ["user_id"])
    op.create_index("ix_notifications_is_read", "notifications", ["is_read"])
    op.create_index("ix_tickets_user_id", "tickets", ["user_id"])
    op.create_index("ix_tickets_status", "tickets", ["status"])
    op.create_index("ix_analytics_events_event_type", "analytics_events", ["event_type"])
    op.create_index("ix_analytics_events_created_at", "analytics_events", ["created_at"])
    op.create_index("ix_posts_user_id", "posts", ["user_id"])
    op.create_index("ix_communication_logs_user_id", "communication_logs", ["user_id"])
    op.create_index("ix_price_alerts_user_id", "price_alerts", ["user_id"])
    op.create_index("ix_price_history_destination_id", "price_history", ["destination_id"])
    op.create_index("ix_referrals_referrer_id", "referrals", ["referrer_id"])
    op.create_index("ix_recurring_payments_next_run", "recurring_payments", ["next_run"])


def downgrade() -> None:
    # Drop tables in reverse dependency order
    op.drop_table("recurring_payments")
    op.drop_table("referrals")
    op.drop_table("exchange_rates")
    op.drop_table("wishlists")
    op.drop_table("carbon_footprints")
    op.drop_table("insurance_policies")
    op.drop_table("price_history")
    op.drop_table("price_alerts")
    op.drop_table("group_members")
    op.drop_table("group_savings_goals")
    op.drop_table("savings_streaks")
    op.drop_table("user_badges")
    op.drop_table("travel_advisories")
    op.drop_table("destination_weather")
    op.drop_table("buddy_matches")
    op.drop_table("travel_buddy_requests")
    op.drop_table("notification_preferences")
    op.drop_table("communication_logs")
    op.drop_table("comments")
    op.drop_table("posts")
    op.drop_table("data_reports")
    op.drop_table("ai_insights")
    op.drop_table("analytics_events")
    op.drop_table("theme_configs")
    op.drop_table("media_assets")
    op.drop_table("sections")
    op.drop_table("pages")
    op.drop_table("guide_reviews")
    op.drop_table("guide_bookings")
    op.drop_table("tourism_guides")
    op.drop_table("chat_messages")
    op.drop_table("live_chat_sessions")
    op.drop_table("ticket_messages")
    op.drop_table("tickets")
    op.drop_table("faqs")
    op.drop_table("notifications")
    op.drop_table("user_rewards")
    op.drop_table("rewards")
    op.drop_table("tiers")
    op.drop_table("payment_methods")
    op.drop_table("payment_transactions")
    op.drop_table("transactions")
    op.drop_table("savings_goals")
    op.drop_table("wallet_transactions")
    op.drop_table("wallets")
    op.drop_table("travel_insurance")
    op.drop_table("car_bookings")
    op.drop_table("flight_bookings")
    op.drop_table("hotel_bookings")
    op.drop_table("bookings")
    op.drop_table("reviews")
    op.drop_table("destination_images")
    op.drop_table("destinations")
    op.drop_table("two_factor_auth")
    op.drop_table("activity_logs")
    op.drop_table("staff_profiles")
    op.drop_table("user_profiles")
    op.drop_table("users")

    # Drop enum types
    sa.Enum(name="userrole").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="bookingstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="bookingtype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="transactiontype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="wallettransactiontype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="ticketstatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="ticketpriority").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="ticketcategory").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="guidestatus").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="eventtype").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="insighttype").drop(op.get_bind(), checkfirst=True)
