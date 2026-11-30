"""Where Dockly's files live, whether it runs from a git checkout or was installed with pip / pipx.

- ASSETS: the folder that holds panel/ and settings/ (the web pages). A checkout keeps them at the repo root; an installed
  package carries them inside the package.
- DATA:   where YOUR files go (config.json with your layout and device keys, logs, your template versions). A checkout keeps
  them in agent/ (as always); an installed copy uses your user folder (%APPDATA%\\Dockly, ~/.config/dockly, ...), so upgrading
  the package never touches them. DOCKLY_HOME overrides it.
"""
import os
import sys
from pathlib import Path

PKG = Path(__file__).resolve().parent
REPO = PKG.parent.parent
IS_CHECKOUT = (REPO / "panel" / "index.html").is_file() and (REPO / "agent" / "run.py").is_file()
ASSETS = REPO if IS_CHECKOUT else PKG


def _user_dir() -> Path:
    if sys.platform == "win32":
        return Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming") / "Dockly"
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Dockly"
    return Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config") / "dockly"


DATA = Path(os.environ["DOCKLY_HOME"]) if os.environ.get("DOCKLY_HOME") else (REPO / "agent" if IS_CHECKOUT else _user_dir())
try:
    DATA.mkdir(parents=True, exist_ok=True)
except OSError:
    pass


def launch_argv() -> list[str]:
    """The command that starts the agent (add flags after it)."""
    if IS_CHECKOUT:
        return [sys.executable, str(REPO / "agent" / "run.py")]
    return [sys.executable, "-m", "dockly"]


def windowless_python() -> str:
    """pythonw.exe next to this Python on Windows (no console window), else the same interpreter."""
    exe = Path(sys.executable)
    if sys.platform == "win32":
        w = exe.with_name("pythonw.exe")
        if w.exists():
            return str(w)
    return str(exe)
