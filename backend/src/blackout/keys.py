"""What the browser sends instead of passwords and settings, and how it is checked.

The browser turns the password into two keys (frontend/src/account/crypto.ts). One is for the
login and comes here, the other opens the settings and stays in the browser.
"""

import base64
import binascii
import hashlib
import hmac
import unicodedata
from typing import Annotated

from pydantic import AfterValidator, StringConstraints

ROUNDS = 600_000
BLOCK, MAX_BLOCKS = 1024, 32
SEAL = 12 + 16  # random start value and check value of AES-GCM


def encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def decode(text: str) -> bytes:
    try:
        data = base64.b64decode(text + "=" * (-len(text) % 4), altchars=b"-_", validate=True)
    except (binascii.Error, ValueError):
        raise ValueError("not_encrypted") from None
    if encode(data) != text:
        raise ValueError("not_encrypted")
    return data


def login_key(username: str, password: str) -> str:
    """The same steps as in the browser. Only needed for passwords that are made on the server."""
    salt = hashlib.sha256(f"blackout/v1/{username.lower()}".encode()).digest()
    master = hashlib.pbkdf2_hmac(
        "sha256", unicodedata.normalize("NFC", password).encode(), salt, ROUNDS
    )
    # HKDF (RFC 5869) with an empty salt and one block of output.
    start = hmac.digest(bytes(32), master, "sha256")
    return encode(hmac.digest(start, b"login\x01", "sha256"))


def sealed(text: str) -> str:
    """Refuses readable text and files: only padded, encrypted data has this size and this mix."""
    data = decode(text)
    blocks, rest = divmod(len(data) - SEAL, BLOCK)
    if rest or not 1 <= blocks <= MAX_BLOCKS:
        raise ValueError("not_encrypted")
    # 37 % of random bytes are readable characters. Every byte value is about equally frequent.
    readable = sum(32 <= b < 127 for b in data) / len(data)
    if not 0.27 < readable < 0.47 or len(set(data)) < 200:
        raise ValueError("not_encrypted")
    return text


def exactly(size: int):
    def check(text: str) -> str:
        if len(decode(text)) != size:
            raise ValueError("wrong_size")
        return text

    return check


LoginKey = Annotated[str, StringConstraints(max_length=43), AfterValidator(exactly(32))]
WrappedKey = Annotated[str, StringConstraints(max_length=80), AfterValidator(exactly(SEAL + 32))]
Sealed = Annotated[str, StringConstraints(max_length=44_000), AfterValidator(sealed)]
