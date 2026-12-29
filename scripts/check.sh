# Runs every check of the project.
# Parts that do not depend on each other run at the same time.
cd "$(dirname "$0")/.." && source scripts/env.sh
exec < /dev/null
logs=.tmp/check; proof="$WROOT/.tmp/proof"
rm -rf "$logs" "$proof" && mkdir -p "$logs" "$proof"
fail=0; pids=(); names=()
start() { local name="$1" dir="$2"; shift 2; (cd "$dir" && "$@") > "$logs/$name.log" 2>&1 & pids+=($!); names+=("$name"); }
finish() {
  for i in "${!pids[@]}"; do
    if wait "${pids[$i]}"; then result=ok; else result=FAILED; fail=1; fi
    echo "== ${names[$i]}: $result"; tail -n "$([ $result = ok ] && echo 3 || echo 60)" "$logs/${names[$i]}.log"
  done
  pids=(); names=()
}
start lab-tests lab uv run pytest -q
start lab-style lab uv run ruff check .
start server-tests backend uv run pytest -q
start server-style backend sh -c 'uv run ruff check . && uv run ruff format --check . && uv run mypy src'
start app-types frontend npm run -s typecheck
if [ -d infra/.terraform ]; then start terraform infra sh -c "terraform fmt -check && terraform validate -no-color"; fi
start make-pdfs . bash scripts/test-pdfs.sh
finish
start app-tests frontend npm run -s test
start delete-text frontend node scripts/clean.ts "$proof"
finish
start browser-test frontend npm run -s e2e
finish
# Uses many processor cores, so it does not run next to the browser.
[ -s lab/cache/reference.json ] || (cd lab && uv run python -m lab.export_reference)
start same-as-python frontend node scripts/compare.ts
start search-deleted-text lab uv run python pdf_proof/search.py "$proof"
finish
[ $fail = 0 ] && echo "ALL CHECKS PASSED" || echo "SOMETHING FAILED"
exit $fail
