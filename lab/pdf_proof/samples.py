"""Makes the sample letters of the website. All people are made up. Usage: python pdf_proof/samples.py"""

from pathlib import Path

import typst

OUT = Path(__file__).parents[2] / "frontend/public/samples"
OUT.mkdir(parents=True, exist_ok=True)
SIGNATURE = """#box(width: 5.2cm, height: 1.5cm, {
  let ink = 1.3pt + rgb("#1c3fae")
  let c(..p) = place(top + left, curve(stroke: ink, ..p))
  c(curve.move((0.3cm, 0.2cm)), curve.cubic((0.2cm, 0.9cm), (0.3cm, 1.3cm), (0.25cm, 1.35cm)),
    curve.move((1cm, 0.15cm)), curve.cubic((0.5cm, 0.7cm), (0.2cm, 0.8cm), (0.35cm, 0.8cm)),
    curve.cubic((0.6cm, 0.8cm), (0.8cm, 1.3cm), (1.1cm, 1.25cm)), curve.cubic((1.4cm, 1.1cm), (1.3cm, 0.8cm), (1.5cm, 0.8cm)),
    curve.cubic((1.5cm, 1.1cm), (1.6cm, 1.3cm), (1.8cm, 1.1cm)), curve.cubic((1.9cm, 0.9cm), (1.9cm, 0.8cm), (2cm, 0.85cm)),
    curve.cubic((1.9cm, 1.2cm), (2.1cm, 1.3cm), (2.3cm, 1.1cm)), curve.cubic((2.6cm, 0.7cm), (2.7cm, 0.9cm), (2.5cm, 1cm)),
    curve.cubic((2.4cm, 1.3cm), (3.2cm, 1.2cm), (3.4cm, 0.9cm)), curve.cubic((3.7cm, 0.7cm), (4.2cm, 1cm), (5cm, 0.7cm)))
})"""

HEAD = """#set document(title: "{title}", author: "{name}")
#set page(paper: "a4", margin: (left: 2.5cm, right: 2.2cm, top: 2.2cm, bottom: 2cm))
#set text(lang: "{lang}", size: 11pt, font: "Libertinus Serif")
#set par(leading: 0.72em, spacing: 1.25em)
#show table: set text(size: 10.5pt)
"""

GERMAN = (
    HEAD.format(title="Kündigung Mietvertrag Kruse", name="Sabine Kruse", lang="de")
    + """
Sabine Kruse \\ Lindenstraße 48 \\ 04277 Leipzig \\ Telefon 0341 5550182 \\ sabine.kruse\\@example.org

#v(0.7cm)
Hausverwaltung Ostermann GmbH \\ Herrn Dieter Ostermann \\ Marktplatz 7 \\ 04109 Leipzig
#v(0.5cm)
#align(right)[Leipzig, 3. November 2026]

*Kündigung meines Mietvertrags Nr. 2019-3381*

Sehr geehrter Herr Ostermann,

hiermit kündige ich den Mietvertrag für die Wohnung in der Lindenstraße 48, 04277 Leipzig, dritter Stock links, fristgerecht zum 28. Februar 2027. Der Vertrag läuft auf mich, Sabine Kruse, geboren am 14.08.1987, und auf meinen Mann Jonas Kruse.

Bitte überweisen Sie die Kaution von 1.860,00 Euro nach der Übergabe auf dieses Konto:

IBAN DE89 3704 0044 0532 0130 00 \\ Kontoinhaber: Jonas Kruse

Die Schlüssel übergibt meine Schwester Marlene Vogt. Sie ist unter 0176 5550147 zu erreichen. Der Keller ist bereits leer. Die Wände werden vor der Übergabe weiß gestrichen.

Bitte bestätigen Sie mir den Eingang dieser Kündigung schriftlich.

Mit freundlichen Grüßen

"""
    + SIGNATURE
    + """

Sabine Kruse

#pagebreak()
*Anlage: Übergabe der Wohnung*

#v(0.3cm)
#table(columns: (4.6cm, 1fr), stroke: 0.5pt + rgb("#888"), inset: 8pt,
  [Mieterin], [Sabine Kruse],
  [Neue Anschrift], [Am Mühlgraben 12 b, 06108 Halle (Saale)],
  [Termin], [27. Februar 2027, 10 Uhr],
  [Übergabe durch], [Marlene Vogt],
  [Zählerstand Strom], [48.213 kWh],
  [Kennzeichen am Stellplatz], [L-SK 487],
  [Steuer-ID], [86 095 742 719],
)

#v(0.3cm)
Der Stellplatz im Hof wird mit der Wohnung zurückgegeben. Frau Kruse behält einen Schlüssel für den Briefkasten bis zum 31. März 2027. Danach geht Post an die neue Anschrift.
"""
)

ENGLISH = (
    HEAD.format(title="Notice to end tenancy Whitmore", name="Helen Whitmore", lang="en")
    + """
Helen Whitmore \\ 27 Orchard Lane \\ Bristol BS6 5QA \\ Phone 0117 496 0182 \\ helen.whitmore\\@example.org

#v(0.7cm)
Castleford Lettings Ltd \\ Mr Daniel Castleford \\ 7 Market Square \\ Bristol BS1 4DJ
#v(0.5cm)
#align(right)[Bristol, 3 November 2026]

*Notice to end my tenancy, agreement no. 2019-3381*

Dear Mr Castleford,

I am giving notice to end the tenancy of the flat at 27 Orchard Lane, Bristol BS6 5QA, third floor, on 28 February 2027. The agreement is in my name, Helen Whitmore, born on 14 August 1987, and in the name of my husband, Thomas Whitmore.

Please return the deposit of £1,860.00 to this account after the handover:

IBAN GB29 NWBK 6016 1331 9268 19 \\ Account holder: Thomas Whitmore

My sister, Margaret Ellis, will hand over the keys. You can reach her on 07700 900147. The cellar is already empty. The walls will be painted white before the handover.

Please confirm in writing that you have received this notice.

Yours sincerely,

"""
    + SIGNATURE
    + """

Helen Whitmore

#pagebreak()
*Attachment: handover of the flat*

#v(0.3cm)
#table(columns: (4.6cm, 1fr), stroke: 0.5pt + rgb("#888"), inset: 8pt,
  [Tenant], [Helen Whitmore],
  [New address], [12 Mill Road, Bath BA2 3NH],
  [Date], [27 February 2027, 10 am],
  [Keys handed over by], [Margaret Ellis],
  [Electricity meter], [48,213 kWh],
)

#v(0.3cm)
The parking space in the yard is returned together with the flat. Ms Whitmore keeps one key for the letter box until 31 March 2027. After that, post goes to the new address.
"""
)

for lang, source in (("de", GERMAN), ("en", ENGLISH)):
    file = OUT / f"{lang}.typ"
    file.write_text(source, "utf-8")
    try:
        typst.compile(str(file), output=str(OUT / f"{lang}.pdf"), ignore_system_fonts=True)
    finally:
        file.unlink()
