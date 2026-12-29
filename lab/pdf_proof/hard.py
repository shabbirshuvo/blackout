"""Makes a PDF that hides the secrets in unusual places. Usage: python hard.py <folder>"""

import sys
from pathlib import Path

from pypdf import PdfWriter
from pypdf.generic import (
    ArrayObject,
    DecodedStreamObject,
    DictionaryObject,
    FloatObject,
    NameObject,
    TextStringObject,
)

N, T = NameObject, TextStringObject
SECRET = "Mercedes Hörle"
WIDE = ("\ufeff" + SECRET).encode("utf-16-be").hex()

writer = PdfWriter()


def stream(data: str, **keys):
    s = DecodedStreamObject()
    s.set_data(data.encode("cp1252"))
    s.update({N("/" + k): v for k, v in keys.items()})
    return writer._add_object(s)


font = writer._add_object(DictionaryObject({
    N("/Type"): N("/Font"), N("/Subtype"): N("/Type1"), N("/BaseFont"): N("/Helvetica"),
    N("/Encoding"): N("/WinAnsiEncoding"),
}))  # fmt: skip
fonts = DictionaryObject({N("/Font"): DictionaryObject({N("/F1"): font})})
box = ArrayObject([FloatObject(v) for v in (0, 0, 595, 842)])
form = stream("BT /F1 12 Tf 60 500 Td (Im Baustein: Mercedes H\xf6rle, Kunde) Tj ET",
              Type=N("/XObject"), Subtype=N("/Form"), BBox=box, Resources=fonts)  # fmt: skip
layer = writer._add_object(DictionaryObject({N("/Type"): N("/OCG"), N("/Name"): T("Notiz")}))

page = writer.add_blank_page(595, 842)
page[N("/Resources")] = DictionaryObject({
    **fonts,
    N("/XObject"): DictionaryObject({N("/X1"): form}),
    N("/Properties"): DictionaryObject({N("/L1"): layer}),
})  # fmt: skip
page[N("/Contents")] = stream(
    "BT /F1 12 Tf 60 780 Td (Die Miete betr\xe4gt 850,00 Euro. Die Kaution kommt sp\xe4ter.) Tj ET\n"
    f"/Span <</ActualText <{WIDE}>>> BDC BT /F1 12 Tf 60 750 Td (Mercedes H\xf6rle) Tj ET EMC\n"
    f"/Span <</ActualText <{WIDE}>>> BDC BT /F1 12 Tf 60 720 Td (M. H.) Tj ET EMC\n"
    "BT 3 Tr /F1 12 Tf 60 690 Td (Unsichtbar: Mercedes H\xf6rle) Tj ET\n"
    "/OC /L1 BDC BT 0 Tr /F1 12 Tf 60 660 Td (Ebene: Mercedes H\xf6rle) Tj ET EMC\n"
    "BT 0 Tr /F1 12 Tf 60 1200 Td (Neben der Seite: Mercedes H\xf6rle) Tj ET\n"
    "BT 0 1 -1 0 400 300 Tm (Hochkant: Mercedes H\xf6rle, Mieter) Tj ET\n"
    "/X1 Do\n"
)
page[N("/Metadata")] = stream(f"<x>{SECRET}</x>", Type=N("/Metadata"), Subtype=N("/XML"))
page[N("/PieceInfo")] = DictionaryObject(
    {N("/App"): DictionaryObject({N("/Private"): DictionaryObject({N("/Who"): T(SECRET)})})}
)
page[N("/Thumb")] = stream(SECRET, Subtype=N("/Image"))
writer.add_metadata({"/Author": SECRET})
writer.add_outline_item(SECRET, page_number=0)
writer.add_attachment("notiz.txt", SECRET.encode("cp1252"))
off = ArrayObject([layer])
writer._root_object[N("/OCProperties")] = DictionaryObject({
    N("/OCGs"): ArrayObject([layer]), N("/D"): DictionaryObject({N("/OFF"): off}),
})  # fmt: skip
writer.write(Path(sys.argv[1]) / "hard.pdf")

locked = PdfWriter()
locked.add_blank_page(200, 200)
locked.encrypt("geheim", algorithm="RC4-128")
(Path(sys.argv[1]) / "locked").mkdir(exist_ok=True)
locked.write(Path(sys.argv[1]) / "locked" / "password.pdf")
