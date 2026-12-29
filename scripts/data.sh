# Copies the database of the running container to this computer, or puts a copy back.
#   bash scripts/data.sh backup            -> data/backups/blackout-<time>.db
#   bash scripts/data.sh restore <file>    replaces ALL accounts and numbers (the old state is saved first)
# The container also keeps one copy per day for 14 days, in /data/backups.
# For a server: DOCKER_HOST=ssh://user@server bash scripts/data.sh backup
set -euo pipefail
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
app=${CONTAINER:-blackout}

backup() {
  mkdir -p data/backups
  file="data/backups/blackout-$(date +%Y%m%d-%H%M%S).db"
  inside=$(docker exec "$app" python -m blackout.backup)
  docker cp -q "$app:$inside" "$file"
  # Checked in the container, because that is where the right Python is.
  docker exec "$app" python -m blackout.backup check "$inside"
  echo "Saved: $file"
}

restore() {
  [ -f "$1" ] || { echo "No such file: $1"; exit 1; }
  backup
  image=$(docker inspect -f '{{.Image}}' "$app")
  volume=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$app")
  docker stop "$app" > /dev/null
  trap 'docker start "$app" > /dev/null' EXIT
  # The copy is checked before the old database is replaced.
  docker run --rm -i --network none -v "$volume:/data" "$image" sh -ec '
    cat > /data/new.db
    python -m blackout.backup check /data/new.db || { rm /data/new.db; exit 1; }
    rm -f /data/blackout.db-wal /data/blackout.db-shm
    mv /data/new.db /data/blackout.db' < "$1"
  echo "Restored: $1"
}

case "${1:-}" in
  backup) backup ;;
  restore) restore "${2:?which file?}" ;;
  *) sed -n '2,6p' "$0"; exit 1 ;;
esac
