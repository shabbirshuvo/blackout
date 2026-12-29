"""Starts the app for browser tests: empty temporary database and a fixed test admin.

Usage: uv run --project backend python scripts/serve_test.py <port> <folder of the finished website>
"""

import sys
import tempfile
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend" / "src"))

from blackout.app import create_app
from blackout.config import Settings

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    settings = Settings(
        _env_file=None,
        database_url=f"sqlite:///{Path(folder, 'test.db').as_posix()}",
        static_dir=Path(sys.argv[2]).resolve(),
        admin_username="testadmin",
        admin_password="only-for-tests-123",
        rate_limits=False,
        site_imprint_name="Erika Muster",
        site_imprint_address="Musterweg 1|12345 Musterstadt",
        site_imprint_email="post@example.org",
        site_hosting="Muster-Hosting GmbH",
    )
    uvicorn.run(create_app(settings), port=int(sys.argv[1]), log_level="warning")
