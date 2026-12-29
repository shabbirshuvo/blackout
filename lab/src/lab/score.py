"""How much personal data stays readable, and how much harmless text is hidden."""

from collections import defaultdict
from dataclasses import dataclass, field

NEUTRAL = {"org"}  # hiding a company name is a matter of taste, so it counts neither way


@dataclass
class Score:
    miss: float  # share of personal letters and digits still readable
    over: float  # share of other letters and digits hidden by mistake
    by_type: dict = field(default_factory=dict)  # type -> (complete items, all items)
    missed_items: list = field(default_factory=list)
    over_items: list = field(default_factory=list)


def score(documents: list[dict], found: list[list[tuple[int, int, str]]]) -> Score:
    personal = left = other = hidden = 0
    done, total = defaultdict(int), defaultdict(int)
    missed, over = [], []
    for doc, spans in zip(documents, found, strict=True):
        text = doc["text"]
        covered = {i for start, end, _ in spans for i in range(start, end)}
        labelled = set()
        for span in doc["spans"]:
            chars = [i for i in range(span["start"], span["end"])]
            labelled.update(chars)
            if span["type"] in NEUTRAL:
                continue
            readable = [i for i in chars if text[i].isalnum() and i not in covered]
            personal += sum(text[i].isalnum() for i in chars)
            left += len(readable)
            total[span["type"]] += 1
            if readable:
                missed.append((span["type"], text[span["start"] : span["end"]]))
            else:
                done[span["type"]] += 1
        rest = [i for i in range(len(text)) if i not in labelled and text[i].isalnum()]
        other += len(rest)
        hidden += sum(i in covered for i in rest)
        for start, end, kind in spans:
            if any(i not in labelled and text[i].isalnum() for i in range(start, end)):
                over.append((kind, text[start:end]))
    return Score(
        left / max(personal, 1),
        hidden / max(other, 1),
        {t: (done[t], total[t]) for t in sorted(total)},
        missed,
        over,
    )
