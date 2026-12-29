"""Makes the training pieces: filled letters and real newspaper sentences. Writes cache/pieces.npz.

Usage: python -m lab.train_data [times each template is filled]
"""

import json
import random
import re
import sys
import zlib
from functools import cache
from multiprocessing import Pool

import numpy as np
import pyarrow.parquet as pq
from tokenizers import Tokenizer

from .build_testset import FOLDER
from .documents import FIELD, fill
from .train_people import TrainWorld

LAB = FOLDER.parent
CACHE = LAB / "cache"
BASE = CACHE / "models" / "own-base"  # small vocabulary, made by lab.shrink
TAGS = ["O", "PERSON", "ADDRESS", "EMAIL", "PHONE", "DATE_OF_BIRTH", "ID_NUMBER", "FINANCIAL", "ORG"]
TYPES = {
    "person": 1, "address": 2, "email": 3, "phone": 4, "birth": 5,
    "taxid": 6, "social": 6, "plate": 6, "idcard": 6, "iban": 7, "org": 8, "unsure": -100,
}  # fmt: skip
SIZE, OVERLAP, WORKERS = 254, 64, 6
NEWS_TAGS = {19: "person", 20: "person", 7: "org", 8: "org"}


def templates() -> list[dict]:
    files = sorted((LAB / "trainset").glob("*.jsonl"))
    found = [json.loads(line) for f in files for line in f.read_text("utf-8").splitlines()]
    # A field that sticks to a word is a mistake of the writer.
    return [t for t in found if not re.search(r"\w\[\[|\]\]\w", t["template"])]


def key(t: dict) -> str:
    return f"{t['model']} {t['kind']} {t['id'].rsplit('-', 1)[1]}"


def half(t: dict) -> int:
    return zlib.crc32(key(t).encode()) % 2


@cache
def suspicious() -> dict[str, list]:
    """Names that the writer wrote out, found by lab.clean_templates."""
    file = LAB / "trainset" / "suspicious.json"
    return json.loads(file.read_text("utf-8")) if file.exists() else {}


def filled(t: dict, rng: random.Random, dev: bool) -> tuple[str, list[dict]]:
    """A document with its marked places; written out names get the type "unsure"."""
    text, spans = fill(t["template"], rng, t["lang"], TrainWorld(rng, t["lang"], dev))
    fields = list(FIELD.finditer(t["template"]))
    unsure = []
    for start, end in suspicious().get(key(t), []):
        before = [n for n, m in enumerate(fields) if m.end() <= start]
        move = spans[before[-1]]["end"] - fields[before[-1]].end() if before else 0
        unsure.append({"start": start + move, "end": end + move, "type": "unsure"})
    return text, sorted(spans + unsure, key=lambda s: s["start"])


def is_dev(template: dict) -> bool:
    """Some kinds of document are never trained on. They decide which version is best."""
    return zlib.crc32(template["kind"].encode()) % 9 == 0


def news(part: str) -> list[tuple[str, list[dict]]]:
    """Newspaper sentences (GermEval 2014, CC-BY 4.0), never the part that we test on."""
    schema = pq.read_schema(CACHE / f"germeval_{part}.parquet").metadata[b"huggingface"]
    names = json.loads(schema)["info"]["features"]["ner_tags"]
    names = (names.get("feature") or names)["names"]
    assert (names[19], names[20], names[7], names[8]) == ("B-PER", "I-PER", "B-ORG", "I-ORG")
    result = []
    for row in pq.read_table(CACHE / f"germeval_{part}.parquet").to_pylist():
        text, spans, tight = "", [], True
        for token, tag in zip(row["tokens"], row["ner_tags"], strict=True):
            if not tight and token not in {".", ",", ")", "?", "!", ":", ";", "“", "%"}:
                text += " "
            tight = token in {"(", "„"}
            start, kind = len(text), NEWS_TAGS.get(tag)
            text += token
            if kind and tag in (8, 20) and spans:
                spans[-1]["end"] = len(text)
            elif kind:
                spans.append({"start": start, "end": len(text), "type": kind})
        result.append((text, spans))
    return result


