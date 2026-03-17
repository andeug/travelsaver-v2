"""Make guide_bookings.booking_id nullable.

Revision ID: 003_nullable_guide_booking_id
Revises: 002_add_missing_columns
Create Date: 2026-03-18

The GuideBooking model previously required a foreign-key reference to the
bookings table (UUID(int=0) placeholder was used in the API as a workaround).
Making the column nullable is the cleaner approach: a guide booking is a
standalone service that may or may not be associated with a package booking.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "003_nullable_guide_booking_id"
down_revision: Union[str, None] = "002_add_missing_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop the existing NOT NULL constraint by altering the column to be nullable.
    # The foreign key constraint is preserved; only nullability changes.
    op.alter_column(
        "guide_bookings",
        "booking_id",
        existing_type=sa.UUID(as_uuid=True),
        nullable=True,
    )


def downgrade() -> None:
    # Restore NOT NULL — this will fail if any rows have booking_id = NULL.
    op.alter_column(
        "guide_bookings",
        "booking_id",
        existing_type=sa.UUID(as_uuid=True),
        nullable=False,
    )
