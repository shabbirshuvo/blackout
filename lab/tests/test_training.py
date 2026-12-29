"""Training must stay apart from the test documents, otherwise the published numbers are worth nothing."""

import json
import random
import re

import pytest

from lab import train_data
from lab.build_testset import FOLDER
from lab.documents import fill
from lab.lexicon import FILE, test_words, words
from lab.people import iban_ok, social_insurance_ok, tax_id_ok
from lab.train_data import TYPES, templates
from lab.train_kinds import KINDS
from lab.train_people import TrainWorld, held_back
from lab.write_templates import TEST_KINDS

test_words.__test__ = False
needs_names = pytest.mark.skipif(not FILE.exists(), reason="python -m lab.lexicon was not run")


def test_kinds_and_writers_are_different():
    for lang in KINDS:
        assert not set(KINDS[lang]) & set(TEST_KINDS[lang])
    lines = (FOLDER / "templates.jsonl").read_text("utf-8").splitlines()
    assert not {json.loads(x)["model"] for x in lines} & {t["model"] for t in templates()}


def test_no_long_sentence_is_shared():
    def sentences(items):
        parts = (p.strip() for t in items for p in re.split(r"\n|(?<=[.!?]) ", t["template"]))
        return {p for p in parts if len(p) > 60 and p.count("_") < 5}

    lines = (FOLDER / "templates.jsonl").read_text("utf-8").splitlines()
    assert not sentences(json.loads(x) for x in lines) & sentences(templates())


@needs_names
def test_names_and_streets_are_different():
    names, streets = test_words()
    for n in range(400):
        world = TrainWorld(random.Random(n), "en" if n % 5 == 0 else "de")
        assert not words(world.value("P1", "")) & names
        assert world.value("A1", "street").rsplit(" ", 1)[0].lower() not in streets


@needs_names
def test_development_names_are_not_in_training():
    for dev in (True, False):
        first, last = TrainWorld(random.Random(3), "de", dev)._person()
        assert held_back(re.split("[- ]", first)[0]) == dev or "-" in first
        assert last


@needs_names
def test_numbers_are_valid_and_places_are_right():
    template = "[[P1.rev]] [[A1]] [[IBAN1]] [[TAXID1]] [[SVNR1]] [[PLATE1]] [[ORG1]] [[P1.gen]] [[DOB1]]"
    for n in range(100):
        rng = random.Random(n)
        text, spans = fill(template, rng, "de", TrainWorld(rng))
        value = {s["type"]: text[s["start"] : s["end"]] for s in spans}
        assert iban_ok(value["iban"]) and tax_id_ok(value["taxid"])
        assert social_insurance_ok(value["social"])
        assert set(value) <= set(TYPES)


@needs_names
def test_written_out_names_keep_their_place(monkeypatch):
    template = "Von [[P1]] an Karl Muster, [[A1]]. Gruß Karl"
    t = {"template": template, "lang": "de", "model": "m", "kind": "k", "id": "k-1"}
    at = template.index("Karl Muster")
    marks = [[at, at + 11], [len(template) - 4, len(template)]]
    monkeypatch.setattr(train_data, "suspicious", lambda: {"m k 1": marks})
    text, spans = train_data.filled(t, random.Random(1), False)
    found = [text[s["start"] : s["end"]] for s in spans if s["type"] == "unsure"]
    assert found == ["Karl Muster", "Karl"]
