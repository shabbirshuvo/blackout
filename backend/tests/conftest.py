import itertools
import os

import pytest
from fastapi.testclient import TestClient

from blackout import keys
from blackout.app import create_app
from blackout.config import Settings

HEADERS = {"X-Requested-With": "blackout"}
ADMIN_PASSWORD = "correct horse battery"


@pytest.fixture(autouse=True)
def fast_keys(monkeypatch):
    monkeypatch.setattr(keys, "ROUNDS", 10)


def seal(blocks: int = 1) -> str:
    """Looks like encrypted settings: random bytes in the right size."""
    return keys.encode(os.urandom(keys.SEAL + blocks * keys.BLOCK))


def wrapped() -> str:
    return keys.encode(os.urandom(60))


@pytest.fixture
def settings(tmp_path):
    return Settings(
        _env_file=None,
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
        admin_username="boss",
        admin_password=ADMIN_PASSWORD,
        static_dir=None,
        rate_limits=False,
    )


@pytest.fixture
def app(settings):
    return create_app(settings)


@pytest.fixture
def new_client(app):
    """Makes separate browsers, each with its own cookies."""
    with TestClient(app, headers=HEADERS):
        yield lambda: TestClient(app, headers=HEADERS)


@pytest.fixture
def guest(new_client):
    return new_client()


@pytest.fixture
def new_user(new_client):
    numbers = itertools.count(1)

    def make(name=None):
        client, name = new_client(), name or f"user{next(numbers)}"
        client.name, client.key = name, keys.login_key(name, "a long password")
        body = {"username": name, "key": client.key, "wrapped_key": wrapped(), "data": seal()}
        assert client.post("/api/register", json=body).status_code == 201
        return client

    return make


@pytest.fixture
def user(new_user):
    return new_user()


@pytest.fixture
def admin(new_client):
    client = new_client()
    body = {"username": "boss", "key": keys.login_key("boss", ADMIN_PASSWORD)}
    assert client.post("/api/login", json=body).status_code == 200
    return client
