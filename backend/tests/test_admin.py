import pytest

from blackout import keys

from .test_accounts import login, me


def user_id(admin, name):
    return admin.get("/api/admin/users", params={"search": name}).json()["items"][0]["id"]


@pytest.mark.parametrize("path", ["stats", "users", "log"])
def test_only_admins_get_in(guest, user, admin, path):
    assert guest.get(f"/api/admin/{path}").status_code == 401
    assert user.get(f"/api/admin/{path}").status_code == 403
    assert admin.get(f"/api/admin/{path}").status_code == 200


def test_numbers_add_up(guest, admin):
    guest.post("/api/count", json={"model": "own-1", "visits": 1, "opened": 2, "cleaned": 1})
    guest.post("/api/count", json={"model": "own-1", "opened": 1})
    guest.post("/api/count", json={"model": "own-2", "opened": 4, "refused": 1})
    stats = admin.get("/api/admin/stats").json()
    assert stats["totals"] == {"visits": 1, "opened": 7, "cleaned": 1, "refused": 1, "failed": 0}
    assert guest.get("/api/start").json()["cleaned"] == 1
    assert len(stats["days"]) == 14
    assert stats["days"][-1]["opened"] == 7 and stats["days"][0]["opened"] == 0
    assert [(m["model"], m["opened"]) for m in stats["models"]] == [("own-1", 3), ("own-2", 4)]
    assert stats["users"] == 1


def test_admins_never_see_settings(user, admin):
    everything = admin.get("/api/admin/users").text + admin.get("/api/admin/stats").text
    vault = me(user)["vault"]
    assert vault["data"] not in everything and vault["wrapped_key"] not in everything
    assert set(admin.get("/api/admin/users").json()["items"][0]) == {
        "id", "username", "role", "disabled", "created_at",
    }  # fmt: skip


def test_searching_users(new_user, admin):
    for name in ("anna", "hannah", "a_b"):
        new_user(name)
    found = admin.get("/api/admin/users", params={"search": "ANNA"}).json()
    assert [u["username"] for u in found["items"]] == ["hannah", "anna"]
    assert admin.get("/api/admin/users", params={"search": "_"}).json()["total"] == 1


def test_switching_counting_off(guest, admin):
    assert admin.patch("/api/admin/switches/counting", json={"on": False}).status_code == 200
    assert guest.post("/api/count", json={"model": "own-1", "opened": 1}).status_code == 204
    stats = admin.get("/api/admin/stats").json()
    assert stats["totals"]["opened"] == 0
    assert stats["switches"] == {"registration": True, "counting": False}
    assert admin.patch("/api/admin/switches/other", json={"on": False}).status_code == 404


def test_switching_registration_off(guest, user, admin):
    admin.patch("/api/admin/switches/registration", json={"on": False})
    assert guest.get("/api/start").json()["registration"] is False
    vault = me(user)["vault"]
    body = {"username": "late", "key": user.key}
    body |= {"wrapped_key": vault["wrapped_key"], "data": vault["data"]}
    assert guest.post("/api/register", json=body).json() == {"detail": "registration_closed"}
    assert login(guest, user.name, user.key).status_code == 200


def test_blocking_an_account(user, admin, guest):
    number = user_id(admin, user.name)
    assert admin.patch(f"/api/admin/users/{number}", json={"disabled": True}).status_code == 200
    assert me(user) is None
    assert login(guest, user.name, user.key).json() == {"detail": "account_disabled"}


def test_a_new_password_deletes_the_settings(user, admin, guest):
    number = user_id(admin, user.name)
    password = admin.post(f"/api/admin/users/{number}/password").json()["password"]
    assert me(user) is None
    answer = login(guest, user.name, keys.login_key(user.name, password))
    assert answer.json()["vault"] is None
    assert password not in admin.get("/api/admin/log").text


def test_deleting_an_account_removes_its_name_from_the_log(user, admin):
    number = user_id(admin, user.name)
    admin.patch(f"/api/admin/users/{number}", json={"role": "admin"})
    assert user.name in admin.get("/api/admin/log").text
    assert admin.delete(f"/api/admin/users/{number}").status_code == 204
    assert me(user) is None
    assert user.name not in admin.get("/api/admin/log").text


def test_admins_cannot_lock_themselves_out(admin):
    number = user_id(admin, "boss")
    assert admin.patch(f"/api/admin/users/{number}", json={"disabled": True}).status_code == 409
    assert admin.delete(f"/api/admin/users/{number}").status_code == 409
    body = {"key": keys.login_key("boss", "correct horse battery")}
    assert admin.request("DELETE", "/api/account", json=body).status_code == 409
