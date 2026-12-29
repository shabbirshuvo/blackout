import os
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# In the container, the code is installed elsewhere, so APP_ROOT names the project folder.
ROOT = Path(os.environ.get("APP_ROOT") or Path(__file__).resolve().parents[3])


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.environ.get("ENV_FILE") or ROOT / ".env", extra="ignore"
    )

    database_url: str = f"sqlite:///{(ROOT / 'data' / 'blackout.db').as_posix()}"
    migrations_dir: Path = ROOT / "backend" / "migrations"
    headers_file: Path = ROOT / "shared" / "headers.json"
    static_dir: Path | None = ROOT / "frontend" / "dist"
    # A copy of the database is written here every day. Empty: no copies.
    backup_dir: Path | None = None
    backup_days: int = 14

    admin_username: str = "admin"
    admin_password: str = ""

    # Who runs the website, for the legal pages. Lines of the address are separated by "|".
    site_imprint_name: str = ""
    site_imprint_address: str = ""
    site_imprint_email: str = ""
    site_hosting: str = ""

    session_days: int = 30
    secure_cookies: bool = False
    rate_limits: bool = True
