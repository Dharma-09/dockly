#!/usr/bin/env sh
# Dockly installer for Linux / macOS (the PC features are Windows-first; this runs the dashboard and settings).
#   curl -fsSL https://raw.githubusercontent.com/Dharma-09/dockly/main/install.sh | sh
set -e
SRC="git+https://github.com/Dharma-09/dockly.git"
command -v python3 >/dev/null || { echo "Please install Python 3.10+ first."; exit 1; }
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)' || { echo "Dockly needs Python 3.10 or newer."; exit 1; }
command -v pipx >/dev/null || { echo "Installing pipx..."; python3 -m pip install --user --quiet pipx; python3 -m pipx ensurepath >/dev/null; export PATH="$PATH:$HOME/.local/bin"; }
echo "Installing Dockly..."
pipx install --force "$SRC"
export PATH="$PATH:$HOME/.local/bin"
dockly start
echo "Done. Next time: dockly start | dockly stop | dockly status"
