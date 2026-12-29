"""The test documents must never change. Otherwise results of different days cannot be compared."""

import hashlib
import json

from lab.build_testset import FOLDER, build

FROZEN = "15010e8be0eb98262e5f8f613de7b5d447dd59379c77032d9ed1ecd68aa52f28"


def test_documents_are_unchanged():
    content = (FOLDER / "documents.jsonl").read_bytes().replace(b"\r\n", b"\n")
    assert hashlib.sha256(content).hexdigest() == FROZEN


def test_the_same_documents_come_out_again():
    lines = (FOLDER / "documents.jsonl").read_text("utf-8").splitlines()
    assert build() == [json.loads(line) for line in lines]
