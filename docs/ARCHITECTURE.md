# Architecture

## From PDF to cleaned PDF

Everything runs in a web worker in the browser (`frontend/src/engine/`).

1. **Read** (`pdf.ts`): PDFium reads the text and its positions. Form fields and notes become part of the page.
2. **Scans** (`scan.ts`, `ocr.ts`): text in pictures is read with Tesseract, turned pages included.
3. **Find**: four methods together.
   - `rules.ts`: things with a fixed form, such as IBANs, tax numbers, emails and phone numbers
   - `model.ts`: names, addresses and companies, with our own model in ONNX Runtime
   - `repeat.ts`: a full name found once is hidden everywhere in the document
   - `ink.ts`, `signatures.ts`: signatures. On the drawn page, printed letters and straight lines are removed. What is left near a closing line or a signature label counts if it is thin, mostly empty and drawn in long strokes
4. **Review**: a person checks the findings on the page (`frontend/src/app/Review.tsx`).
5. **Delete** (`pdf.ts`): the letters are removed and the pages are copied into a new file without metadata, previews, comments and links. A drawing or picture that lies completely under a box, such as a signature, is taken out of the file. If a bar covers only part of one, the whole page becomes a picture.
6. **Verify** (`verify.ts`): the finished file is searched again before the download.

Errors from the worker are only codes, because a message could contain parts of the document.

## Design decisions

| Decision | Reason |
|---|---|
| No upload and no outside services | The document must not leave the device |
| PDFium for reading and deleting | It can really remove text, and its licence is permissive |
| Signatures are found with rules, not with a second model | Ready-made detectors we found are based on YOLOv8 (AGPL licence) and would add another download |
| Every word the model touches is hidden completely | Misses less, and no half words stay |
| An IBAN is hidden even if its check digits are wrong | A typing mistake is still somebody's account |
| Everything is loaded before a document is opened | The request counter must stay at 0, and the connection can be off |
| Closing a document ends the worker | The surest way to remove it from memory |

## The model

The base is `multilingual-e5-small`. Its vocabulary was cut from 250,000 to 29,790 pieces for German and English, it was trained further on made-up letters and news sentences, and it was reduced to 4 bits. The result is `lab/model/`.

The training code is in `lab/src/lab/`. The training letters are not included; `lab.write_templates` generates new ones, so a new training run gives a similar but not identical model.

## Server

The server (`backend/`) is optional for users. It stores accounts, encrypted settings and daily usage counts.

- The browser makes two keys from the password: one for the login, one for the settings. The server never sees the password and cannot open the settings.
- If an admin sets a new password, the saved lists are deleted, because only the old password opens them.
- The server accepts only small numbers, fixed words and encrypted blocks of a fixed size.
- There is no access log, and errors never repeat what was sent.
