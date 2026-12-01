"""auth: users (sessions and email tokens live in Redis)

Revision ID: 0001_auth
Revises:
Create Date: 2026-11-30
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

import app.core.db

revision: str = "0001_auth"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ts = app.core.db.UTCDateTime


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("email", sa.String(254), nullable=False),
        sa.Column("canonical_email", sa.String(254), nullable=False, unique=True),
        sa.Column("password_hash", sa.String(255)),
        sa.Column("google_sub", sa.String(255), unique=True),
        sa.Column("email_verified_at", ts()),
        sa.Column("role", sa.Enum("user", "admin", name="user_role"), nullable=False),
        sa.Column("plan", sa.Enum("free", "vip", name="user_plan"), nullable=False),
        sa.Column("time_zone", sa.String(64), nullable=False),
        sa.Column("time_zone_changed_at", ts()),
        sa.Column("free_reset_weekday", sa.SmallInteger(), nullable=False),
        sa.Column("created_at", ts(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("users")
    sa.Enum(name="user_plan").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="user_role").drop(op.get_bind(), checkfirst=True)
