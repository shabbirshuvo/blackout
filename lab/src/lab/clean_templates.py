"""Finds names that the writers wrote out instead of using a field. They would teach missing.

The trained model reads its own training documents. What it calls personal although it is marked as
harmless is written to trainset/suspicious.json and not used for learning any more. A model learns
mistakes by heart, so each half of the letters is read by a model that has never seen it:
  python -m lab.train half0 --without 0 --epochs 1.5   (and the same with 1)
  python -m lab.clean_templates half0 half1
Then lab.train_data and lab.train again.
"""

import json
import random
import sys
from collections import Counter

import numpy as np
import torch
from tokenizers import Tokenizer

from .detect import windows
from .documents import FIELD
from .people import World
from .train import RUNS, load
from .train_data import LAB, half, key, templates
from .train_people import TrainWorld


def literal_parts(template: str, rng: random.Random, lang: str):
    """Text with fields filled, and for every place in it the place in the template (or -1)."""
    world: World = TrainWorld(rng, lang)
    text, origin, at = "", [], 0
    for m in FIELD.finditer(template):
        text += template[at : m.start()]
        origin += range(at, m.start())
        value = world.value(m[1] + m[2], m[3] or "")
        text += value
        origin += [-1] * len(value)
        at = m.end()
    return text + template[at:], origin + list(range(at, len(template)))


def main() -> None:
    models = [load(RUNS / run).cuda().eval() for run in sys.argv[1:3]]
    folder = RUNS / sys.argv[1]
    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
    result, seen = {}, Counter()
    for t in templates():
        model = models[half(t)]
        text, origin = literal_parts(t["template"], random.Random(5), t["lang"])
        e = tokenizer.encode(text, add_special_tokens=False)
        personal = np.zeros(len(e.ids))
        for a, b in windows(len(e.ids), 254, 64):
            ids = torch.tensor([[0, *e.ids[a:b], 2]]).cuda()
            with torch.no_grad(), torch.autocast("cuda", torch.float16):
                soft = model(input_ids=ids, attention_mask=ids * 0 + 1).logits.float().softmax(-1)
            personal[a:b] = np.maximum(personal[a:b], 1 - soft[0, 1:-1, 0].cpu().numpy())
        places = sorted(
            {
                origin[i]
                for p, (start, end) in zip(personal, e.offsets, strict=True)
                if p > 0.2
                for i in range(start, end)
                if origin[i] >= 0 and text[i].isalnum()
            }
        )
        spans = []
        for i in places:
            if spans and not t["template"][spans[-1][1] : i].strip(" -.'’"):
                spans[-1][1] = i + 1
            else:
                spans.append([i, i + 1])
        if spans:
            result[key(t)] = spans
            seen.update(t["template"][a:b] for a, b in spans)
    (LAB / "trainset" / "suspicious.json").write_text(json.dumps(result), "utf-8")
    print(len(result), "templates,", sum(seen.values()), "places")
    print(seen.most_common(150))


if __name__ == "__main__":
    main()
