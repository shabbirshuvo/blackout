"""Prints the German test documents as if they had been scanned, and notes where every letter stands.

Usage: python scans.py <folder>. Writes scans-0.pdf to scans-5.pdf (one page per document) and scans.json with
the middle of every letter, in points from the top left. The app must not see the letters, only the picture.
"""

import io
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

W, H, LEFT, TOP = 595, 842, 55, 50
FONTS = ["times.ttf", "arial.ttf", "calibri.ttf", "cour.ttf", "georgia.ttf"]
DOTS, SIZES = [150, 200, 300], [9.5, 10.5, 11.5]

folder, root = Path(sys.argv[1]), Path(__file__).parent.parent
lines = (root / "testset" / "documents.jsonl").read_text("utf8").splitlines()
documents = [d for d in map(json.loads, lines) if d["lang"] == "de"]
PARTS = 6
files = [Canvas(str(folder / f"scans-{n}.pdf"), pagesize=(W, H)) for n in range(PARTS)]
truth = []
for number, doc in enumerate(documents):
    chance, dots = random.Random(number), DOTS[number % 3]
    size, scale = SIZES[(number // 3) % 3], dots / 72
    font = ImageFont.truetype("C:/Windows/Fonts/" + FONTS[number % 5], round(size * scale))
    paper = chance.randint(225, 255)
    image = Image.new("L", (round(W * scale), round(H * scale)), paper)
    pen, turn = ImageDraw.Draw(image), chance.uniform(-1.0, 1.0)
    boxes, text, y, at = [], doc["text"], TOP * scale, 0
    step, most = size * 1.3 * scale, (W - 2 * LEFT) * scale
    for paragraph in text.split("\n"):
        start = at
        while start <= at + len(paragraph) and y < (H - TOP) * scale:
            rest = text[start : at + len(paragraph)]
            line = rest
            while font.getlength(line) > most:
                line = line[: line.rstrip().rfind(" ") + 1] or line[:60]
            pen.text((LEFT * scale, y), line, fill=chance.randint(0, 60), font=font)
            for i in range(len(line)):
                a, b = font.getlength(line[:i]), font.getlength(line[: i + 1])
                boxes.append((start + i, LEFT + a / scale, y / scale, LEFT + b / scale, (y + step) / scale))
            y += step
            start += max(len(line), 1)
            if start >= at + len(paragraph):
                break
        at += len(paragraph) + 1
    image = image.rotate(turn, fillcolor=paper, resample=Image.BICUBIC)
    image = image.filter(ImageFilter.GaussianBlur(chance.uniform(0.2, 0.8) * dots / 200))
    data = bytearray(image.tobytes())
    for _ in range(len(data) // 1500):
        data[chance.randrange(len(data))] = chance.randrange(256)
    packed = io.BytesIO()
    Image.frombytes("L", image.size, bytes(data)).save(packed, "JPEG", quality=chance.randint(55, 85))
    canvas = files[number % PARTS]
    canvas.drawImage(ImageReader(packed), 0, 0, W, H)
    canvas.showPage()
    # The middle of every letter, turned like the picture.
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    points = []
    for i, x1, y1, x2, y2 in boxes:
        dx, dy = (x1 + x2) / 2 - W / 2, (y1 + y2) / 2 - H / 2
        points.append([i, round(W / 2 + dx * c + dy * s, 2), round(H / 2 - dx * s + dy * c, 2)])
    truth.append({"id": doc["id"], "text": text, "spans": doc["spans"], "letters": points})
for canvas in files:
    canvas.save()
(folder / "scans.json").write_text(json.dumps(truth), "utf8")
print(len(documents), "pages")
