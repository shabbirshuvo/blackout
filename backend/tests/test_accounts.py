import base64
import json
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from blackout import keys
from blackout.accounts import imprint
from blackout.app import create_app
from blackout.models import Session, User, now

from .conftest import HEADERS, seal, wrapped


def me(client):
    return client.get("/api/start").json()["account"]


def login(client, name, key):
    return client.post("/api/login", json={"username": name, "key": key})


def test_guests_get_an_empty_answer(guest):
    start = {"account": None, "registration": True, "imprint": None, "cleaned": 0}
    assert guest.get("/api/start").json() == start


def test_operator_is_sent_but_not_readable(settings):
    settings.site_imprint_name = "Erika Muster"
    settings.site_imprint_address = "Musterweg 1 | 12345 Musterstadt"
    assert imprint(settings) is None  # never half of the details
    settings.site_imprint_email = "post@example.org"
    hidden = imprint(settings)
    assert "Muster" not in hidden
    details = json.loads(base64.b64decode(hidden).decode()[::-1])
    assert details["address"] == ["Musterweg 1", "12345 Musterstadt"]


def test_register_login_logout(user, new_client):
    account = me(user)
    assert account["username"] == "user1" and account["role"] == "user"
    assert account["vault"]["version"] == 1
    assert user.post("/api/logout").status_code == 204
    assert me(user) is None
    other = new_client()
    assert login(other, "USER1", user.key).json() == account
    assert me(other) == account


def test_wrong_logins_look_the_same(user, guest):
    wrong = keys.login_key("user1", "something else")
    known, unknown = login(guest, "user1", wrong), login(guest, "nobody", wrong)
    assert known.status_code == unknown.status_code == 401
    assert known.json() == unknown.json()


def test_names_are_unique_without_capitals(user, guest):
    body = {"username": "User1", "key": user.key, "wrapped_key": wrapped(), "data": seal()}
    assert guest.post("/api/register", json=body).json() == {"detail": "name_taken"}


def test_the_session_cookie_is_protected(user, app):
    answer = login(user, user.name, user.key)
    cookie = answer.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    with app.state.db() as db:
        kept = {s.token_hash for s in db.query(Session)}
    assert user.cookies["session"] not in kept


def test_old_sessions_end(user, app):
    with app.state.db() as db:
        db.query(Session).update({"expires_at": now() - timedelta(seconds=1)})
        db.commit()
    assert me(user) is None


def test_saving_settings(user):
    vault = me(user)["vault"]
    new = {**vault, "data": seal(3)}
    assert user.put("/api/vault", json=new).json() == {"version": 2}
    assert me(user)["vault"] == {**new, "version": 2}


def test_a_second_device_does_not_overwrite_the_first(user):
    vault = me(user)["vault"]
    first = {**vault, "data": seal()}
    assert user.put("/api/vault", json=first).status_code == 200
    late = user.put("/api/vault", json={**vault, "data": seal()})
    assert (late.status_code, late.json()["detail"]) == (409, "changed_elsewhere")
    assert me(user)["vault"]["data"] == first["data"]


def test_settings_cannot_be_locked_with_another_key(user):
    vault = me(user)["vault"]
    assert user.put("/api/vault", json={**vault, "wrapped_key": wrapped()}).status_code == 409


def test_guests_cannot_save(guest):
    body = {"wrapped_key": wrapped(), "data": seal(), "version": 0}
    assert guest.put("/api/vault", json=body).status_code == 401


def test_changing_the_password_ends_other_sessions(user, new_client):
    other = new_client()
    login(other, user.name, user.key)
    body = {
        "old_key": user.key,
        "new_key": keys.login_key("user1", "next"),
        "wrapped_key": wrapped(),
    }
    data = me(user)["vault"]["data"]
    assert user.post("/api/password", json={**body, "old_key": body["new_key"]}).status_code == 403
    assert user.post("/api/password", json=body).status_code == 204
    assert me(other) is None
    vault = me(user)["vault"]
    assert vault["wrapped_key"] == body["wrapped_key"] and vault["data"] == data
    assert login(other, user.name, user.key).status_code == 401
    assert login(other, user.name, body["new_key"]).status_code == 200


def test_deleting_an_account_leaves_nothing(user, app):
    wrong = keys.login_key("user1", "wrong")
    assert user.request("DELETE", "/api/account", json={"key": wrong}).status_code == 403
    assert user.request("DELETE", "/api/account", json={"key": user.key}).status_code == 204
    assert me(user) is None
    with app.state.db() as db:
        assert [u.username for u in db.query(User)] == ["boss"]
        assert db.query(Session).count() == 0


def test_too_many_logins_are_stopped(settings):
    settings.rate_limits = True
    with TestClient(create_app(settings), headers=HEADERS) as client:
        codes = [login(client, "nobody", keys.encode(bytes(32))).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


@pytest.mark.parametrize("name", ["ab", "a" * 25, "with space", "über", ""])
def test_strange_names_are_refused(guest, name):
    body = {"username": name, "key": keys.encode(bytes(32)), "wrapped_key": wrapped()}
    assert guest.post("/api/register", json={**body, "data": seal()}).status_code == 422
