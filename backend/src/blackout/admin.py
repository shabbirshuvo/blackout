import secrets
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select

from .accounts import end_sessions, make_hash
from .deps import SWITCHES, Admin, Db, Strict, admin_only, is_on
from .keys import login_key
from .models import AdminAction, Switch, Usage, User, now
from .usage import EVENTS

router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(admin_only)])
PAGE = 20


class UserChange(Strict):
    disabled: bool | None = None
    role: Literal["user", "admin"] | None = None


class SwitchChange(Strict):
    on: bool


def note(db, admin: User, action: str, user: User | None = None) -> None:
    about = user.id if user else None
    db.add(AdminAction(admin=admin.username, action=action, user_id=about))


def show(user: User) -> dict:
    return {
        "id": user.id,
        "username": user.username,
        "role": user.role,
        "disabled": user.disabled,
        "created_at": user.created_at.isoformat(),
    }


@router.get("/stats")
def stats(db: Db) -> dict:
    first = now().date() - timedelta(days=13)
    days = {(first + timedelta(days=i)).isoformat(): dict.fromkeys(EVENTS, 0) for i in range(14)}
    totals = dict.fromkeys(EVENTS, 0)
    models: dict[str, dict] = {}
    for row in db.scalars(select(Usage).order_by(Usage.day)):
        if row.event not in totals:
            continue
        totals[row.event] += row.number
        model = models.setdefault(
            row.model,
            {"model": row.model, "first": row.day.isoformat(), **dict.fromkeys(EVENTS, 0)},
        )
        model[row.event] += row.number
        model["last"] = row.day.isoformat()
        if row.day.isoformat() in days:
            days[row.day.isoformat()][row.event] += row.number
    return {
        "users": db.scalar(select(func.count(User.id))),
        "totals": totals,
        "days": [{"day": day, **events} for day, events in days.items()],
        "models": list(models.values()),
        "switches": {name: is_on(db, name) for name in SWITCHES},
    }


@router.get("/users")
def users(
    db: Db, search: str = Query("", max_length=24), page: int = Query(1, ge=1, le=100_000)
) -> dict:
    match = User.username_key.contains(search.lower(), autoescape=True)
    rows = db.scalars(
        select(User).where(match).order_by(User.id.desc()).limit(PAGE).offset((page - 1) * PAGE)
    )
    total = db.scalar(select(func.count(User.id)).where(match))
    return {"items": [show(user) for user in rows], "total": total}


def find(db, user_id: int, admin: User) -> User:
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "not_found")
    if user.id == admin.id:
        raise HTTPException(409, "own_account")
    return user


@router.patch("/users/{user_id}")
def change_user(user_id: int, body: UserChange, admin: Admin, db: Db) -> dict:
    user = find(db, user_id, admin)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(user, field, value)
        note(db, admin, f"{field}={value}", user)
    if user.disabled:
        end_sessions(db, user)
    db.commit()
    return show(user)


@router.post("/users/{user_id}/password")
def reset_password(user_id: int, admin: Admin, db: Db) -> dict:
    """The old settings can only be opened with the old password, so they are deleted."""
    user = find(db, user_id, admin)
    password = secrets.token_urlsafe(12)
    user.key_hash = make_hash(login_key(user.username, password))
    user.wrapped_key = user.vault = None
    user.vault_version = 0
    end_sessions(db, user)
    note(db, admin, "new password, settings deleted", user)
    db.commit()
    return {"password": password}


@router.delete("/users/{user_id}", status_code=204)
def delete_user(user_id: int, admin: Admin, db: Db) -> None:
    user = find(db, user_id, admin)
    db.delete(user)
    note(db, admin, "account deleted")
    db.commit()


@router.patch("/switches/{name}")
def change_switch(name: str, body: SwitchChange, admin: Admin, db: Db) -> dict:
    if name not in SWITCHES:
        raise HTTPException(404, "not_found")
    db.merge(Switch(name=name, on=body.on))
    note(db, admin, f"{name}={body.on}")
    db.commit()
    return {name: body.on}


@router.get("/log")
def action_log(db: Db) -> list[dict]:
    rows = db.execute(
        select(AdminAction, User.username)
        .outerjoin(User, User.id == AdminAction.user_id)
        .order_by(AdminAction.id.desc())
        .limit(50)
    )
    return [
        {"admin": x.admin, "user": name, "action": x.action, "at": x.created_at.isoformat()}
        for x, name in rows
    ]
