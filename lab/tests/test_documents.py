import random

import pytest

from lab.documents import BadTemplate, check, fill

TEMPLATE = "Sehr geehrte Frau [[P1.last]],\n[[P1]] wohnt in [[A1]].\nIBAN [[IBAN1]], Firma [[ORG1]]"


def test_marks_every_value_at_the_right_place():
    text, spans = fill(TEMPLATE, random.Random(1))
    assert "[[" not in text
    assert [s["type"] for s in spans] == ["person", "person", "address", "iban", "org"]
    for span in spans:
        assert text[span["start"] : span["end"]].strip() == text[span["start"] : span["end"]] != ""
    assert text[: spans[0]["start"]] == "Sehr geehrte Frau "


def test_same_seed_same_document():
    assert fill(TEMPLATE, random.Random(7)) == fill(TEMPLATE, random.Random(7))


@pytest.mark.parametrize(
    "text",
    [
        "Hallo [[FOO1]], [[P1]] [[A1]] [[P2]]",
        "Herr Müller und [[P1]] [[A1]] [[IBAN1]]",
        "[[P1]] [[A1]] mail@example.com [[P2]]",
        "[[P1]] und [[A1",
        "Nur ein [[P1]]",
    ],
)
def test_rejects_templates_with_unknown_or_written_out_data(text):
    with pytest.raises(BadTemplate):
        check(text)
