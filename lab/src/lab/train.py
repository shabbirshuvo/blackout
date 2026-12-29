"""Trains our own model on this computer. Never reads lab/testset.

Usage: python -m lab.train <name> [--epochs 4] [--rate 7e-5] [--from <folder>]
Needs: lab.shrink and lab.train_data first. The result goes to runs/<name>/.
"""

import argparse
import json
import random
import shutil
import time

import numpy as np
import torch
from transformers import BertConfig, BertForTokenClassification, get_cosine_schedule_with_warmup

from .detect import translate, windows
from .repeat import repeat_names
from .score import score
from .train_data import BASE, CACHE, LAB, TAGS

RUNS = LAB / "runs"
BATCH = 32


def load(folder) -> BertForTokenClassification:
    config = BertConfig.from_pretrained(folder)
    config.id2label = dict(enumerate(TAGS))
    config.label2id = {t: i for i, t in enumerate(TAGS)}
    return BertForTokenClassification.from_pretrained(folder, config=config)


def judge(model, documents: list[dict], tokenizer) -> dict:
    """The same way of reading as in the app, on the development documents."""
    from .detect import to_spans

    model.eval()
    jobs, encoded = [], [tokenizer.encode(d["text"], add_special_tokens=False) for d in documents]
    for n, e in enumerate(encoded):
        jobs += [(n, a, b) for a, b in windows(len(e.ids), 254, 64)]
    jobs.sort(key=lambda j: j[2] - j[1])
    total = [np.zeros((len(e.ids), len(TAGS)), np.float32) for e in encoded]
    with torch.no_grad(), torch.autocast("cuda", torch.float16):
        for at in range(0, len(jobs), 64):
            part = jobs[at : at + 64]
            ids = np.ones((len(part), part[-1][2] - part[-1][1] + 2), np.int64)
            for row, (n, a, b) in enumerate(part):
                ids[row, : b - a + 2] = [0, *encoded[n].ids[a:b], 2]
            tokens = torch.from_numpy(ids).cuda()
            soft = model(input_ids=tokens, attention_mask=tokens != 1).logits.float().softmax(-1)
            soft = soft.cpu().numpy()
            for row, (n, a, b) in enumerate(part):
                edge = np.minimum(np.arange(b - a), np.arange(b - a)[::-1]) + 1.0
                total[n][a:b] += soft[row, 1 : b - a + 1] * edge[:, None]
    result = {}
    for lang in ("de", "en", "news"):
        for bias in (1.0, 0.1, 0.02):
            docs, found = [], []
            for d, e, t in zip(documents, encoded, total, strict=True):
                if d["lang"] != lang or not e.ids:
                    continue
                tags, probs = translate(TAGS, t / t.sum(1, keepdims=True))
                spans = repeat_names(d["text"], to_spans(d["text"], probs, e.offsets, tags, bias))
                docs.append(d)
                found.append([s for s in spans if lang != "news" or s[2] == "PERSON"])
            r = score(docs, found)
            result[f"{lang} {bias}"] = (round(r.miss * 100, 2), round(r.over * 100, 2))
    model.train()
    return result


def main() -> None:
    from tokenizers import Tokenizer

    p = argparse.ArgumentParser()
    p.add_argument("name")
    p.add_argument("--epochs", type=float, default=4)
    p.add_argument("--rate", type=float, default=7e-5)
    p.add_argument("--start", default=str(BASE))
    p.add_argument("--steps", type=int, default=0, help="stop early, to measure the speed")
    p.add_argument("--without", type=int, default=-9, help="leave out half 0 or 1 of the letters")
    a = p.parse_args()
    random.seed(0), np.random.seed(0), torch.manual_seed(0)
    target = RUNS / a.name
    target.mkdir(parents=True, exist_ok=True)
    data = [np.load(CACHE / f) for f in ("letters.npz", "news.npz")]
    ids = np.concatenate([d["ids"] for d in data])
    labels = np.concatenate([d["labels"] for d in data])
    use = np.concatenate([d["halves"] for d in data]) != a.without
    ids, labels = ids[use], labels[use]
    lengths = (ids != 1).sum(1)
    model = load(a.start).cuda().train()
    steps = a.steps or int(len(ids) / BATCH * a.epochs)
    slow = [q for n, q in model.named_parameters() if q.ndim < 2]
    decay = [q for n, q in model.named_parameters() if q.ndim >= 2]
    optimizer = torch.optim.AdamW(
        [{"params": decay, "weight_decay": 0.01}, {"params": slow, "weight_decay": 0.0}], lr=a.rate
    )
    schedule = get_cosine_schedule_with_warmup(optimizer, int(steps * 0.06), steps)
    scaler = torch.amp.GradScaler()
    documents = json.loads((CACHE / "dev.json").read_text("utf-8"))
    tokenizer = Tokenizer.from_file(str(BASE / "tokenizer.json"))

    def batches():
        while True:  # pieces of similar length together, in random order
            order = np.random.permutation(len(ids))
            groups = []
            for i in range(0, len(order), BATCH * 50):
                block = order[i : i + BATCH * 50]
                block = block[np.argsort(lengths[block], kind="stable")]
                groups += [block[j : j + BATCH] for j in range(0, len(block), BATCH)]
            random.shuffle(groups)
            yield from groups

    start, losses = time.time(), []
    for step, rows in zip(range(1, steps + 1), batches(), strict=False):
        width = lengths[rows].max()
        x = torch.from_numpy(ids[rows, :width].astype(np.int64)).cuda()
        y = torch.from_numpy(labels[rows, :width].astype(np.int64)).cuda()
        with torch.autocast("cuda", torch.float16):
            logits = model(input_ids=x, attention_mask=x != 1).logits
        loss = torch.nn.functional.cross_entropy(logits.float().transpose(1, 2), y)
        scaler.scale(loss).backward()
        scaler.unscale_(optimizer)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        scaler.step(optimizer)
        scaler.update()
        schedule.step()
        optimizer.zero_grad(set_to_none=True)
        losses.append(loss.detach())
        if step % 100 == 0 or step == 20:
            mean = torch.stack(losses).mean().item()
            losses = []
            print(f"{step}/{steps} loss {mean:.4f}, {time.time() - start:.0f} s", flush=True)
        if step % max(steps // 4, 1) == 0 and not a.steps:
            print(json.dumps(judge(model, documents, tokenizer)), flush=True)
            model.save_pretrained(target)
            shutil.copy(BASE / "tokenizer.json", target)
    print(f"done, {time.time() - start:.0f} s, {torch.cuda.max_memory_allocated() / 2**30:.1f} GB")


if __name__ == "__main__":
    main()
