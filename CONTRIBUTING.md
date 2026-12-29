# Contributing

Bug reports and pull requests are welcome.

**Never attach a document with real personal data**, not to an issue and not to a test. Please rebuild the problem with made-up data.

## Tests

| What | Command |
|---|---|
| Website, unit tests | `bash scripts/test-pdfs.sh` once, then `cd frontend && npm test` |
| Website, types | `cd frontend && npm run typecheck` |
| Server | `cd backend && uv run pytest` |
| Model and scoring | `cd lab && uv run pytest` |
| Everything, including real browsers | `bash scripts/check.sh` |

Run `source scripts/env.sh` first in every shell, and once at the start:

```bash
(cd frontend && npm ci && npx playwright install chromium firefox webkit)
```

The test PDFs use fonts from `C:/Windows/Fonts`, so the website tests currently need Windows with Git Bash. The app itself does not.

## Rules

- A change in behaviour comes with a test.
- The documents in `lab/testset/` are frozen. They are never used for training and never changed to improve a result.
- The server must never receive a document, a finding or a file name.
- After a change to `backend/src/blackout/models.py`, add a migration with Alembic.
- After a change to the search in `lab/`, run `cd lab && uv run python -m lab.export_reference`, then `cd frontend && node scripts/compare.ts`. It checks that the website and the Python version agree.
