"""Collects words for the training documents from German Wikipedia: first names, surnames, towns.

Names are torn apart and joined again by chance, so that nobody real comes out on purpose.
Names of people and streets of the test documents are left out. Everything stays in cache/.
Usage: python -m lab.lexicon   (needs cache/wiki/de10.parquet, see fetch.sh)
"""

import json
import re
from collections import Counter
from importlib import import_module

import pyarrow.parquet as pq

from .build_testset import FOLDER

CACHE = FOLDER.parent / "cache"
FILE = CACHE / "lexicon.json"
WORD = r"[A-ZÀ-ÖØ-ÞĀ-Ž][a-zß-öø-ÿā-ž’']+(?:-[A-ZÀ-ÖØ-ÞĀ-Ž][a-zß-öø-ÿā-ž’']+)*"
PERSON = re.compile(
    rf"^({WORD})(?: {WORD}| [A-Z]\.)* ((?:von |van |de |zu |von der |van der )?{WORD}) "
    r"\((?:geboren|\*|né|geb)"
)
TOWN = re.compile(
    rf"^({WORD}(?:[ -](?:am|an der|im|in|ob der|bei|vor der|{WORD}))*(?: {WORD})?) (?:\([^)]*\) )?"
    r"ist (?:eine|ein) (?:[\w-]+ ){0,4}?(?:Stadt|Gemeinde|Ortsgemeinde|Kreisstadt|Ortsteil|"
    r"Stadtteil|Dorf|Kleinstadt|Markt)\b.{0,160}(?:Deutschland|Bayern|Hessen|Sachsen|Thüringen|"
    r"Rheinland|Niedersachsen|Holstein|Brandenburg|Württemberg|Westfalen|Mecklenburg|Saarland)"
)


LOCALES = ["tr_TR", "pl_PL", "it_IT", "hr_HR", "ro_RO", "es_ES", "fr_FR", "nl_NL", "sv_SE", "da_DK", "hu_HU", "de_DE", "de_AT", "de_CH", "cs_CZ", "az_AZ", "vi_VN", "pt_PT", "fi_FI", "en_GB", "en_US", "en_IN"]


def from_faker(names: set[str]) -> dict:
    """Name lists of the Faker package for people with roots in other countries."""
    result = {}
    for locale in LOCALES:
        provider = import_module(f"faker.providers.person.{locale}").Provider
        found = {"first": set(), "last": set()}
        for attribute in dir(provider):
            kind = "first" if "first_name" in attribute else "last"
            if not re.search(r"(first|last)_names?", attribute):
                continue
            values = getattr(provider, attribute)
            if isinstance(values, (tuple, list, dict)):
                found[kind].update(v for v in values if isinstance(v, str))
        result[locale] = {
            k: sorted(n for n in v if len(n) > 1 and not (words(n) & names))
            for k, v in found.items()
        }
        if not all(result[locale].values()):
            del result[locale]
    return result


def words(text: str) -> set[str]:
    return {w.lower() for w in re.findall(r"[^\W\d_]{2,}", text)}


def test_words() -> tuple[set[str], set[str]]:
    """Every word that stands in a name, and every street, of the test documents."""
    names, streets = set(), set()
    for line in (FOLDER / "documents.jsonl").read_text("utf-8").splitlines():
        doc = json.loads(line)
        for span in doc["spans"]:
            value = doc["text"][span["start"] : span["end"]]
            if span["type"] == "person":
                names |= words(value)
                names |= {w[:-1] for w in words(value) if w.endswith("s")}
            elif span["type"] == "address":
                street = re.split(r" \d", value)[0]
                if not re.match(r"\d", value):
                    streets.add(street.lower())
    return names - {"von", "van", "der", "zu", "de", "den"}, streets


def main() -> None:
    first, last, towns, pieces = Counter(), Counter(), Counter(), []
    file = pq.ParquetFile(CACHE / "wiki" / "de10.parquet")
    for batch in file.iter_batches(2000, columns=["text"]):
        for text in batch.column(0).to_pylist():
            start = text[:400].split("\n", 1)[0]
            if m := PERSON.match(start):
                first[m[1]] += 1
                last[m[2]] += 1
            elif (m := TOWN.match(start)) and not re.match(r"(Der|Die|Das) ", m[1]):
                towns[m[1]] += 1
            if len(pieces) < 60000 and len(text) > 600:
                pieces.append(text[:3000])
    names, _ = test_words()
    clean = lambda c: {w: n for w, n in c.items() if not (words(w) & names) and len(w) > 2}  # noqa: E731
    result = {"first": clean(first), "last": clean(last), "towns": sorted(towns)}
    result["faker"] = from_faker(names)
    FILE.write_text(json.dumps(result, ensure_ascii=False), "utf-8")
    (CACHE / "wiki" / "text.json").write_text(json.dumps(pieces, ensure_ascii=False), "utf-8")
    print({k: len(v) for k, v in result.items()}, len(pieces), "texts")


if __name__ == "__main__":
    main()
