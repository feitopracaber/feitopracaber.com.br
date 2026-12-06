#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
VENV_DIR="$ROOT_DIR/.venv"
REQUIREMENTS="$ROOT_DIR/requirements.txt"

if command -v uv >/dev/null 2>&1; then
    uv venv --python "${PYTHON_VERSION:-3.12}" --clear "$VENV_DIR"
    uv pip install --python "$VENV_DIR/bin/python" -r "$REQUIREMENTS"
else
    PYTHON_BIN="${PYTHON_BIN:-python3.12}"
    if ! command -v "$PYTHON_BIN" >/dev/null 2>&1; then
        printf 'Python 3.12 not found. Install it or set PYTHON_BIN to its executable.\n' >&2
        exit 1
    fi

    "$PYTHON_BIN" -m venv "$VENV_DIR"
    "$VENV_DIR/bin/python" -m pip install -r "$REQUIREMENTS"
fi

printf 'Environment ready. Run the logo generator from assets/logo with:\n'
printf '  DYLD_FALLBACK_LIBRARY_PATH="$(brew --prefix cairo)/lib${DYLD_FALLBACK_LIBRARY_PATH:+:$DYLD_FALLBACK_LIBRARY_PATH}" ../../.venv/bin/python main.py\n'
