"""Difficult PDFs: forms, stamps, layers, unseen text, scans. Usage: python strange.py <folder>"""

import io
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import (
    ArrayObject,
    BooleanObject,
    DecodedStreamObject,
    DictionaryObject,
    FloatObject,
    NameObject,
    NumberObject,
    TextStringObject,
)
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

N, T = NameObject, TextStringObject
OUT = Path(sys.argv[1]) / "strange"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 595, 842


def numbers(*values):
    return ArrayObject([FloatObject(v) for v in values])


def canvas(name):
    c = Canvas(str(OUT / name), pagesize=(W, H))
    c.setFont("Helvetica", 12)
    return c


# A filled form. The second field has no picture of its own, as some programs leave it.
c = canvas("form.pdf")
c.drawString(60, 760, "Antrag auf Erstattung")
c.drawString(60, 703, "Name:")
c.drawString(60, 663, "Ort:")
c.acroForm.textfield(name="name", value="Mercedes Hörle", x=120, y=695, width=250, height=22)
c.acroForm.textfield(name="ort", value="Tübingen", x=120, y=655, width=250, height=22)
c.acroForm.checkbox(name="ja", checked=True, x=60, y=620, size=16)
c.drawString(85, 624, "Ich stimme zu.")
c.save()
writer = PdfWriter(clone_from=PdfReader(OUT / "form.pdf"))
for note in writer.pages[0]["/Annots"]:
    note = note.get_object()
    if note.get("/T") == "ort":
        del note[N("/AP")]
writer._root_object["/AcroForm"].get_object()[N("/NeedAppearances")] = BooleanObject(True)
writer.write(OUT / "form.pdf")

# Notes on the page: a text box and a stamp are visible, the sticky note only shows an icon.
c = canvas("notes.pdf")
c.drawString(60, 760, "Dieser Satz bleibt stehen.")
c.showPage()
c.save()
writer = PdfWriter(clone_from=PdfReader(OUT / "notes.pdf"))
page = writer.pages[0]


def look(text, width, height):
    s = DecodedStreamObject()
    s.set_data(f"BT /F1 12 Tf 4 6 Td ({text}) Tj ET".encode("cp1252"))
    font = DictionaryObject({
        N("/Type"): N("/Font"), N("/Subtype"): N("/Type1"), N("/BaseFont"): N("/Helvetica"),
        N("/Encoding"): N("/WinAnsiEncoding"),
    })  # fmt: skip
    s.update({
        N("/Type"): N("/XObject"), N("/Subtype"): N("/Form"), N("/BBox"): numbers(0, 0, width, height),
        N("/Resources"): DictionaryObject({N("/Font"): DictionaryObject({N("/F1"): font})}),
    })  # fmt: skip
    return writer._add_object(s)


def note(kind, box, text, **more):
    d = DictionaryObject({
        N("/Type"): N("/Annot"), N("/Subtype"): N(kind), N("/Rect"): numbers(*box),
        N("/Contents"): T(text), N("/F"): NumberObject(4),
    })  # fmt: skip
    d.update({N("/" + k): v for k, v in more.items()})
    return writer._add_object(d)


def shown(text, width, height):
    return DictionaryObject({N("/N"): look(text, width, height)})


page[N("/Annots")] = ArrayObject([
    note("/FreeText", (60, 700, 300, 720), "geheim", AP=shown("Im Textfeld: Mercedes H\\366rle", 240, 20)),
    note("/Stamp", (60, 650, 300, 670), "geheim", AP=shown("Stempel: Frau H\\366rle", 240, 20)),
    note("/Text", (400, 700, 420, 720), "Notizzettel: Mercedes Hörle", AP=shown("ICON", 20, 20)),
])  # fmt: skip
writer.write(OUT / "notes.pdf")

# Text that nobody sees: white, under a black bar, outside of the page, on a hidden layer.
c = canvas("unseen.pdf")
c.drawString(60, 780, "Sichtbar: Dieser Satz bleibt stehen.")
c.setFillGray(1)
c.drawString(60, 740, "Weiss auf weiss: Geheimwort Zitrone")
c.setFillGray(0)
c.drawString(60, 700, "Unter dem Balken: Geheimwort Melone")
c.rect(55, 694, 260, 18, fill=1)
c.drawString(60, 1200, "Neben der Seite: Geheimwort Kirsche")
text = c.beginText(60, 660)
text.setTextRenderMode(3)
text.textLine("Unsichtbar: Geheimwort Pflaume")
c.saveState()
c.drawText(text)
c.restoreState()
text = c.beginText(60, 620)
text.setTextRenderMode(0)
text.textLine("Hellgrau, aber lesbar.")
c.setFillGray(0.8)
c.drawText(text)
c.save()


