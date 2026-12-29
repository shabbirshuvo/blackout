import gzip
import json
import sqlite3
from contextlib import closing
from datetime import timedelta

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient

from blackout import keys
from blackout.app import create_app, make_engine
from blackout.backup import is_complete, write_copy
from blackout.config import ROOT
from blackout.models import Base, UtcTime, now

from .conftest import HEADERS


def test_same_keys_as_in_the_browser(monkeypatch):
    """The other half of this test is in frontend/src/account/crypto.test.ts."""
    monkeypatch.setattr(keys, "ROUNDS", 600_000)
    known = json.loads((ROOT / "shared" / "key-example.json").read_text("utf8"))
    assert keys.login_key(known["username"], known["password"]) == known["key"]


def test_the_strict_rules_are_sent_everywhere(guest, settings, tmp_path):
    (tmp_path / "site" / "assets").mkdir(parents=True)
    (tmp_path / "site" / "index.html").write_text("start")
    (tmp_path / "site" / "assets" / "worker-1.js").write_text("x" * 500)
    (tmp_path / "site" / "assets" / "worker-1.js.gz").write_bytes(gzip.compress(b"x" * 500))
    settings.static_dir = tmp_path / "site"
    with TestClient(create_app(settings)) as client:
        for path in ("/", "/assets/worker-1.js", "/api/health", "/api/nothing", "/nothing"):
            rules = client.get(path).headers["content-security-policy"]
            assert "connect-src 'self'" in rules and "frame-ancestors 'none'" in rules
        assert client.get("/").text == "start"
        assert client.get("/").headers["cache-control"] == "no-cache"
        script = client.get("/assets/worker-1.js")
        assert script.text == "x" * 500 and script.headers["content-encoding"] == "gzip"
        assert "immutable" in script.headers["cache-control"]
        assert script.headers["content-type"].startswith("text/javascript")
        plain = client.get("/assets/worker-1.js", headers={"Accept-Encoding": "identity"})
        assert "content-encoding" not in plain.headers and plain.text == "x" * 500
        again = client.get("/", headers={"If-None-Match": client.get("/").headers["etag"]})
        assert again.status_code == 304
        assert client.get("/nothing").status_code == 404
        assert client.get("/../test.db").status_code == 404
        assert client.get("/%2e%2e/test.db").status_code == 404


def test_other_websites_cannot_act_for_a_user(app, user):
    user.headers.pop("X-Requested-With")
    assert user.post("/api/logout").status_code == 403


def test_answers_are_not_kept(guest):
    assert guest.get("/api/start").headers["cache-control"] == "no-store"
    assert guest.get("/api/nothing").status_code == 404


def test_the_database_matches_the_models(guest, settings):
    def same_time(_c, _i, _m, _found, wanted):
        return False if isinstance(wanted, UtcTime) else None

    with make_engine(settings.database_url).connect() as connection:
        context = MigrationContext.configure(connection, opts={"compare_type": same_time})
        assert compare_metadata(context, Base.metadata) == []


def test_daily_copy(user, settings, tmp_path):
    settings.backup_dir = tmp_path / "backups"
    settings.backup_dir.mkdir()
    today = now().date()
    old, recent = (
        settings.backup_dir / f"blackout-{today - timedelta(days=d)}.db" for d in (14, 13)
    )
    old.touch(), recent.touch()
    file = write_copy(settings)
    assert is_complete(file) and not is_complete(recent)
    assert recent.exists() and not old.exists()
    with closing(sqlite3.connect(file)) as copy:
        assert copy.execute("SELECT username FROM users ORDER BY id").fetchall() == [
            ("boss",),
            ("user1",),
        ]
    stamp = file.stat().st_mtime_ns
    assert write_copy(settings) == file and file.stat().st_mtime_ns == stamp


def test_the_server_writes_the_copy_itself(settings, tmp_path):
    settings.backup_dir = tmp_path / "backups"
    with TestClient(create_app(settings), headers=HEADERS) as client:
        for _ in range(100):
            client.get("/api/health")
            if list(settings.backup_dir.glob("*.db")):
                break
    assert len(list(settings.backup_dir.glob("*.db"))) == 1
