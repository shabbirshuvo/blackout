FROM node:24-alpine AS website
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY shared /app/shared
COPY lab/model /app/lab/model
COPY lab/ocr /app/lab/ocr
COPY frontend ./
# Packed once here, so the server does not have to pack them for every visitor.
RUN npm run build && find dist -type f \( -name '*.js' -o -name '*.wasm' -o -name '*.css' -o -name '*.json' \) ! -name sw.js -exec gzip -9 -k {} +

FROM python:3.13-slim AS backend
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_LINK_MODE=copy UV_COMPILE_BYTECODE=1 UV_PYTHON_DOWNLOADS=never
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

FROM python:3.13-slim
RUN useradd --uid 10001 --no-create-home blackout && mkdir /data && chown blackout /data
WORKDIR /app/backend
COPY --from=backend /app/backend/.venv .venv
COPY backend/src src
COPY backend/migrations migrations
COPY shared /app/shared
COPY --from=website /app/frontend/dist /app/frontend/dist
ENV PATH="/app/backend/.venv/bin:$PATH" PYTHONPATH=/app/backend/src PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 \
    APP_ROOT=/app DATABASE_URL=sqlite:////data/blackout.db BACKUP_DIR=/data/backups ENV_FILE=/run/blackout.env
USER blackout
VOLUME /data
EXPOSE 8200
HEALTHCHECK --interval=30s --timeout=3s --start-period=15s \
    CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8200/api/health', timeout=2)"]
# Gives the memory of password checks back at once. Without this, 40 logins at the same time needed over 500 MB.
ENV MALLOC_MMAP_THRESHOLD_=262144 MALLOC_ARENA_MAX=2
# No access log: addresses of visitors are not written down.
CMD ["python", "-m", "blackout"]