def layered(name, visible):
    """A drawing and a text on a layer that is switched off."""
    writer = PdfWriter()
    font = writer._add_object(DictionaryObject({
        N("/Type"): N("/Font"), N("/Subtype"): N("/Type1"), N("/BaseFont"): N("/Helvetica"),
    }))  # fmt: skip
    layer = writer._add_object(DictionaryObject({N("/Type"): N("/OCG"), N("/Name"): T("Entwurf")}))
    page = writer.add_blank_page(W, H)
    s = DecodedStreamObject()
    s.set_data(b"BT /F1 12 Tf 60 780 Td (Sichtbar: Dieser Satz bleibt stehen.) Tj ET\n"
               b"/OC /L1 BDC 0.8 0 0 rg 60 400 200 100 re f 100 300 m 200 350 l 300 250 l 250 200 l 90 210 l "
               b"80 250 l h f 0 g BT /F1 12 Tf 60 600 Td (Entwurf: Geheimwort Traube) Tj ET EMC\n")  # fmt: skip
    page[N("/Contents")] = writer._add_object(s)
    page[N("/Resources")] = DictionaryObject({
        N("/Font"): DictionaryObject({N("/F1"): font}),
        N("/Properties"): DictionaryObject({N("/L1"): layer}),
    })  # fmt: skip
    state = N("/ON") if visible else N("/OFF")
    writer._root_object[N("/OCProperties")] = DictionaryObject({
        N("/OCGs"): ArrayObject([layer]), N("/D"): DictionaryObject({state: ArrayObject([layer])}),
    })  # fmt: skip
    writer.write(OUT / name)


layered("layer-off.pdf", False)
layered("layer-on.pdf", True)

# Attachments and a page without anything.
writer = PdfWriter(clone_from=PdfReader(OUT / "notes.pdf"))
writer.add_blank_page(W, H)
writer.add_attachment("liste.txt", b"Mercedes")
writer.add_attachment("zwei.txt", b"Mercedes")
writer.write(OUT / "attachments.pdf")

LETTER = [
    "Mercedes Hörle", "Zum Sportplatz 146 b", "72074 Tübingen", "", "Stadtwerke Musterstadt",
    "Kundenservice", "", "Kündigung meines Vertrags", "", "Sehr geehrter Herr Ostermann,", "",
    "hiermit kündige ich den Vertrag zum 28. Februar. Die Kaution in Höhe von",
    "850,00 Euro überweisen Sie bitte auf das Konto DE89 3704 0044 0532 0130 00.",
    "Sie erreichen mich unter 0171 5550123 oder m.hoerle@example.org.", "",
    "Mit freundlichen Grüßen", "Mercedes Hörle",
]  # fmt: skip


def scan(turn=0, dots=150):
    """A letter as a scanner sees it: a little crooked, grey and noisy."""
    chance, scale = random.Random(1), dots / 72
    image = Image.new("L", (round(W * scale), round(H * scale)), 246)
    pen, font = ImageDraw.Draw(image), ImageFont.truetype("C:/Windows/Fonts/times.ttf", round(12 * scale))
    for i, line in enumerate(LETTER):
        pen.text((60 * scale, (80 + i * 20) * scale), line, fill=40, font=font)
    image = image.rotate(0.6, fillcolor=246, resample=Image.BICUBIC).filter(ImageFilter.GaussianBlur(0.5))
    data = bytearray(image.tobytes())
    for _ in range(len(data) // 300):
        data[chance.randrange(len(data))] = chance.randrange(256)
    return Image.frombytes("L", image.size, bytes(data)).rotate(turn, expand=True)


def scanned(name, turn=0, header=""):
    c = canvas(name)
    packed = io.BytesIO()
    scan(turn).convert("RGB").save(packed, "JPEG", quality=70)
    c.drawImage(ImageReader(packed), 0, 0, W, H) if turn != 90 else c.drawImage(ImageReader(packed), 0, 200, W, W * W / H)
    if header:
        c.setFont("Helvetica", 7)
        c.drawString(20, 830, header)
    c.save()


scanned("scan.pdf")
scanned("scan-upside-down.pdf", 180)
scanned("scan-sideways.pdf", 90)
scanned("scan-fax.pdf", header="FAX 29.12.2026 08:15 SEITE 1/1")

# A slanted stamp over other text: one big box around it would hide the text.
c = canvas("slanted.pdf")
for i in range(20):
    c.drawString(60, 700 - i * 20, f"Zeile {i} bleibt stehen, egal was quer darüber steht.")
c.saveState()
c.translate(120, 380)
c.rotate(40)
c.setFont("Helvetica", 40)
c.drawString(0, 0, "Mercedes")
c.restoreState()
c.save()

# A page of thousands of small parts, as some programs of authorities write them.
c = canvas("many-parts.pdf")
c.drawString(60, 780, "Frau Mercedes Hörle")
for i in range(9000):
    c.rect(20 + i % 100 * 5, 20 + i // 100 * 7, 2, 2, fill=1, stroke=0)
c.showPage()
c.drawString(60, 780, "Seite zwei bleibt Text")
c.save()

# A font that does not say which letters it draws: the page looks normal, but its text is "$/&45*0".
c = canvas("no-letters.pdf")
c.setFont("Helvetica", 14)
for i, line in enumerate(LETTER):
    c.drawString(60, 760 - i * 22, line)
c.save()
writer = PdfWriter(clone_from=PdfReader(OUT / "no-letters.pdf"))
wrong = DecodedStreamObject()
pairs = "\n".join(f"<{n:02X}> <{33 + n * 7 % 31:04X}>" for n in range(48, 123))
wrong.set_data(
    f"/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def 1 begincodespacerange <00> <FF> endcodespacerange 75 beginbfchar\n{pairs}\nendbfchar endcmap end end".encode()
)
for font in writer.pages[0]["/Resources"]["/Font"].values():
    font.get_object()[N("/ToUnicode")] = writer._add_object(wrong)
writer.write(OUT / "no-letters.pdf")
