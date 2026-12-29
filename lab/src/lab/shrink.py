"""Makes a small starting model: multilingual-e5-small (MIT) with only the word pieces that German
and English need. 250,000 pieces become about 36,000. Usage: python -m lab.shrink
"""

import json
import re
from collections import Counter

import pyarrow.parquet as pq
from tokenizers import Tokenizer

from .train_data import BASE, CACHE, templates
from .train_people import lexicon

SOURCE = CACHE / "models" / "e5-small"
GERMAN, ENGLISH, NAMES = 26000, 11000, 5000
LETTERS = re.compile(r"▁?[\u0020-\u024f\u1e00-\u1eff\u2010-\u2044\u20ac▁]")


def main() -> None:
    import torch
    from safetensors.torch import load_file, save_file

    full = Tokenizer.from_file(str(SOURCE / "tokenizer.json"))

    def count(texts: list[str]) -> Counter:
        result = Counter()
        for i in range(0, len(texts), 5000):
            for e in full.encode_batch(texts[i : i + 5000], add_special_tokens=False):
                result.update(e.ids)
        return result

    german = json.loads((CACHE / "wiki" / "text.json").read_text("utf-8"))[:25000]
    german += [t["template"] for t in templates() if t["lang"] == "de"] * 5
    german += [" ".join(r) for r in pq.read_table(CACHE / "germeval_train.parquet")["tokens"].to_pylist()]
    english = pq.read_table(CACHE / "wiki" / "simple.parquet", columns=["text"])["text"].to_pylist()
    english = [t[:3000] for t in english[:25000]] + [t["template"] for t in templates() if t["lang"] == "en"] * 5
    words = lexicon()
    names = [*words["first"], *words["last"], *words["towns"]]
    keep = {0, 1, 2, 3}
    for texts, most in ((german, GERMAN), (english, ENGLISH), (names, NAMES)):
        keep |= {i for i, _ in count(texts).most_common(most)}

    data = json.loads((SOURCE / "tokenizer.json").read_text("utf-8"))
    vocab = data["model"]["vocab"]
    # Every single letter stays, so that any Latin word can still be cut into pieces.
    keep |= {i for i, (piece, _) in enumerate(vocab) if LETTERS.fullmatch(piece)}
    ids = sorted(i for i in keep if i < len(vocab) and vocab[i][0] != "<mask>")
    # The frame of a tokenizer that the app already reads; the pieces are ours.
    frame = json.loads((CACHE / "models" / "newmean-small" / "tokenizer.json").read_text("utf-8"))
    frame["model"]["vocab"] = [vocab[i] for i in ids]
    frame["added_tokens"] = [t for t in frame["added_tokens"] if t["id"] < 4]
    BASE.mkdir(parents=True, exist_ok=True)
    (BASE / "tokenizer.json").write_text(json.dumps(frame, ensure_ascii=False), "utf-8")

    weights = load_file(SOURCE / "model.safetensors")
    name = "embeddings.word_embeddings.weight"
    weights[name] = weights[name][torch.tensor(ids)].clone()
    weights.pop("embeddings.position_ids", None)
    save_file(weights, BASE / "model.safetensors", metadata={"format": "pt"})
    config = json.loads((SOURCE / "config.json").read_text("utf-8")) | {"vocab_size": len(ids)}
    (BASE / "config.json").write_text(json.dumps(config, indent=1), "utf-8")
    small = Tokenizer.from_file(str(BASE / "tokenizer.json"))
    before, after = (sum(len(e.ids) for e in t.encode_batch(german[:3000])) for t in (full, small))
    print(len(ids), "pieces kept, texts get", f"{after / before - 1:.1%}", "longer")


if __name__ == "__main__":
    main()
