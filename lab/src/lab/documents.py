"""Fills templates with made-up people and remembers where every value stands."""

import random
import re

from .people import World

TYPES = {
    "P": "person",
    "A": "address",
    "EMAIL": "email",
    "PHONE": "phone",
    "IBAN": "iban",
    "DOB": "birth",
    "TAXID": "taxid",
    "SVNR": "social",
    "PLATE": "plate",
    "IDNO": "idcard",
    "ORG": "org",
}
FORMS = {"P": {"", "first", "last", "gen", "rev", "init", "caps"}, "A": {"", "street", "city"}}
FIELD = re.compile(r"\[\[([A-Z]+)(\d+)(?:\.([a-z]+))?\]\]")

# Data that the writer wrote out instead of using a field would have no label.
WRITTEN_OUT = [
    re.compile(
        r"\b(?:Herr|Herrn|Frau|Mr\.?|Mrs\.?|Ms\.?|Dr\.)\s+(?!Dr|Prof|Doktor|Kolleg|Rechts)"
        r"[A-ZÄÖÜ][a-zäöüß]{2,}"
    ),
    re.compile(r"\S@\S+\.\w"),
    re.compile(r"\b[A-Z]{2}\d{2}(?: ?\d{4}){3,}"),
    re.compile(r"(?:straße|str\.|weg|allee|platz) \d+", re.I),
    re.compile(r"\b0\d{2,4}[ /-]\d{4,}"),
    re.compile(r"\b\d{5} [A-ZÄÖÜ][a-zäöüß]+"),
]


class BadTemplate(ValueError):
    pass


def check(template: str) -> None:
    fields = FIELD.findall(template)
    for kind, _, form in fields:
        if kind not in TYPES or form not in FORMS.get(kind, {""}):
            raise BadTemplate(f"unknown field {kind}.{form}")
    if len(fields) < 3:
        raise BadTemplate("too few fields")
    rest = FIELD.sub("§", template)
    if "[[" in rest or "]]" in rest:
        raise BadTemplate("broken field")
    for pattern in WRITTEN_OUT:
        if found := pattern.search(rest):
            raise BadTemplate(f"written out: {found.group()}")


def fill(
    template: str, rng: random.Random, lang: str = "de", world: World | None = None
) -> tuple[str, list[dict]]:
    world, text, spans, at = world or World(rng, lang), "", [], 0
    for match in FIELD.finditer(template):
        text += template[at : match.start()]
        kind, number, form = match.groups()
        value = world.value(kind + number, form or "")
        spans.append({"start": len(text), "end": len(text) + len(value), "type": TYPES[kind]})
        text += value
        at = match.end()
    return text + template[at:], spans
