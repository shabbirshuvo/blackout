# Blackout

**Blacks out personal data in PDFs, entirely in your browser. The file is never sent anywhere.**

Many tools only paint a black bar over the text, which can still be copied from underneath. Blackout finds names, addresses, account numbers and more, lets you check them, deletes the letters from the file and then searches the new file once more.

![Checking the findings in a made-up letter](docs/images/review.png)

## Features

- **Private:** documents are opened, searched and cleaned in the browser. Strict browser rules forbid contact with other servers, a counter shows every request made while a document is open, and it works offline.
- **Real deletion:** text is removed from the PDF, along with previews, notes, metadata and invisible text.
- **Its own language model:** 22 MB, for German and English. It runs on the normal processor; no graphics card is needed.
- **You decide:** review every finding, add your own boxes, search, undo.
- **Scanned pages** are read with Tesseract.
- **Optional accounts** keep lists of words to always or never hide. The lists are encrypted in the browser, and the server cannot read them.

## Accuracy

Share of personal letters and digits that stay readable. Lower is better.

| Tested with | Stays readable |
|---|---|
| 1,000 real German news sentences (names of people) | 4.3 % |
| 96 made-up German letters | 0.4 % |
| 32 made-up English letters | 0.2 % |

It has not been measured on real private letters, which can be harder. No tool finds everything, so always check the result before you share it. Methods and all numbers: [docs/RESULTS.md](docs/RESULTS.md).

## Quick start

You need Docker, [Node.js](https://nodejs.org) 24, [uv](https://docs.astral.sh/uv/) and [Terraform](https://www.terraform.io). On Windows, run the commands in Git Bash.

```bash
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
| `frontend/` | The website and the PDF engine (React, TypeScript, Vite) |
| `backend/` | Accounts and admin area (Python, FastAPI, SQLite) |
| `lab/` | The model, its training code, test documents and scoring (Python) |
| `infra/` | Container setup (Terraform) |
| `shared/` | Files used by both website and server |

How the parts work together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Tests and contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

## Limits

- Handwriting is not recognised, and scans cause reading mistakes. You can draw boxes yourself.
- A bar still shows roughly how long the text was.
- Bookmarks, links and screen reader tags are lost in the cleaned file.
- People may still be recognised from the context. The result is not automatically anonymous in the legal sense.

## Licence

[MIT](LICENSE). Work of others that Blackout builds on is listed in [NOTICE](NOTICE).
