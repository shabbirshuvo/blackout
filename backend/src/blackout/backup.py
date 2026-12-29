"""Copies of the database, one per day.

Usage: python -m blackout.backup            writes today's copy now
       python -m blackout.backup check FILE says whether a copy is complete
"""

import asyncio
import contextlib
import logging
import sqlite3
import sys
from contextlib import closing
from datetime import timedelta
from pathlib import Path

from .config import Settings
from .models import now

log = logging.getLogger(__name__)
NEEDED = {"users", "sessions", "usage", "switches", "admin_actions", "alembic_version"}


def write_copy(settings: Settings, again: bool = False) -> Path | None:
    """Safe while the server is running. Old copies are deleted."""
    if not settings.backup_dir:
        return None
    folder, today = settings.backup_dir, now().date()
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"blackout-{today.isoformat()}.db"
    if again or not file.exists():
        part = file.with_suffix(".part")
        part.unlink(missing_ok=True)
        source = settings.database_url.removeprefix("sqlite:///")
        with closing(sqlite3.connect(source)) as old, closing(sqlite3.connect(part)) as new:
            old.backup(new)
            # One single file, without the extra files that SQLite keeps next to a database.
            new.execute("PRAGMA journal_mode=DELETE")
        part.replace(file)
    oldest = f"blackout-{(today - timedelta(days=settings.backup_days - 1)).isoformat()}.db"
    for old_file in folder.glob("blackout-*.db"):
        if old_file.name < oldest:
            old_file.unlink()
    return file


def is_complete(file: Path) -> bool:
    if not file.is_file():
        return False
    try:
        with closing(sqlite3.connect(f"{file.resolve().as_uri()}?mode=ro", uri=True)) as db:
            fine = db.execute("PRAGMA integrity_check").fetchone() == ("ok",)
            tables = {name for (name,) in db.execute("SELECT name FROM sqlite_master")}
            return fine and tables >= NEEDED
    except sqlite3.DatabaseError:
        return False


async def every_day(settings: Settings) -> None:
    while True:
        try:
            await asyncio.to_thread(write_copy, settings)
        except (OSError, sqlite3.Error):
            log.exception("The daily copy of the database failed")
        await asyncio.sleep(3600)


@contextlib.asynccontextmanager
async def running(settings: Settings):
    task = asyncio.create_task(every_day(settings)) if settings.backup_dir else None
    yield
    if task:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


if __name__ == "__main__":
    if sys.argv[1:2] == ["check"]:
        sys.exit(0 if is_complete(Path(sys.argv[2])) else "This is not a complete copy.")
    print(write_copy(Settings(), again=True) or "BACKUP_DIR is not set")
