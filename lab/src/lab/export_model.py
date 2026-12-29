"""Turns a trained model into the small file for the browser.

Usage: python -m lab.export_model <run> [bits of the layers: 4 or 8]
Result: cache/models/own-<run>-q<bits>/ with model.onnx, tokenizer.json, config.json
"""

import json
import shutil
import sys

import onnx
import torch
from onnxruntime.quantization.matmul_nbits_quantizer import (
    DefaultWeightOnlyQuantConfig,
    MatMulNBitsQuantizer,
)

from .detect import MODELS
from .train import RUNS, load
from .train_data import TAGS


class Plain(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, input_ids, attention_mask):
        return self.model(input_ids=input_ids, attention_mask=attention_mask).logits


def main() -> None:
    run, bits = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 4
    model = Plain(load(RUNS / run)).eval()
    full = RUNS / run / "full.onnx"
    ids = torch.randint(5, 500, (1, 40))
    names = ["input_ids", "attention_mask"]
    torch.onnx.export(
        model, (ids, torch.ones_like(ids)), str(full), input_names=names, output_names=["logits"],
        dynamic_axes={n: {0: "batch", 1: "length"} for n in [*names, "logits"]},
        opset_version=21, dynamo=False,
    )  # fmt: skip
    target = MODELS / f"own-{run}-q{bits}"
    target.mkdir(parents=True, exist_ok=True)
    graph = onnx.load(str(full))
    # The word table always gets 4 bits, it is the biggest part.
    for kind, b in (("Gather", 4), ("MatMul", bits)):
        config = DefaultWeightOnlyQuantConfig(
            block_size=32, is_symmetric=False, accuracy_level=4, bits=b, op_types_to_quantize=(kind,)
        )
        quantizer = MatMulNBitsQuantizer(graph, algo_config=config)
        quantizer.process()
        graph = quantizer.model.model
    onnx.save(graph, str(target / "model.onnx"))
    shutil.copy(RUNS / run / "tokenizer.json", target)
    config = {"model": f"blackout-{run}", "window": 256, "stride": 64}
    config["id2label"] = {str(i): t for i, t in enumerate(TAGS)}
    (target / "config.json").write_text(json.dumps(config, indent=1), "utf-8")
    sizes = {f.name: round(f.stat().st_size / 1e6, 1) for f in target.iterdir()}
    print(target.name, sizes)


if __name__ == "__main__":
    main()
