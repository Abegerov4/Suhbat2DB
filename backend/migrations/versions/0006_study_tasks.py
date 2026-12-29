"""study_tasks: задания участников пилотного исследования

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-29 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006"
down_revision: str | Sequence[str] | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        "study_tasks",
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("participant_code", sa.String(length=3), nullable=False),
        sa.Column("task_code", sa.String(length=3), nullable=False),
        sa.Column("task_text", sa.Text(), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("success", sa.Boolean(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "participant_code ~ '^P[0-9]{2}$'",
            name=op.f("ck_study_tasks_participant_code"),
        ),
        sa.CheckConstraint("task_code ~ '^T[1-9][0-9]?$'", name=op.f("ck_study_tasks_task_code")),
        sa.ForeignKeyConstraint(
            ["session_id"],
            ["chat_sessions.id"],
            name=op.f("fk_study_tasks_session_id_chat_sessions"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_study_tasks")),
        sa.UniqueConstraint(
            "participant_code", "task_code", name=op.f("uq_study_tasks_participant_code")
        ),
        sa.UniqueConstraint("session_id", name=op.f("uq_study_tasks_session_id")),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table("study_tasks")
