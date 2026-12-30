# Results

- **Miss:** share of personal letters and digits that stay readable. Lower is better, and this matters most.
- **Over:** share of harmless letters and digits hidden by mistake.

Company names count neither way.

## Finding personal data

| | German letters miss / over | English letters miss / over | News miss / over |
|---|---|---|---|
| Best free model on news (nym, 139 MB) | 3.7 % / 0.9 % | 3.2 % / 0.5 % | 5.1 % / 1.0 % |
| Our model alone (22 MB) | 0.5 % / 0.7 % | 0.4 % / 0.8 % | 4.5 % / 0.4 % |
| **Blackout (model, rules, whole words)** | **0.4 % / 1.2 %** | **0.2 % / 0.9 %** | **4.3 % / 0.4 %** |

Both models were run with the same careful setting and the search for repeated names.

**Test data:** 96 German and 32 English made-up letters (`lab/testset/`), and 1,000 real German sentences from GermEval 2014, where only names of people count.

**How far to trust this:**
- The training letters have other kinds, names, streets and writers than the test letters. The instructions used to generate both were similar, though, which helps our model.
- The model was trained on 24,000 other sentences of the same news collection. That helps it too.
- It was never measured on real private letters.

**Still missed:** surnames that are ordinary words ("Eigenwillig", "Schüler"), addresses such as "Straße des 17. Juni 29/2", rare names that appear once.

Repeat it (the first command downloads about 500 MB):

```bash
bash lab/fetch.sh
(cd lab && uv run python -m lab.evaluate app && uv run python -m lab.export_reference)
(cd frontend && node scripts/compare.ts news)
```

## Published specimen letters

43 example letters published by companies and authorities, with real layouts. 28 of them were compared with an answer key.

- First run: 5.5 % of the characters in realistic personal values were missed, mostly customer numbers.
- After fixes based on these same letters: 1.5 %. This second number is too good, because the letters were used to find the mistakes.

The letters belong to their publishers. They and the answer key are not part of this repository.

## Scanned pages

The German letters as slightly turned, grey pictures with noise: 0.3 % miss, 1.0 % over. The settings were adjusted on these same pages, so this is probably too good. Real scans and photos were not measured.

## Signatures

`lab/pdf_proof/signatures.py` makes letters with made-up signatures: scribbles and handwriting fonts, drawn in the PDF, pasted as a picture or scanned. A quarter of the letters is not signed.

| 90 signatures on 120 pages | Complete | Partly | Missed | Something else taken for a signature |
|---|---|---|---|---|
| First set, used for building | 87 | 1 | 2 | 0 pages |
| **Second set, not looked at before measuring** | **87** | **1** | **2** | **0 pages** |

In the 43 published letters there were two wrong hits, both on one scanned bill: a badge with a number and a coloured line of print. Only places below a closing line or around a signature label are searched, so a signature anywhere else is missed. Real signatures and photos of paper were hardly measured.

```bash
(cd lab && uv run python pdf_proof/signatures.py ../.tmp/signatures 5000)
(cd frontend && node scripts/signatures.ts .tmp/signatures)
```

## Deleting

The cleaned files are searched with pypdf, pdfminer and through all objects in the PDF. In the test files, made with several PDF programs, none of the deleted values was found.

## Speed

Headless Chromium on a laptop:
- Two-page sample letter: findings after about 3 s from opening the page, on one core
- 50 dense pages: about 60 s

It uses up to four processor cores, and one in Safari.
