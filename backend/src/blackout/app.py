import json
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import sessionmaker

from . import accounts, admin, backup, usage
from .config import Settings
from .keys import login_key
from .models import User
from .website import Website

log = logging.getLogger(__name__)
MAX_BODY = 48_000


def make_engine(url: str):
    if url.startswith("sqlite:///"):
        Path(url.removeprefix("sqlite:///")).parent.mkdir(parents=True, exist_ok=True)
    # Values never appear in error messages.
    engine = create_engine(url, hide_parameters=True)

    @event.listens_for(engine, "connect")
    def prepare(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA busy_timeout=5000")
        # Deleted accounts are overwritten, not only marked as free space.
        connection.execute("PRAGMA secure_delete=ON")

    return engine


def upgrade_database(settings: Settings) -> None:
    config = Config(attributes={"url": settings.database_url})
    config.set_main_option("script_location", str(settings.migrations_dir).replace("%", "%%"))
    command.upgrade(config, "head")


def ensure_admin(db_factory, settings: Settings) -> None:
    if not settings.admin_password:
        log.warning("No ADMIN_PASSWORD set, so no admin account was created")
        return
    name = settings.admin_username
    with db_factory() as db:
        if db.scalar(select(User).where(User.username_key == name.lower())):
            return
        key_hash = accounts.make_hash(login_key(name, settings.admin_password))
        db.add(User(username=name, username_key=name.lower(), role="admin", key_hash=key_hash))
        db.commit()


def refuse(request: Request) -> tuple[int, str] | None:
    """Only small JSON messages of our own page get in. Files are stopped before they are read."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return None
    # Other websites can't add this header, so they can't act in a user's name.
    if request.headers.get("x-requested-with") != "blackout":
        return 403, "missing_header"
    if "transfer-encoding" in request.headers:
        return 411, "size_missing"
    size = request.headers.get("content-length", "0")
    if not size.isdecimal() or int(size) > MAX_BODY:
        return 413, "too_large"
    kind = request.headers.get("content-type", "").split(";")[0].strip()
    if int(size) and kind != "application/json":
        return 415, "only_json"
    return None


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    engine = make_engine(settings.database_url)
    headers = json.loads(settings.headers_file.read_text("utf8"))
    if settings.secure_cookies:
        headers["Strict-Transport-Security"] = "max-age=31536000"

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        upgrade_database(settings)
        ensure_admin(app.state.db, settings)
        async with backup.running(settings):
            yield
        engine.dispose()

    app = FastAPI(
        title="Blackout", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
    )
    app.state.settings = settings
    app.state.db = sessionmaker(engine, expire_on_commit=False)
    app.state.hits, app.state.cleaned = {}, 0.0

    @app.middleware("http")
    async def protect(request: Request, call_next):
        problem = refuse(request)
        if problem:
            response = JSONResponse({"detail": problem[1]}, problem[0])
        else:
            response = await call_next(request)
        for name, value in headers.items():
            response.headers.setdefault(name, value)
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(_request, _error):
        # The usual answer repeats what was sent. Nothing that was sent may come back or be logged.
        return JSONResponse({"detail": "invalid"}, 422)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    for module in (accounts, usage, admin):
        app.include_router(module.router)

    @app.api_route("/api/{_path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
    def unknown(_path: str):
        return JSONResponse({"detail": "not_found"}, 404)

    if settings.static_dir and settings.static_dir.is_dir():
        app.mount("/", Website(directory=settings.static_dir, html=True))
    return app
