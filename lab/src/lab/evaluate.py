"""Compares models on the test documents. Usage: python -m lab.evaluate [part of a name] ..."""

import json
import sys
import time
from pathlib import Path

from .build_testset import FOLDER
from .detect import MODELS, known, to_spans
from .repeat import repeat_names
from .score import score


def load(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text("utf-8").splitlines()]


def main() -> None:
    wanted = sys.argv[1:]
    documents = load(FOLDER / "documents.jsonl")
    sets = {
        "de": [d for d in documents if d["lang"] == "de"],
        "en": [d for d in documents if d["lang"] == "en"],
    }
    if (news := MODELS.parent / "news.jsonl").exists():
        sets["news"] = load(news)
    for name, make in known().items():
        if wanted and not any(w in name for w in wanted):
            continue
        try:
            detect = make()
        except Exception as error:  # a model that is not downloaded yet
            print(name, "skipped:", type(error).__name__)
            continue
        report = {}
        for part, docs in sets.items():
            start = time.perf_counter()
            read = [detect.probabilities(d["text"]) for d in docs]
            ms = (time.perf_counter() - start) * 1000 / len(docs)
            for bias, again in ((1.0, False), (1.0, True), (0.1, True)):
                found = [
                    to_spans(d["text"], probs, offsets, detect.tags, bias)
                    for d, (probs, offsets) in zip(docs, read, strict=True)
                ]
                if again:
                    found = [repeat_names(d["text"], f) for d, f in zip(docs, found, strict=True)]
                if part == "news":  # only names of people are marked there
                    found = [[s for s in f if s[2].upper().startswith("PER")] for f in found]
                r = score(docs, found)
                kinds = " ".join(f"{t} {a}/{b}" for t, (a, b) in r.by_type.items())
                print(
                    f"{name} | {part} | bias {bias}{' + repeat' if again else ''} | "
                    f"miss {r.miss:.1%} | over {r.over:.1%} | "
                    f"{ms:.0f} ms | {kinds}",
                    flush=True,
                )
                report[f"{part} {bias}{' +' if again else ''}"] = {
                    "missed": r.missed_items,
                    "over": r.over_items,
                }
        (MODELS.parent / f"report-{name.split()[0]}.json").write_text(
            json.dumps(report, ensure_ascii=False), "utf-8"
        )


if __name__ == "__main__":
    main()
