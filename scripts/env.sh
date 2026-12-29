# Keeps every cache, tool and temporary file inside this project.
# Usage: source scripts/env.sh
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WROOT="$(cygpath -m "$ROOT" 2>/dev/null || echo "$ROOT")"
export UV_CACHE_DIR="$WROOT/.cache/uv" UV_PYTHON_INSTALL_DIR="$WROOT/tools/python" UV_PYTHON_PREFERENCE=only-managed UV_LINK_MODE=copy
export UV_PYTHON_INSTALL_BIN=0 UV_PYTHON_INSTALL_REGISTRY=0
export npm_config_cache="$WROOT/.cache/npm" PLAYWRIGHT_BROWSERS_PATH="$WROOT/tools/playwright"
export TF_PLUGIN_CACHE_DIR="$WROOT/.cache/terraform" TF_CLI_CONFIG_FILE="$WROOT/infra/terraform.rc" CHECKPOINT_DISABLE=1
export TMP="$WROOT/.tmp" TEMP="$WROOT/.tmp" TMPDIR="$WROOT/.tmp"
export PATH="$ROOT/tools/bin:$PATH"
mkdir -p "$ROOT/.cache/terraform" "$ROOT/.tmp" "$ROOT/tools/bin"
export PYTHONPATH="$WROOT/lab/src" PYTHONUTF8=1
# Training stays on this computer: no code or files are fetched while it runs.
export HF_HOME="$WROOT/.cache/huggingface" HF_HUB_OFFLINE=1 USE_HUB_KERNELS=0 TORCH_HOME="$WROOT/.cache/torch"
