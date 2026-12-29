from lab.score import Score, score

DOC = {
    "text": "Frau Anna Berg, Firma Nordlicht GmbH, zahlt.",
    "spans": [{"start": 5, "end": 14, "type": "person"}, {"start": 22, "end": 36, "type": "org"}],
}


def test_everything_found():
    s = score([DOC], [[(5, 14, "person")]])
    assert (s.miss, s.over, s.missed_items) == (0, 0, [])


def test_half_a_name_counts_as_missed_item():
    s = score([DOC], [[(5, 9, "person")]])
    # "Anna" is found, "Berg" is still readable. The space does not count.
    assert s.miss == 4 / 8
    assert s.missed_items == [("person", "Anna Berg")]


def test_company_names_count_neither_way_and_other_text_counts_as_too_much():
    assert score([DOC], [[(5, 14, "person"), (22, 36, "x")]]).over == 0
    assert score([DOC], [[(0, 4, "person"), (5, 14, "person")]]).over > 0


def test_by_type():
    s: Score = score([DOC], [[]])
    assert s.by_type["person"] == (0, 1)
