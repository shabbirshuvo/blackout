"""Searches finished PDFs for the secrets with tools that have nothing to do with our own."""

import json
import re
import sys
from pathlib import Path

from pdfminer.high_level import extract_text
from pypdf import PdfReader
from pypdf.generic import ArrayObject, DictionaryObject, StreamObject

folder = Path(sys.argv[1])
secrets = json.loads((folder / "secrets.json").read_text("utf-8"))


def plain(text: str) -> str:
    return re.sub(r"[\s\u00ad\ufffe-]", "", text).lower()


def everything(reader: PdfReader) -> dict[str, str]:
    """All strings and streams in the file, also those no viewer shows."""
    found: dict[str, str] = {}

    def walk(value, where):
        if isinstance(value, StreamObject):
            try:
                found[f"{where} stream"] = value.get_data().decode("latin-1")
            except Exception:
                found[f"{where} stream"] = ""
        if isinstance(value, DictionaryObject):
            for key, item in value.items():
                walk(item, f"{where}{key}")
        elif isinstance(value, ArrayObject):
            for item in value:
                walk(item, where)
        elif isinstance(value, (str, bytes)):
            text = value if isinstance(value, str) else value.decode("latin-1")
            found[where] = found.get(where, "") + " " + text

    for number in range(1, reader.trailer["/Size"]):
        try:
            walk(reader.get_object(number), f"object {number} ")
        except Exception:
            continue
    return found


leaks = 0
for path in sorted(folder.glob("*.pdf")):
    reader = PdfReader(path)
    places = {"pypdf text": " ".join(p.extract_text() for p in reader.pages),
              "pdfminer text": extract_text(path), "raw file": path.read_bytes().decode("latin-1"),
              **everything(reader)}  # fmt: skip
    hits = {}
    for where, text in places.items():
        variants = [plain(text), plain(text.encode("latin-1", "ignore").decode("utf-8", "ignore")),
                    plain(text.replace("\x00", ""))]  # fmt: skip
        for secret in secrets:
            if any(plain(secret) in v for v in variants):
                hits.setdefault(where, []).append(secret)
    kept = "850,00" in places["pypdf text"] and "Kaution" in places["pypdf text"]
    print(f"{path.name}: other text kept: {kept}; places with secrets: {len(hits)}")
    for where, names in hits.items():
        print("   ", where, "→", ", ".join(names)[:110])
    if path.name.startswith("clean-") and (hits or not kept):
        leaks += 1
    if not path.name.startswith("clean-") and not hits:
        leaks += 1  # the search itself must be able to find something
print("Nothing left in the cleaned files." if not leaks else f"{leaks} FILES WITH PROBLEMS")
sys.exit(leaks > 0)
