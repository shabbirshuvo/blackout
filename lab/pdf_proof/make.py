"""Makes the same letter with four programs. Every program stores its text in another way."""

import json
import subprocess
import sys
from pathlib import Path

import typst
from fpdf import FPDF
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table

OUT = Path(sys.argv[1])
SECRETS = ["Mercedes Hörle", "Hörle", "Fiffi Öztürk-Weiß", "Zum Sportplatz 146 b", "74726 Halle (Saale)",
           "DE89 3704 0044 0532 0130 00", "m.hoerle@example.org", "0171 5550123"]  # fmt: skip
LINES = [
    "Mietvertrag Nr. 2026-114",
    "Zwischen Mercedes Hörle, Zum Sportplatz 146 b, 74726 Halle (Saale),",
    "und Fiffi Öztürk-Weiß wird folgender Vertrag geschlossen:",
    "Die Miete beträgt 850,00 Euro und wird auf das Konto DE89 3704 0044 0532 0130 00 bezahlt.",
    "Frau Hörle ist erreichbar unter 0171 5550123 oder m.hoerle@example.org.",
    "Die Kaution von 2.500 Euro ist offiziell vor dem Einzug fällig.",
]
FONT = "C:/Windows/Fonts/arial.ttf"


def fpdf() -> None:
    pdf = FPDF()
    pdf.set_author("Mercedes Hörle")
    pdf.set_title("Mietvertrag Hörle")
    pdf.add_page()
    pdf.add_font("A", fname=FONT)
    pdf.set_font("A", size=12)
    for line in LINES:
        pdf.multi_cell(0, 8, line, new_x="LMARGIN", new_y="NEXT")
    pdf.text_annotation(x=150, y=20, text="Anruf von Frau Hörle", w=10, h=10)
    pdf.output(str(OUT / "fpdf.pdf"))


def reportlab() -> None:
    style = getSampleStyleSheet()["BodyText"]
    style.alignment = 4  # justified: spaces of different width
    mail = '<a href="mailto:m.hoerle@example.org">m.hoerle@example.org</a>'
    parts = [Paragraph(line.replace("m.hoerle@example.org", mail), style) for line in LINES]
    table = Table([["Name", "Konto"], ["Mercedes Hörle", "DE89 3704 0044 0532 0130 00"]])
    SimpleDocTemplate(str(OUT / "reportlab.pdf"), pagesize=A4, author="Mercedes Hörle",
                      title="Mietvertrag Hörle").build([*parts, Spacer(1, 12), table])  # fmt: skip


def typesetter() -> None:
    body = "\n\n".join(line.replace("@", "\\@") for line in LINES)
    source = OUT / "letter.typ"
    source.write_text(
        '#set document(title: "Mietvertrag Hörle", author: "Mercedes Hörle")\n'
        f'#set text(lang: "de")\n#set par(justify: true)\n= Vertrag Hörle\n{body}\n',
        "utf-8",
    )
    typst.compile(str(source), output=str(OUT / "typst.pdf"))


def browser() -> None:
    rows = "".join(f"<p>{line}</p>" for line in LINES)
    page = (
        '<html lang="de"><title>Mietvertrag Hörle</title><style>body{font:14px Georgia;width:380px;'
        "text-align:justify;hyphens:auto}b{letter-spacing:2px}</style><h1>Vertrag Hörle</h1>"
        f'{rows}<p><b>Mercedes Hörle</b><br><img alt="Unterschrift Mercedes Hörle" width=80 height=20 '
        'src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E"></p>'
    )
    (OUT / "letter.html").write_text(page, "utf-8")
    subprocess.run(["node", str(Path(__file__).with_name("print.mjs")), str(OUT)], check=True)


for make in (fpdf, reportlab, typesetter, browser):
    make()
(OUT / "secrets.json").write_text(json.dumps(SECRETS), "utf-8")
