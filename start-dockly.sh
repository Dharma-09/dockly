#!/usr/bin/env bash
# Starts the Dockly agent from Git Bash / macOS / Linux. First run creates the Python environment.
cd "$(dirname "$0")"
if [ ! -x ".venv/Scripts/python.exe" ] && [ ! -x ".venv/bin/python" ]; then
  echo "First run: creating the Python environment..."
  python -m venv .venv
  PY=$([ -x ".venv/Scripts/python.exe" ] && echo ".venv/Scripts/python.exe" || echo ".venv/bin/python")
  "$PY" -m pip install -r agent/requirements.txt
fi
PY=$([ -x ".venv/Scripts/python.exe" ] && echo ".venv/Scripts/python.exe" || echo ".venv/bin/python")
exec "$PY" agent/run.py "$@"
