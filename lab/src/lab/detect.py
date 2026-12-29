"""Runs a token model over long texts and returns spans, the same way the browser will do it."""

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

MODELS = Path(__file__).resolve().parents[2] / "cache" / "models"
APP = MODELS.parents[1] / "model"  # the model that the app uses


# Every model has its own label names. They are translated to ours; all others count as harmless.
LABELS = {
    "PERSON": "PERSON PERSON_L2 GIVEN_NAME SURNAME PERSON_NAME PERSON_ALIAS PROPER_NAME",
    "ADDRESS": "ADDRESS BUILDING_NUMBER CITY STREET_ADDRESS STREET_NAME SECONDARY_ADDRESS ZIP_CODE "
    "POSTAL_ADDRESS LOCATION",
    "EMAIL": "EMAIL EMAIL_ADDRESS CONTACT_HANDLE",
    "PHONE": "PHONE FAX_NUMBER PHONE_NUMBER",
    "BIRTH": "DATE_OF_BIRTH",
    "NUMBER": "ID_NUMBER FINANCIAL ACCOUNT_NUMBER CREDIT_DEBIT_CARD CUSTOMER_ID DRIVERS_LICENSE "
    "EMPLOYEE_ID GOVERNMENT_ID IBAN LICENSE_PLATE MEDICAL_RECORD_NUMBER PASSPORT SSN SWIFT_BIC "
    "TAX_ID ACCOUNT_IDENTIFIER BANK_ACCOUNT_IDENTIFIER DOCUMENT_IDENTIFIER PAYMENT_CARD "
    "PERSON_IDENTIFIER VEHICLE_IDENTIFIER",
    "ONLINE": "USERNAME URL URL_L2 SECRET PASSWORD IDENTIFYING_LINK AUTH_SECRET",
    "ORG": "ORG COMPANY_NAME ORGANIZATION_NAME",
}
OURS = {theirs: ours for ours, names in LABELS.items() for theirs in names.split()}


def translate(tags: list[str], probs: np.ndarray) -> tuple[list[str], np.ndarray]:
    names = [OURS.get(tag.split("-", 1)[-1], "O") for tag in tags]
    new = ["O", *sorted(set(names) - {"O"})]
    result = np.zeros((len(probs), len(new)), probs.dtype)
    for column, name in enumerate(names):
        result[:, new.index(name)] += probs[:, column]
    return new, result


def windows(count: int, size: int, overlap: int):
    start = 0
    while True:
        end = min(start + size, count)
        yield start, end
        if end == count:
            return
        start = end - overlap


def to_spans(text: str, probs: np.ndarray, offsets: list, tags: list[str], o_bias: float = 1.0):
    """`o_bias` below 1 makes the model more careful: it hides more and misses less."""
    probs = probs.copy()
    probs[:, tags.index("O")] *= o_bias
    spans: list[list] = []
    for tag, (start, end) in zip((tags[i] for i in probs.argmax(1)), offsets, strict=True):
        if tag == "O" or start == end:
            continue
        kind = tag.split("-", 1)[-1]
        # Words of the same kind with only spaces between them belong together.
        if spans and spans[-1][2] == kind and not text[spans[-1][1] : start].strip():
            spans[-1][1] = end
        else:
            spans.append([start, end, kind])
    result = []
    for start, end, kind in spans:
        while start < end and not text[start].isalnum() and text[start] not in "+(":
            start += 1
        while end > start and not text[end - 1].isalnum():
            end -= 1
        if start < end:
            result.append((start, end, kind))
    return result


class Detector:
    def __init__(
        self, folder: str | Path, model: str, size: int = 256, overlap: int = 64, sub: str = ""
    ):
        base = MODELS / folder / sub
        config = json.loads((base / "config.json").read_text("utf-8"))
        labels = config["id2label"]
        self.raw_tags = [labels[str(i)] for i in range(len(labels))]
        self.tags = translate(self.raw_tags, np.zeros((0, len(labels))))[0]
        self.tokenizer = Tokenizer.from_file(str(base / "tokenizer.json"))
        options = ort.SessionOptions()
        options.intra_op_num_threads = 4
        self.session = ort.InferenceSession(str(base / model), options)
        self.names = {i.name for i in self.session.get_inputs()}
        self.size, self.overlap = size, overlap
        special = self.tokenizer.encode("", add_special_tokens=True).ids
        self.first, self.last = special[0], special[-1]

    def probabilities(self, text: str):
        encoded = self.tokenizer.encode(text, add_special_tokens=False)
        total = np.zeros((len(encoded.ids), len(self.raw_tags)), np.float32)
        for start, end in windows(len(encoded.ids), self.size - 2, self.overlap):
            ids = np.array([[self.first, *encoded.ids[start:end], self.last]], np.int64)
            feed = {"input_ids": ids, "attention_mask": np.ones_like(ids)}
            if "token_type_ids" in self.names:
                feed["token_type_ids"] = np.zeros_like(ids)
            logits = self.session.run(None, feed)[0][0][1:-1].astype(np.float32)
            soft = np.exp(logits - logits.max(1, keepdims=True))
            soft /= soft.sum(1, keepdims=True)
            # Where two pieces overlap, words far from the edge know more about their surroundings.
            n = end - start
            edge = np.minimum(np.arange(n), np.arange(n)[::-1]) + 1.0
            total[start:end] += soft * edge[:, None]
        total /= total.sum(1, keepdims=True)
        return translate(self.raw_tags, total)[1], encoded.offsets

    def __call__(self, text: str, o_bias: float = 1.0):
        if not text.strip():
            return []
        probs, offsets = self.probabilities(text)
        return to_spans(text, probs, offsets, self.tags, o_bias)


def known() -> dict:
    """Free models to compare with. Sizes are the download without the tokenizer."""
    own = {"app": lambda: Detector(APP, "model.onnx")} | {
        f.name: lambda f=f: Detector(f.name, "model.onnx") for f in sorted(MODELS.glob("own-*-q*"))
    }
    return own | {
        "newmean-small (7 MB)": lambda: Detector("newmean-small", "onnx/model_q4.onnx"),
        "newmean-medium (14 MB)": lambda: Detector("newmean-medium", "onnx/model_q4.onnx"),
        "newmean-large (21 MB)": lambda: Detector("newmean-large", "onnx/model_q4.onnx"),
        "nym int8 (139 MB)": lambda: Detector("nym-int8", "model_int8.onnx", 512, 64, "int8"),
        "bardsai (279 MB)": lambda: Detector("bardsai", "onnx/model_quantized.onnx", 512, 64),
    }
