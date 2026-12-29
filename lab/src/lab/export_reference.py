"""Writes what the Python version finds, so that the app can be compared with it."""

import json

from .build_testset import FOLDER
from .detect import APP, MODELS, Detector, to_spans
from .evaluate import load
from .repeat import repeat_names


def main() -> None:
    detect = Detector(APP, "model.onnx")
    result = []
    for doc in load(FOLDER / "documents.jsonl"):
        probs, offsets = detect.probabilities(doc["text"])
        spans = {}
        for bias in (1.0, 0.1):
            spans[str(bias)] = repeat_names(
                doc["text"], to_spans(doc["text"], probs, offsets, detect.tags, bias)
            )
        encoded = detect.tokenizer.encode(doc["text"], add_special_tokens=False)
        result.append({"id": doc["id"], "ids": encoded.ids, "offsets": offsets, "spans": spans})
    target = MODELS.parent / "reference.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(result), "utf-8")
    print(len(result), "documents →", target)


if __name__ == "__main__":
    main()
