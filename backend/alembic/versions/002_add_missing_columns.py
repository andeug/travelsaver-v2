"""Add missing columns: group booking fields and user_profiles.preferences.

Revision ID: 002_add_missing_columns
Revises: 001_initial_schema
Create Date: 2026-03-18

These columns were added to the SQLAlchemy models after the initial migration
was written, causing ProgrammingError (UndefinedColumnError) on all endpoints
that touched the bookings or user_profiles tables.

Affected endpoints (now fixed):
  - GET /api/v1/bookings (and all booking sub-routes)
  - GET /api/v1/auth/me
  - GET /api/v1/users
  - GET /api/v1/wallet/balance
  - GET /api/v1/savings
  - GET /api/v1/notifications
  - GET /api/v1/referrals/*
  - GET /api/v1/rewards/*
  - GET /api/v1/admin/*
  - GET /api/v1/support/tickets
  - GET /api/v1/exports/bookings
  - GET /api/v1/wishlist
  - GET /api/v1/price-alerts
  - GET /api/v1/analytics/dashboard/stats
  - GET /api/v1/search/advanced
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "002_add_missing_columns"
down_revision: Union[str, None] = "001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # user_profiles: add preferences JSON column
    op.add_column(
        "user_profiles",
        sa.Column("preferences", sa.JSON(), nullable=True, server_default="{}"),
    )

    # bookings: add group booking columns
    op.add_column(
        "bookings",
        sa.Column("is_group_booking", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "bookings",
        sa.Column("group_status", sa.String(50), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column(
            "parent_booking_id",
            sa.UUID(as_uuid=True),
            sa.ForeignKey("bookings.id"),
            nullable=True,
        ),
    )
    op.add_column(
        "bookings",
        sa.Column("invite_code", sa.String(50), nullable=True, unique=True),
    )
    op.add_column(
        "bookings",
        sa.Column("refund_percentage", sa.Float(), nullable=True),
    )
    op.add_column(
        "bookings",
        sa.Column("refund_amount", sa.Float(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("bookings", "refund_amount")
    op.drop_column("bookings", "refund_percentage")
    op.drop_column("bookings", "invite_code")
    op.drop_column("bookings", "parent_booking_id")
    op.drop_column("bookings", "group_status")
    op.drop_column("bookings", "is_group_booking")
    op.drop_column("user_profiles", "preferences")
