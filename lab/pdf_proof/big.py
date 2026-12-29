"""Makes long documents for speed tests. Usage: python big.py <folder> [pages ...]"""

import json
import sys
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate

folder, root = Path(sys.argv[1]), Path(__file__).parent.parent
lines = (root / "testset" / "documents.jsonl").read_text("utf8").splitlines()
texts = [d["text"] for d in map(json.loads, lines) if d["lang"] == "de"]
style = getSampleStyleSheet()["Normal"]
for pages in map(int, sys.argv[2:] or [12]):
    story = [Paragraph(p, style) for n in range(pages * 2) for p in texts[n % len(texts)].split("\n") if p]
    SimpleDocTemplate(str(folder / "all.pdf")).build(story)
    writer = PdfWriter()
    writer.append(PdfReader(folder / "all.pdf"), pages=(0, pages))
    writer.write(folder / f"text-{pages}.pdf")
(folder / "all.pdf").unlink()
