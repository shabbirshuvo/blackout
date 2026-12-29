"""Finds names again that were found once: surname alone, genitive, capitals."""

import re

WORD = re.compile(r"[^\W\d_]+(?:[-’'][^\W\d_]+)*")
SMALL = {"von", "van", "der", "den", "de", "zu", "zum", "zur", "vom", "und", "dr", "prof", "herr",
         "frau", "herrn", "mr", "mrs", "ms", "sir"}  # fmt: skip


def repeat_names(text: str, spans: list[tuple[int, int, str]]) -> list[tuple[int, int, str]]:
    parts = set()
    for start, end, kind in spans:
        words = [w for w in WORD.findall(text[start:end]) if w.lower() not in SMALL]
        # One word alone may be a mistake of the model, so it is not spread over the document.
        if kind.upper().startswith("PER") and len(words) >= 2:
            parts.update(w for w in words if len(w) >= 3 and w[0].isupper())
    result = list(spans)
    if parts:
        names = "|".join(sorted((re.escape(p) for p in parts), key=len, reverse=True))
        capitals = "|".join(sorted((re.escape(p.upper()) for p in parts), key=len, reverse=True))
        pattern = re.compile(rf"(?<!\w)(?:(?:{names})(?:s|’s|'s|’|')?|{capitals})(?!\w)")
        covered = {i for start, end, _ in spans for i in range(start, end)}
        for m in pattern.finditer(text):
            if not covered.issuperset(range(m.start(), m.end())):
                result.append((m.start(), m.end(), "PERSON"))
    result.sort()
    merged: list[tuple[int, int, str]] = []
    for start, end, kind in result:
        if merged and merged[-1][2] == kind and not text[merged[-1][1] : start].strip():
            merged[-1] = (merged[-1][0], max(end, merged[-1][1]), kind)
        else:
            merged.append((start, end, kind))
    return merged
