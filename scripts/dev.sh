# Starts API and website for development. Stop both with Ctrl+C.
cd "$(dirname "$0")/.." && source scripts/env.sh
trap 'kill 0' EXIT
(cd backend && uv run uvicorn --app-dir src --factory blackout.app:create_app --port 8200 --reload --reload-dir src) &
(cd frontend && npm run dev) &
wait
