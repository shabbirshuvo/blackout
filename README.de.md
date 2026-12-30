# Blackout

**Schwärzt persönliche Daten in PDFs, vollständig in Ihrem Browser. Die Datei verlässt Ihr Gerät nie.**

[![Lizenz: MIT](https://img.shields.io/badge/Lizenz-MIT-black)](LICENSE) ![TypeScript](https://img.shields.io/badge/TypeScript-React-3178c6) ![Python](https://img.shields.io/badge/Python-FastAPI-3776ab) ![Modell](https://img.shields.io/badge/eigenes_Modell-22_MB-d6336c)

[▶ Live ausprobieren](https://blackout.shabbir.pro/?lang=de) (ohne Konto) · [Ergebnisse (Englisch)](docs/RESULTS.md) · [Aufbau (Englisch)](docs/ARCHITECTURE.md) · [English version](README.md)

[![Prüfen der Funde in einem erfundenen Brief](docs/images/review-de.png)](https://blackout.shabbir.pro/?lang=de)

## Das Problem

Bevor ein Brief an einen Chatbot, ein Forum oder eine Behörde geht, sollten Namen und Kontonummern verschwunden sein. Viele Werkzeuge wollen das Dokument aber zuerst hochgeladen haben, und viele malen nur einen schwarzen Balken über Text, den man darunter weiterhin kopieren kann.

Blackout findet die persönlichen Daten auf Ihrem eigenen Gerät, lässt Sie alles prüfen, löscht die Buchstaben aus der Datei und durchsucht die neue Datei danach noch einmal.

## Funktionen

- **Privat von Grund auf.** Dokumente werden im Browser gelesen, durchsucht und bereinigt. Strenge Browser-Regeln verbieten den Kontakt zu anderen Servern, ein Zähler zeigt jede Anfrage bei offenem Dokument, und die App funktioniert ohne Verbindung.
- **Echtes Löschen.** Der Text wird aus dem PDF entfernt, ebenso Vorschaubilder, Notizen, Metadaten und unsichtbarer Text.
- **Ein eigenes, kleines Sprachmodell.** 22 MB, für Deutsch und Englisch, auf dem normalen Prozessor.
- **Auch Unterschriften.** Gesucht wird Tinte unter Grußformeln wie „Mit freundlichen Grüßen“ und neben dem Wort „Unterschrift“, ob gezeichnet, eingefügt oder gescannt.
- **Sie entscheiden.** Jeden Fund prüfen, eigene Kästen zeichnen, suchen, rückgängig machen.
- **Gescannte Seiten** werden mit Texterkennung gelesen.
- **Freiwillige Konten** speichern Wortlisten, die im Browser verschlüsselt werden. Der Server kann sie nicht lesen.
- **Deutsch und Englisch**, mit der Tastatur bedienbar, auf Barrierefreiheit getestet.

## Ergebnisse

Anteil der persönlichen Buchstaben und Ziffern, die lesbar bleiben. Weniger ist besser.

| Getestet mit | Bleibt lesbar |
|---|---|
| 1.000 echte deutsche Zeitungssätze (Namen von Personen) | 4,3 % |
| 96 erfundene deutsche Briefe | 0,4 % |
| 32 erfundene englische Briefe | 0,2 % |

Von 90 erfundenen Unterschriften wurden 87 vollständig verdeckt, eine zum Teil und zwei übersehen.

In den erfundenen deutschen Briefen lässt das Modell allein 0,5 % lesbar. Die besten getesteten freien Modelle lassen 3,5 % und 3,7 % lesbar und sind mindestens sechsmal so groß. Wie gemessen wurde und was unserem Modell bei diesem Vergleich hilft: [docs/RESULTS.md](docs/RESULTS.md).

An echten privaten Briefen wurde nicht gemessen; sie können schwieriger sein. **Kein Werkzeug findet alles. Prüfen Sie das Ergebnis immer, bevor Sie es weitergeben.**

## So funktioniert es

```mermaid
flowchart LR
  A[PDF] --> B[Text lesen<br/>PDFium, Tesseract]
  B --> C[Finden<br/>Regeln, eigenes Modell, Unterschriften]
  C --> D[Prüfen<br/>durch einen Menschen]
  D --> E[Löschen<br/>aus der Datei]
  E --> F[Neue Datei<br/>noch einmal durchsuchen]
  F --> G[Bereinigtes PDF]
```

All das läuft in einem Web Worker im Browser. Der Server liefert nur die Website aus und speichert freiwillige Konten.

| Teil | Gebaut mit |
|---|---|
| Website und PDF-Verarbeitung | TypeScript, React, Vite, PDFium und ONNX Runtime (WebAssembly) |
| Modell | PyTorch, weitertrainiert aus `multilingual-e5-small`, Wortschatz gekürzt und auf 4 Bit verkleinert |
| Server | Python, FastAPI, SQLite |
| Betrieb | Docker, Terraform, 128 MB Arbeitsspeicher |
| Tests | Vitest, Playwright (Chromium, Firefox, WebKit), pytest |

## Installation

Die Befehle stehen in der [englischen Fassung](README.md#quick-start), Hinweise für einen eigenen Server in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Grenzen

- Handschrift wird nicht gelesen. Unterschriften werden nur unter Grußformeln und neben dem Wort „Unterschrift“ gesucht.
- Bei Scans gibt es Lesefehler. Sie können selbst Kästen zeichnen.
- Ein Balken zeigt weiterhin ungefähr, wie lang der Text war.
- Lesezeichen, Links und Angaben für Vorleseprogramme gehen in der bereinigten Datei verloren.
- Personen können trotzdem aus dem Zusammenhang erkennbar sein. Das Ergebnis ist nicht automatisch anonym im Sinne des Gesetzes.

## Lizenz

[MIT](LICENSE). Verwendete Arbeiten anderer stehen in [NOTICE](NOTICE).
