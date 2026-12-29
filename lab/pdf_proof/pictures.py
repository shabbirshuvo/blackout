"""PDFs where a picture shows the secret, and a page that is turned and cut. Usage: python pictures.py <folder>"""

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader, PdfWriter
from pypdf.generic import RectangleObject
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas

OUT = Path(sys.argv[1]) / "pictures"
OUT.mkdir(exist_ok=True)
SIZE = (595, 842)

# A scanned page: the letters are in the picture, and once more as invisible text on top.
scan = Image.new("L", (SIZE[0] * 2, SIZE[1] * 2), 250)
font = ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 28)
ImageDraw.Draw(scan).text((120, 200), "Mercedes Hörle, Mieterin", fill=0, font=font, anchor="ls")
canvas = Canvas(str(OUT / "scan.pdf"), pagesize=SIZE)
canvas.drawImage(ImageReader(scan), 0, 0, *SIZE)
text = canvas.beginText(60, 742)
text.setFont("Helvetica", 14)
text.setTextRenderMode(3)
text.textLine("Mercedes Hörle, Mieterin")
canvas.drawText(text)
canvas.showPage()
# Second page: only text and a frame. It must stay text.
canvas.setFont("Helvetica", 14)
canvas.rect(50, 720, 400, 50)
canvas.drawString(60, 742, "Mercedes Hörle wohnt hier. Dieser Satz bleibt.")
canvas.save()

canvas = Canvas(str(OUT / "upright.pdf"), pagesize=SIZE)
canvas.setFont("Helvetica", 14)
canvas.drawString(200, 500, "Mercedes Hörle")
canvas.save()
writer = PdfWriter(clone_from=PdfReader(OUT / "upright.pdf"))
page = writer.pages[0]
page.mediabox = page.cropbox = RectangleObject((100, 300, 500, 700))
page.rotate(90)
writer.write(OUT / "turned.pdf")
