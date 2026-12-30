# Blackout

**Blacks out personal data in PDFs, entirely in your browser. The file never leaves your device.**

[![Licence: MIT](https://img.shields.io/badge/licence-MIT-black)](LICENSE) ![TypeScript](https://img.shields.io/badge/TypeScript-React-3178c6) ![Python](https://img.shields.io/badge/Python-FastAPI-3776ab) ![Model](https://img.shields.io/badge/own_model-22_MB-d6336c)

[▶ Try it live](https://blackout.shabbir.pro/?lang=en) (no account needed) · [Results](docs/RESULTS.md) · [Architecture](docs/ARCHITECTURE.md) · [Deutsche Fassung](README.de.md)

[![Checking the findings in a made-up letter](docs/images/review-en.png)](https://blackout.shabbir.pro/?lang=en)

## The problem

Before a letter goes to a chatbot, a forum or an authority, names and account numbers should be gone. But many tools want you to upload the document first, and many only paint a black bar over text that can still be copied from underneath.

Blackout finds the personal data on your own device, lets you check it, deletes the letters from the file and then searches the new file once more.

## Features

- **Private by design.** Documents are read, searched and cleaned in the browser. A strict content security policy forbids contact with other servers, a counter shows every request made while a document is open, and the app works offline.
- **Real deletion.** Text is removed from the PDF, along with previews, notes, metadata and invisible text.
- **Its own compact language model.** 22 MB, for German and English, on the normal processor.
- **Signatures too.** It looks for ink below closing lines such as “Yours sincerely” and next to signature labels, whether it is drawn, pasted or scanned.
- **You decide.** Review every finding, draw your own boxes, search, undo.
- **Scanned pages** are read with text recognition.
- **Optional accounts** store word lists that are encrypted in the browser. The server cannot read them.
- **German and English**, keyboard operation, tested for accessibility.

## Results

Share of personal letters and digits that stay readable. Lower is better.

| Tested with | Stays readable |
|---|---|
| 1,000 real German news sentences (names of people) | 4.3 % |
| 96 made-up German letters | 0.4 % |
| 32 made-up English letters | 0.2 % |

Of 90 made-up signatures, 87 were covered completely, one partly and two were missed.

In the made-up German letters, the model alone leaves 0.5 % readable. The best free models tested leave 3.5 % and 3.7 %, and are at least six times as large. How this was measured, and what speaks for our model in this comparison: [docs/RESULTS.md](docs/RESULTS.md).

It has not been measured on real private letters, which can be harder. **No tool finds everything, so always check the result before you share it.**

## How it works

```mermaid
flowchart LR
  A[PDF] --> B[Read text<br/>PDFium, Tesseract]
  B --> C[Find<br/>rules, own model, signatures]
  C --> D[Review<br/>by a person]
  D --> E[Delete<br/>from the file]
  E --> F[Search the<br/>new file again]
  F --> G[Clean PDF]
```

All of this runs in a web worker in the browser. The server only delivers the website and stores optional accounts.

| Part | Built with |
|---|---|
| Website and PDF engine | TypeScript, React, Vite, PDFium and ONNX Runtime (WebAssembly) |
| Model | PyTorch, fine-tuned from `multilingual-e5-small`, vocabulary cut and reduced to 4 bits |
| Server | Python, FastAPI, SQLite |
| Operation | Docker, Terraform, 128 MB of memory |
| Tests | Vitest, Playwright (Chromium, Firefox, WebKit), pytest |

## Quick start

You need Docker, [Node.js](https://nodejs.org) 24, [uv](https://docs.astral.sh/uv/) and [Terraform](https://www.terraform.io). On Windows, use Git Bash.

```bash
git clone https://github.com/shabbirshuvo/blackout.git && cd blackout
cp .env.example .env          # set ADMIN_USERNAME and ADMIN_PASSWORD
source scripts/env.sh         # keeps caches and tools inside this folder
terraform -chdir=infra init
terraform -chdir=infra apply  # on Linux and macOS add: -var docker_host=unix:///var/run/docker.sock
```

Then open <http://127.0.0.1:8205>. To run it on a server, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Development

```bash
source scripts/env.sh
(cd frontend && npm ci)
bash scripts/dev.sh           # website on port 5200, API on port 8200
```

| Folder | Content |
|---|---|
| `frontend/` | Website and PDF engine |
| `backend/` | Accounts and admin area |
| `lab/` | Model, training code, test documents, scoring |
| `infra/` | Container setup |
| `shared/` | Files used by website and server |

Tests and contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Handwriting is not read. Signatures are only looked for below closing lines and next to signature labels.
- Scans cause reading mistakes. You can draw boxes yourself.
- A bar still shows roughly how long the text was.
- Bookmarks, links and screen reader tags are lost in the cleaned file.
- People may still be recognised from the context. The result is not automatically anonymous in the legal sense.

## Licence

[MIT](LICENSE). Work of others that Blackout builds on is listed in [NOTICE](NOTICE).
