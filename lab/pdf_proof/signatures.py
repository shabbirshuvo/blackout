"""Makes letters with made-up signatures, and letters with other drawings that are no signature.

Usage: python signatures.py <folder> [first number]. Writes signatures-<kind>-<part>.pdf and signatures.json, which says
where the ink of every signature is, in points from the top left, or null. Kinds: drawn (lines in the PDF),
pasted (a picture in the PDF), scan (the whole page is one picture). Other first numbers give other letters.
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

W, H, FINE, COUNT = 595, 842, 200 / 72, 40
PARTS = 2  # files per kind, so that they can be measured at the same time
FONTS = ["times", "arial", "calibri", "georgia"]
HANDS = ["segoesc.ttf", "Inkfree.ttf", "segoepr.ttf"]
NAMES = [
    "Sabine Kruse",
    "Jonas Vogt",
    "Marlene Ostermann",
    "Emre Yildirim",
    "Paula Brandt",
    "Helen Whitmore",
]
CLOSINGS = [
    "Mit freundlichen Grüßen",
    "Freundliche Grüße",
    "Hochachtungsvoll",
    "Mit besten Grüßen",
    "Viele Grüße",
    "Yours sincerely,",
    "Kind regards",
    "Yours faithfully,",
]
BODY = [
    "hiermit kündige ich den Vertrag zum nächsten möglichen Termin und bitte um Bestätigung.",
    "Bitte überweisen Sie den offenen Betrag bis zum Ende des Monats auf das bekannte Konto.",
    "Der Zähler wurde am Tag der Übergabe gemeinsam abgelesen. Der Stand ist im Anhang vermerkt.",
    "Please confirm in writing that you have received this letter and the attached documents.",
    "Für Rückfragen erreichen Sie uns von Montag bis Freitag zwischen acht und sechzehn Uhr.",
]  # fmt: skip


def scribble(r, wide, high):
    """Loops and swings from left to right, like a quick signature. Lists of points."""
    strokes, x = [], 0.0
    for _ in range(r.randint(1, 3)):
        line, end, turn = [], min(wide, x + wide * r.uniform(0.4, 1)), r.uniform(0, 6)
        speed, start, size = r.uniform(0.25, 0.7), x, high * r.uniform(0.25, 0.5)
        while x < end:
            fade = 1 - 0.6 * (x - start) / wide
            lift = size * fade * math.sin(turn) + size * 0.3 * math.sin(turn * 0.37)
            line.append((x + size * 0.5 * math.cos(turn), high / 2 + lift))
            turn += speed
            x += r.uniform(0.2, 1.4) * wide / 110
        strokes.append(line)
        x = max(0, x - wide * r.uniform(0.1, 0.5))
    if r.random() < 0.4:
        y = high * r.uniform(0.7, 1)
        strokes.append([(wide * k / 12, y + 2 * math.sin(k)) for k in range(13)])
    return [s for s in strokes if len(s) > 2]


def hand(r, name):
    """A picture of the signature on clear ground, and its size in points."""
    high, scale, ink = r.uniform(18, 48), 4, r.choice([(20, 30, 120), (10, 10, 10), (40, 70, 180)])
    if r.random() < 0.35:
        font = ImageFont.truetype("C:/Windows/Fonts/" + r.choice(HANDS), round(high * 0.8 * scale))
        text = r.choice([name, name.split()[1], name[0] + ". " + name.split()[1]])
        image = Image.new("RGBA", (round(font.getlength(text)) + 40, round(high * 1.6 * scale)))
        ImageDraw.Draw(image).text((20, 0), text, fill=(*ink, 255), font=font)
        lines = None
    else:
        lines = scribble(r, r.uniform(60, 190), high)
        image = Image.new("RGBA", (260 * scale, round((high * 2) * scale)))
        pen, thick = ImageDraw.Draw(image), round(r.uniform(0.7, 1.8) * scale)
        lines = [[(x + 30, y + high / 2) for x, y in s] for s in lines]
        for s in lines:
            pen.line([(x * scale, y * scale) for x, y in s], (*ink, 255), thick, "curve")
    box = image.getbbox()
    image = image.crop(box)
    if lines:
        lines = [[(x - box[0] / scale, y - box[1] / scale) for x, y in s] for s in lines]
    return image, image.width / scale, image.height / scale, lines, ink


def page(canvas, number, kind):
    r = random.Random(number * 7 + len(kind))
    font, size, left = r.choice(FONTS), r.uniform(9.5, 11.5), r.uniform(50, 75)
    name, signed, scan = r.choice(NAMES), number % 4 != 3, kind == "scan"
    image = Image.new("RGB", (round(W * FINE), round(H * FINE)), (r.randint(228, 255),) * 3)
    pen, face = (
        ImageDraw.Draw(image),
        ImageFont.truetype(f"C:/Windows/Fonts/{font}.ttf", round(size * FINE)),
    )
    small = ImageFont.truetype(f"C:/Windows/Fonts/{font}.ttf", round(7.5 * FINE))

    def text(x, y, words, tiny=False):
        if scan:
            pen.text(
                (x * FINE, y * FINE),
                words,
                fill=(25, 25, 25),
                font=small if tiny else face,
                anchor="ls",
            )
        else:
            canvas.setFont({"times": "Times-Roman"}.get(font, "Helvetica"), 7.5 if tiny else size)
            canvas.drawString(x, H - y, words)

    def rule(x1, y1, x2, y2):
        if scan:
            pen.line([v * FINE for v in (x1, y1, x2, y2)], (60, 60, 60), 2)
        else:
            canvas.setLineWidth(0.6)
            canvas.line(x1, H - y1, x2, H - y2)

    y, step = r.uniform(60, 180), size * 1.4
    for line in (
        name,
        "Lindenstraße 48",
        "04277 Leipzig",
        "",
        "Sehr geehrte Damen und Herren,",
        "",
    ):
        text(left, y, line)
        y += step
    for _ in range(r.randint(3, 12)):
        text(left, y, r.choice(BODY))
        y += step * r.choice([1, 1, 2])
    form = r.random() < 0.3
    y += step
    if not form:
        text(left, y, r.choice(CLOSINGS))
    sign, wide, high, lines, ink = hand(r, name)
    x0 = left + r.uniform(-5, 25) + (r.uniform(120, 200) if form else 0)
    # The signature may touch the line above and the name below.
    y0 = y + r.uniform(-2, 14)
    base = y0 + high + r.uniform(-8, 10)
    if form:
        rule(left, base, left + 120, base)
        rule(x0 - 15, base, x0 + 200, base)
        text(left, base + 10, "Ort, Datum", True)
        text(
            x0 - 15,
            base + 10,
            r.choice(["Unterschrift", "Unterschrift des Mieters", "Signature"]),
            True,
        )
    else:
        text(left, base + size, name)
    truth = None
    if signed:
        truth = [x0, y0, x0 + wide, y0 + high]
        if kind == "drawn" and lines:
            canvas.setStrokeColorRGB(*(v / 255 for v in ink))
            canvas.setLineWidth(r.uniform(0.6, 1.6))
            for s in lines:
                path = canvas.beginPath()
                path.moveTo(x0 + s[0][0], H - y0 - s[0][1])
                for a, b in s[1:]:
                    path.lineTo(x0 + a, H - y0 - b)
                canvas.drawPath(path)
            canvas.setStrokeColorRGB(0, 0, 0)
        elif scan:
            small_sign = sign.resize((round(wide * FINE), round(high * FINE)))
            image.paste(small_sign, (round(x0 * FINE), round(y0 * FINE)), small_sign)
        else:
            canvas.drawImage(ImageReader(sign), x0, H - y0 - high, wide, high, mask="auto")
    # Things that are no signature: a table, a logo, bank details in the footer.
    ty = base + 60
    if ty < 640:
        for k in range(4):
            rule(left, ty + k * 18, left + 300, ty + k * 18)
        for k in range(4):
            rule(left + k * 100, ty, left + k * 100, ty + 54)
        text(left + 6, ty + 13, "Zählerstand")
        text(left + 106, ty + 13, "48.213 kWh")
    if scan:
        pen.ellipse([v * FINE for v in (470, 40, 520, 90)], fill=(200, 60, 40))
    else:
        canvas.setFillColorRGB(0.8, 0.2, 0.1)
        canvas.circle(495, H - 65, 25, stroke=0, fill=1)
        canvas.setFillColorRGB(0, 0, 0)
    text(left, 800, "Musterbank · Konto 123 · Seite 1 von 1", True)
    if scan:
        turn = r.uniform(-1, 1)
        image = image.convert("L").rotate(
            turn, fillcolor=image.getpixel((2, 2))[0], resample=Image.BICUBIC
        )
        image = image.filter(ImageFilter.GaussianBlur(r.uniform(0.2, 0.8)))
        data = bytearray(image.tobytes())
        for _ in range(len(data) // 1500):
            data[r.randrange(len(data))] = r.randrange(256)
        packed = io.BytesIO()
        Image.frombytes("L", image.size, bytes(data)).save(
            packed, "JPEG", quality=r.randint(55, 85)
        )
        canvas.drawImage(ImageReader(packed), 0, 0, W, H)
        if truth:
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            dx, dy = (truth[0] + truth[2]) / 2 - W / 2, (truth[1] + truth[3]) / 2 - H / 2
            mx, my = W / 2 + dx * c + dy * s - dx - W / 2, H / 2 - dx * s + dy * c - dy - H / 2
            truth = [truth[0] + mx, truth[1] + my, truth[2] + mx, truth[3] + my]
    canvas.showPage()
    return truth and [round(v, 1) for v in truth]


def main():
    folder, first = Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 0
    folder.mkdir(parents=True, exist_ok=True)
    truth = {}
    for kind in ("drawn", "pasted", "scan"):
        for part in range(PARTS):
            name = f"{kind}-{part}"
            canvas = Canvas(str(folder / f"signatures-{name}.pdf"), pagesize=(W, H))
            numbers = range(part * COUNT // PARTS, (part + 1) * COUNT // PARTS)
            truth[name] = [page(canvas, first + n, kind) for n in numbers]
            canvas.save()
    (folder / "signatures.json").write_text(json.dumps(truth), "utf8")
    print({k: f"{sum(map(bool, v))} signed of {len(v)}" for k, v in truth.items()})


if __name__ == "__main__":
    main()
