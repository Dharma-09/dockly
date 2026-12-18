#!/usr/bin/env bash
# Starts the Dockly agent from Git Bash / macOS / Linux. First run creates the Python environment.
set -e
cd "$(dirname "$0")"
if [ ! -x ".venv/Scripts/python.exe" ] && [ ! -x ".venv/bin/python" ]; then
  PYTHON=${DOCKLY_PYTHON:-}
  if [ -z "$PYTHON" ]; then
    for candidate in python3 python python3.14 python3.13 python3.12 python3.11 python3.10; do
      if command -v "$candidate" >/dev/null && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
        PYTHON=$candidate
        break
      fi
    done
  fi
  if [ -z "$PYTHON" ]; then
    echo "Dockly needs Python 3.10 or later. Install it or set DOCKLY_PYTHON to its path." >&2
    exit 1
  fi
  echo "First run: creating the Python environment..."
  "$PYTHON" -m venv .venv
fi
PY=$([ -x ".venv/Scripts/python.exe" ] && echo ".venv/Scripts/python.exe" || echo ".venv/bin/python")
if [ ! -f .venv/.dockly-requirements ] || [ agent/requirements.txt -nt .venv/.dockly-requirements ]; then
  "$PY" -m pip install -r agent/requirements.txt
  touch .venv/.dockly-requirements
fi
exec "$PY" agent/run.py "$@"
