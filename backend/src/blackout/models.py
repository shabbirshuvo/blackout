from datetime import UTC, date, datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, String, Text, TypeDecorator
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def now() -> datetime:
    return datetime.now(UTC)


class UtcTime(TypeDecorator):
    """SQLite drops time zones, so every time is stored and returned as UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value, dialect):
        return value.astimezone(UTC).replace(tzinfo=None) if value else None

    def process_result_value(self, value, dialect):
        return value.replace(tzinfo=UTC) if value else None


class Base(DeclarativeBase):
    type_annotation_map = {datetime: UtcTime}


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(24))
    username_key: Mapped[str] = mapped_column(String(24), unique=True)
    # Hash of the login key. The password itself never reaches the server.
    key_hash: Mapped[str] = mapped_column(String(200))
    role: Mapped[str] = mapped_column(String(10), default="user")
    disabled: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=now)
    # Settings and word lists, encrypted in the browser. Nobody here can read them.
    wrapped_key: Mapped[str | None] = mapped_column(String(80))
    vault: Mapped[str | None] = mapped_column(Text)
    vault_version: Mapped[int] = mapped_column(default=0)


class Session(Base):
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime]


class Usage(Base):
    """One number per day, model version and event. No visitor, no time of day."""

    __tablename__ = "usage"
    day: Mapped[date] = mapped_column(primary_key=True)
    model: Mapped[str] = mapped_column(String(12), primary_key=True)
    event: Mapped[str] = mapped_column(String(12), primary_key=True)
    number: Mapped[int]


class Switch(Base):
    __tablename__ = "switches"
    name: Mapped[str] = mapped_column(String(20), primary_key=True)
    on: Mapped[bool] = mapped_column(Boolean)


class AdminAction(Base):
    __tablename__ = "admin_actions"
    id: Mapped[int] = mapped_column(primary_key=True)
    admin: Mapped[str] = mapped_column(String(24))
    # No name in the text: it must disappear when the account is deleted.
    user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", name="fk_admin_actions_user", ondelete="SET NULL")
    )
    action: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(default=now)
