"""Real German sentences written by people: GermEval 2014 test part (CC-BY 4.0, Benikova et al.).

They mention real, mostly public people, so the file stays in cache/ and out of Git.
Only names of people are marked. It shows how a model does outside made-up letters.
"""

import json

import pyarrow.parquet as pq

from .build_testset import FOLDER

CACHE = FOLDER.parent / "cache"
PERSON = (19, 20)  # B-PER, I-PER
COUNT = 1000


def main() -> None:
    rows = pq.read_table(CACHE / "germeval_test.parquet").slice(0, COUNT)
    with (CACHE / "news.jsonl").open("w", encoding="utf-8", newline="\n") as out:
        for row in rows.to_pylist():
            text, spans, tight = "", [], True
            for token, tag in zip(row["tokens"], row["ner_tags"], strict=True):
                if not tight and token not in {".", ",", ")", "?", "!", ":", ";", "“", "%"}:
                    text += " "
                tight = token in {"(", "„"}
                if tag == PERSON[1] and spans and spans[-1]["end"] >= len(text) - 1:
                    spans[-1]["end"] = len(text) + len(token)
                elif tag in PERSON:
                    start = len(text)
                    spans.append({"start": start, "end": start + len(token), "type": "person"})
                text += token
            document = {"id": f"news-{row['id']}", "lang": "de", "text": text, "spans": spans}
            out.write(json.dumps(document, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
