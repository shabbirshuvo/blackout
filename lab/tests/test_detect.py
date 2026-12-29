import numpy as np

from lab.detect import to_spans, translate, windows


def test_windows_cover_everything_and_overlap():
    parts = list(windows(1000, 254, 64))
    assert parts[0] == (0, 254)
    assert parts[-1][1] == 1000
    assert all(b[0] == a[1] - 64 for a, b in zip(parts, parts[1:], strict=False))
    assert list(windows(10, 254, 64)) == [(0, 10)]


def test_neighbouring_tokens_of_one_kind_become_one_span():
    tags = ["O", "B-PERSON", "I-PERSON", "O", "B-ADDRESS"]
    offsets = [(0, 4), (5, 9), (9, 14), (14, 15), (16, 22)]
    text = "Frau Anna Berg, 12345 "
    probs = np.eye(5)
    assert to_spans(text, probs, offsets, tags) == [(5, 14, "PERSON"), (16, 21, "ADDRESS")]


def test_foreign_labels_are_translated_and_the_rest_becomes_harmless():
    tags = ["O", "B-GIVEN_NAME", "I-SURNAME", "B-CITY", "B-GENDER"]
    probs = np.array([[0.1, 0.3, 0.3, 0.1, 0.2], [0.2, 0.1, 0.1, 0.1, 0.5]])
    ours, new = translate(tags, probs)
    assert ours == ["O", "ADDRESS", "PERSON"]
    assert np.allclose(new, [[0.3, 0.1, 0.6], [0.7, 0.1, 0.2]])
