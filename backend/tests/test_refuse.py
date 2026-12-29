"""The server must not take anything that could be a document or a part of one."""

import base64
import inspect

import pytest
from sqlalchemy import String, Text

from blackout import accounts, admin, keys, usage
from blackout.deps import Strict
from blackout.models import Base

from .conftest import seal, wrapped

LETTER = "Sehr geehrte Frau Kruse, wir bestätigen die Kündigung Ihrer Wohnung in Leipzig. " * 40


def save(user, data):
    body = {"wrapped_key": wrapped(), "data": data, "version": 1}
    return user.put("/api/vault", json=body)


@pytest.mark.parametrize(
    "data",
    [
        LETTER,
        LETTER[:1392],
        "",
        "ab=",
        # In the right size and packed like encrypted data, but readable inside.
        keys.encode(LETTER.encode()[: keys.SEAL + keys.BLOCK]),
        keys.encode(LETTER.encode("utf-16")[: keys.SEAL + keys.BLOCK]),
        keys.encode(base64.b64encode(LETTER.encode())[: keys.SEAL + keys.BLOCK]),
        keys.encode(bytes(keys.SEAL + keys.BLOCK)),
        seal()[:-4],
        seal(33),
    ],
)
def test_readable_text_is_refused_as_settings(user, data):
    answer = save(user, data)
    assert answer.status_code == 422
    # The answer must not repeat what was sent.
    assert answer.json() == {"detail": "invalid"}


def test_real_encrypted_data_always_passes():
    for blocks in [1] * 300 + [32]:
        assert keys.sealed(seal(blocks))


def test_files_are_refused(user):
    pdf = b"%PDF-1.7 " + b"x" * 1000
    assert user.post("/api/count", files={"file": ("a.pdf", pdf)}).status_code == 415
    kind = {"Content-Type": "application/pdf"}
    assert user.post("/api/count", content=pdf, headers=kind).status_code == 415
    assert user.post("/api/count", content=pdf).status_code == 415


def test_large_messages_are_refused(user):
    kind = {"Content-Type": "application/json"}
    assert user.post("/api/count", content=b" " * 48_001, headers=kind).status_code == 413
    stream = user.post("/api/count", content=iter([b"{", b"}"]), headers=kind)
    assert stream.status_code == 411


@pytest.mark.parametrize(
    "extra",
    [
        {"text": "Sabine Kruse"},
        {"opened": "Sabine Kruse"},
        {"opened": 51},
        {"opened": -1},
        {"opened": 1.5},
        {"model": "Sabine Kruse"},
        {"model": "own-1 Sabine"},
        {"file": "kuendigung.pdf"},
    ],
)
def test_counting_takes_only_small_numbers(guest, extra):
    assert guest.post("/api/count", json={"model": "own-1", **extra}).status_code == 422


def test_every_message_is_strict_and_every_text_is_limited():
    """Fails when somebody adds a field in which free text would fit."""
    known = {"username", "key", "old_key", "new_key", "wrapped_key", "data", "model", "role"}
    for module in (accounts, admin, usage):
        for _, kind in inspect.getmembers(module, inspect.isclass):
            if issubclass(kind, Strict):
                assert kind.model_config["extra"] == "forbid"
                texts = {n for n, f in kind.model_fields.items() if "str" in str(f.annotation)}
                assert texts <= known, kind


def test_the_database_has_no_place_for_documents():
    long = {
        f"{table.name}.{column.name}"
        for table in Base.metadata.sorted_tables
        for column in table.columns
        if isinstance(column.type, Text)
        or (isinstance(column.type, String) and column.type.length > 200)
    }
    assert long == {"users.vault"}