def join(parts: list[tuple[str, list[dict]]], gap: str) -> tuple[str, list[dict]]:
    text, spans = "", []
    for t, s in parts:
        text += gap if text else ""
        at = len(text)
        spans += [{**x, "start": x["start"] + at, "end": x["end"] + at} for x in s]
        text += t
    return text, spans


def pieces(tokenizer: Tokenizer, text: str, spans: list[dict], rng: random.Random):
    encoded = tokenizer.encode(text, add_special_tokens=False)
    labels, at = np.zeros(len(encoded.ids), np.int8), 0
    for i, (start, end) in enumerate(encoded.offsets):
        while at < len(spans) and spans[at]["end"] <= start:
            at += 1
        if at < len(spans) and spans[at]["start"] < end and start < end:
            labels[i] = TYPES[spans[at]["type"]]
    start = 0
    while start < len(labels):
        size = SIZE if rng.random() < 0.85 else rng.randint(20, SIZE)
        ids, wanted = np.ones(256, np.int32), np.full(256, -100, np.int8)
        part = encoded.ids[start : start + size]
        ids[: len(part) + 2] = [0, *part, 2]
        wanted[1 : len(part) + 1] = labels[start : start + size]
        yield ids, wanted
        if start + size >= len(labels):
            return
        start += size - rng.choice((0, 30, OVERLAP))


def letters(job: tuple[int, int, int, bool]):
    part, parts, copies, dev = job
    tokenizer, result = Tokenizer.from_file(str(BASE / "tokenizer.json")), []
    for t in [t for t in templates() if is_dev(t) == dev][part::parts]:
        for n in range(copies):
            rng = random.Random(f"train {key(t)} {n}")
            text, spans = filled(t, rng, dev)
            result += [(*p, half(t)) for p in pieces(tokenizer, text, spans, rng)]
    return result


def sentences() -> list:
    tokenizer, rng, result = Tokenizer.from_file(str(BASE / "tokenizer.json")), random.Random(1), []
    rows = news("train")
    rng.shuffle(rows)
    at = 0
    while at < len(rows):
        count = rng.choice((1, 1, 1, 2, 4, 7))
        text, spans = join(rows[at : at + count], rng.choice((" ", "\n")))
        result += [(*p, -1) for p in pieces(tokenizer, text, spans, rng)]
        at += count
    return result


def save(name: str, data: list) -> None:
    ids, labels, halves = (np.stack(x) for x in zip(*data, strict=True))
    np.savez(CACHE / name, ids=ids, labels=labels, halves=halves)
    print(name, len(ids), "pieces, personal:", f"{((labels > 0) & (labels < 8)).sum() / (labels >= 0).sum():.1%}")


def dev_documents() -> list[dict]:
    """Whole documents for choosing a version, with names that are not in training."""
    result = []
    for t in templates():
        if is_dev(t):
            text, spans = filled(t, random.Random("dev " + key(t)), True)
            # Counts neither way, like a company.
            spans = [{**s, "type": "org"} if s["type"] == "unsure" else s for s in spans]
            result.append({"id": t["id"], "lang": t["lang"], "text": text, "spans": spans})
    for n, (text, spans) in enumerate(news("validation")):
        spans = [s for s in spans if s["type"] == "person"]
        result.append({"id": f"news-{n}", "lang": "news", "text": text, "spans": spans})
    return result


def main() -> None:
    copies = int(sys.argv[1]) if len(sys.argv) > 1 else 12
    with Pool(WORKERS) as pool:
        train = pool.map(letters, [(i, WORKERS * 2, copies, False) for i in range(WORKERS * 2)], 1)
    save("letters.npz", [x for part in train for x in part])
    save("news.npz", sentences())
    documents = dev_documents()
    (CACHE / "dev.json").write_text(json.dumps(documents, ensure_ascii=False), "utf-8")
    print(len(documents), "development documents")


if __name__ == "__main__":
    main()
