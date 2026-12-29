"""Fills the test templates with made-up people. Always gives the same documents."""

import json
import random
from pathlib import Path

from .documents import fill

FOLDER = Path(__file__).resolve().parents[2] / "testset"
FILLS = 2


def build() -> list[dict]:
    documents = []
    for line in (FOLDER / "templates.jsonl").read_text("utf-8").splitlines():
        t = json.loads(line)
        for n in range(FILLS):
            name = f"{t['id']}-{'ab'[n]}"
            text, spans = fill(t["template"], random.Random(name), t["lang"])
            documents.append({"id": name, "lang": t["lang"], "text": text, "spans": spans})
    return documents


if __name__ == "__main__":
    docs = build()
    with (FOLDER / "documents.jsonl").open("w", encoding="utf-8", newline="\n") as out:
        out.writelines(json.dumps(d, ensure_ascii=False) + "\n" for d in docs)
    print(len(docs), "documents,", sum(len(d["spans"]) for d in docs), "marked places")
