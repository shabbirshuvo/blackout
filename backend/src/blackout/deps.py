import hashlib
import time
from collections import deque
from collections.abc import Iterator
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session as DbSession

from .config import Settings
from .models import Session, Switch, User, now

SWITCHES = ("registration", "counting")


class Strict(BaseModel):
    """Unknown fields are refused, so nothing else can slip in."""

    model_config = ConfigDict(extra="forbid", strict=True)


def get_db(request: Request) -> Iterator[DbSession]:
    with request.app.state.db() as db:
        yield db


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


Db = Annotated[DbSession, Depends(get_db)]
Config = Annotated[Settings, Depends(get_settings)]


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def optional_user(request: Request, db: Db) -> User | None:
    token = request.cookies.get("session")
    session = db.get(Session, hash_token(token)) if token else None
    if not session or session.expires_at < now():
        return None
    user = db.get(User, session.user_id)
    return user if user and not user.disabled else None


MaybeUser = Annotated[User | None, Depends(optional_user)]


def signed_in(user: MaybeUser) -> User:
    if not user:
        raise HTTPException(401, "login_needed")
    return user


SignedIn = Annotated[User, Depends(signed_in)]


def admin_only(user: SignedIn) -> User:
    if user.role != "admin":
        raise HTTPException(403, "admins_only")
    return user


Admin = Annotated[User, Depends(admin_only)]


class RateLimit:
    """Counts requests per address, only in memory. Good enough for one server process."""

    def __init__(self, name: str, limit: int, seconds: int):
        self.name, self.limit, self.seconds = name, limit, seconds

    def __call__(self, request: Request) -> None:
        if not request.app.state.settings.rate_limits:
            return
        clock, all_hits = time.monotonic(), request.app.state.hits
        # Addresses that have not been here for an hour are forgotten.
        if clock - request.app.state.cleaned > 600:
            request.app.state.cleaned = clock
            for key in [k for k, v in list(all_hits.items()) if not v or v[-1] < clock - 3600]:
                all_hits.pop(key, None)
        address = request.client.host if request.client else ""
        hits = all_hits.setdefault((self.name, address), deque())
        while hits and hits[0] < clock - self.seconds:
            hits.popleft()
        if len(hits) >= self.limit:
            raise HTTPException(429, "too_many_requests")
        hits.append(clock)


def is_on(db: DbSession, name: str) -> bool:
    row = db.get(Switch, name)
    return row.on if row else True
