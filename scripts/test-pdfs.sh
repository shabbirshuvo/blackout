# Makes the PDFs that the website tests use, in .tmp/proof/.
cd "$(dirname "$0")/.." && source scripts/env.sh
proof="$WROOT/.tmp/proof"; mkdir -p "$proof/big"; cd lab
uv sync -q || exit 1
pids=(); fail=0
for name in make hard strange pictures; do uv run python pdf_proof/$name.py "$proof" & pids+=($!); done
uv run python pdf_proof/signatures.py "$proof/signatures" 0 & pids+=($!)
uv run python pdf_proof/big.py "$proof/big" & pids+=($!)
for pid in "${pids[@]}"; do wait "$pid" || fail=1; done
exit $fail
