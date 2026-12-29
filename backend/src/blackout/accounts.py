import base64
import json
import secrets
from datetime import timedelta
from threading import Semaphore
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import Field, StringConstraints
from sqlalchemy import delete, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session as DbSession

from .config import Settings
from .deps import Config, Db, MaybeUser, RateLimit, SignedIn, Strict, hash_token, is_on
from .keys import LoginKey, Sealed, WrappedKey
from .models import Session, User, now
from .usage import cleaned_files

router = APIRouter(prefix="/api", tags=["account"])

# The browser already did the slow part, so a small setting is enough and saves memory.
hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1)
# Every check needs 19 MB. One at a time keeps the memory small, and each one is quick.
few = Semaphore(1)
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(16))

Username = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{3,24}$")]


class NewAccount(Strict):
    username: Username
    key: LoginKey
    wrapped_key: WrappedKey
    data: Sealed


class Login(Strict):
    username: Username
    key: LoginKey


class KeyChange(Strict):
    old_key: LoginKey
    new_key: LoginKey
    wrapped_key: WrappedKey


class Confirm(Strict):
    key: LoginKey


class Vault(Strict):
    wrapped_key: WrappedKey
    data: Sealed
    version: int = Field(ge=0, le=2**31)


def make_hash(key: str) -> str:
    with few:
        return hasher.hash(key)


def matches(key_hash: str, key: str) -> bool:
    try:
        with few:
            return hasher.verify(key_hash, key)
    except (VerificationError, InvalidHashError):
        return False


def end_sessions(db: DbSession, user: User) -> None:
    db.execute(delete(Session).where(Session.user_id == user.id))


def start_session(db: DbSession, user: User, response: Response, config: Settings) -> None:
    token = secrets.token_urlsafe(32)
    db.execute(delete(Session).where(Session.expires_at < now()))
    expires = now() + timedelta(days=config.session_days)
    db.add(Session(token_hash=hash_token(token), user_id=user.id, expires_at=expires))
    db.commit()
    response.set_cookie(
        "session",
        token,
        max_age=config.session_days * 86400,
        httponly=True,
        samesite="strict",
        secure=config.secure_cookies,
    )


def show(user: User) -> dict:
    vault = {"wrapped_key": user.wrapped_key, "data": user.vault, "version": user.vault_version}
    return {
        "username": user.username,
        "role": user.role,
        "vault": vault if user.vault else None,
    }


def imprint(config: Settings) -> str | None:
    """Name and address, turned around and encoded so that simple collectors find nothing."""
    address = [line.strip() for line in config.site_imprint_address.split("|") if line.strip()]
    if not (config.site_imprint_name and address and config.site_imprint_email):
        return None
    details = {
        "name": config.site_imprint_name,
        "address": address,
        "email": config.site_imprint_email,
        "hosting": config.site_hosting,
    }
    return base64.b64encode(json.dumps(details, ensure_ascii=False)[::-1].encode()).decode()


@router.get("/start")
def start(user: MaybeUser, db: Db, config: Config) -> dict:
    """Everything the page needs, in one request, so that none is left for later."""
    return {
        "account": show(user) if user else None,
        "registration": is_on(db, "registration"),
        "imprint": imprint(config),
        "cleaned": cleaned_files(db),
    }


@router.post("/register", status_code=201, dependencies=[Depends(RateLimit("register", 5, 3600))])
def register(body: NewAccount, db: Db, response: Response, config: Config) -> dict:
    if not is_on(db, "registration"):
        raise HTTPException(403, "registration_closed")
    user = User(
        username=body.username,
        username_key=body.username.lower(),
        key_hash=make_hash(body.key),
        wrapped_key=body.wrapped_key,
        vault=body.data,
        vault_version=1,
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "name_taken") from None
    start_session(db, user, response, config)
    return show(user)


@router.post("/login", dependencies=[Depends(RateLimit("login", 10, 300))])
def login(body: Login, db: Db, response: Response, config: Config) -> dict:
    user = db.scalar(select(User).where(User.username_key == body.username.lower()))
    # Always check a hash, so the answer takes equally long for unknown names.
    correct = matches(user.key_hash if user else DUMMY_HASH, body.key)
    if not user or not correct:
        raise HTTPException(401, "wrong_login")
    if user.disabled:
        raise HTTPException(403, "account_disabled")
    start_session(db, user, response, config)
    return show(user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Db) -> None:
    if token := request.cookies.get("session"):
        db.execute(delete(Session).where(Session.token_hash == hash_token(token)))
        db.commit()
    response.delete_cookie("session")


@router.put("/vault")
def save_vault(body: Vault, user: SignedIn, db: Db) -> dict:
    """Saves only on top of the version the browser knows, so no device overwrites another."""
    changed = db.scalar(
        update(User)
        .where(User.id == user.id, User.vault_version == body.version)
        .where((User.wrapped_key == body.wrapped_key) | User.wrapped_key.is_(None))
        .values(wrapped_key=body.wrapped_key, vault=body.data, vault_version=body.version + 1)
        .returning(User.id)
        .execution_options(synchronize_session=False)
    )
    db.commit()
    if not changed:
        raise HTTPException(409, "changed_elsewhere")
    return {"version": body.version + 1}


@router.post("/password", status_code=204, dependencies=[Depends(RateLimit("password", 10, 300))])
def change_password(
    body: KeyChange, user: SignedIn, db: Db, response: Response, config: Config
) -> None:
    if not matches(user.key_hash, body.old_key):
        raise HTTPException(403, "wrong_password")
    user.key_hash = make_hash(body.new_key)
    user.wrapped_key = body.wrapped_key
    end_sessions(db, user)
    start_session(db, user, response, config)


@router.delete("/account", status_code=204, dependencies=[Depends(RateLimit("password", 10, 300))])
def delete_account(body: Confirm, user: SignedIn, db: Db, response: Response) -> None:
    if not matches(user.key_hash, body.key):
        raise HTTPException(403, "wrong_password")
    if user.role == "admin":
        raise HTTPException(409, "admin_account")
    db.delete(user)
    db.commit()
    response.delete_cookie("session")
