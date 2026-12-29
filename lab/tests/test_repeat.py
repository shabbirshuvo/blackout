from lab.repeat import repeat_names


def test_a_found_name_is_hidden_everywhere():
    text = "Mercedes Hörle mietet. Hörle zahlt, Hörles Miete, MERCEDES HÖRLE. Hörlemann nicht."
    spans = repeat_names(text, [(0, 14, "PERSON")])
    assert [text[a:b] for a, b, _ in spans] == [
        "Mercedes Hörle",
        "Hörle",
        "Hörles",
        "MERCEDES HÖRLE",
    ]


def test_small_and_ordinary_words_are_not_repeated():
    text = "Anna von der Heide kommt. Der Weg von der Post. An der Heide blüht es."
    spans = repeat_names(text, [(0, 18, "PERSON")])
    assert [text[a:b] for a, b, _ in spans] == ["Anna von der Heide", "Heide"]


def test_a_single_found_word_is_only_repeated_when_the_model_is_sure():
    text = "Anamnese folgt. Anamnese ohne Befund."
    assert len(repeat_names(text, [(0, 8, "PERSON")])) == 1
