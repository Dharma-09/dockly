"""Build the Dockly wheel, check what is in it, install it into a fresh virtual environment and run it.
    python scripts/check_wheel.py          (run from a clean checkout: files like panel/*.local.js are private and must not exist)
Used by CI and handy before a release."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent


def run(*a, **kw):
    print("+", " ".join(map(str, a)), flush=True)
    return subprocess.run([str(x) for x in a], check=True, **kw)


def free_port():
    import socket
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> int:
    tmp = Path(tempfile.mkdtemp(prefix="dockly-wheel-"))
    try:
        dist = tmp / "dist"
        run(sys.executable, "-m", "pip", "install", "-q", "build")
        run(sys.executable, "-m", "build", "--wheel", "--outdir", dist, REPO)
        wheel = next(dist.glob("dockly-*.whl"))
        names = zipfile.ZipFile(wheel).namelist()
        need = ["dockly/panel/index.html", "dockly/panel/panel.js", "dockly/settings/index.html", "dockly/settings/settings.js", "dockly/cli.py", "dockly/paths.py"]
        missing = [n for n in need if n not in names]
        private = [n for n in names if ".local." in n or "/local_" in n or "logos.local" in n]
        if missing or private:
            print("WHEEL PROBLEM  missing:", missing, " private files inside:", private)
            return 1
        print(f"wheel ok: {wheel.name}, {len(names)} files, {wheel.stat().st_size // 1024} KB")
        venv = tmp / "venv"
        run(sys.executable, "-m", "venv", venv)
        py = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        run(py, "-m", "pip", "install", "-q", wheel)
        env = {**os.environ, "DOCKLY_HOME": str(tmp / "home"), "DOCKLY_NO_MEDIA": "1"}
        (tmp / "home").mkdir()
        admin, phone = free_port(), free_port()
        (tmp / "home" / "config.json").write_text(json.dumps({"port": phone, "admin_port": admin, "lan_enabled": False}), encoding="utf-8")
        out = subprocess.run([py, "-m", "dockly", "--version"], capture_output=True, text=True, env=env).stdout
        assert out.startswith("dockly "), out
        run(py, "-m", "dockly", "start", "--no-browser", env=env)
        try:
            ok = json.load(urllib.request.urlopen(f"http://127.0.0.1:{admin}/api/health", timeout=5))["ok"]
            page = urllib.request.urlopen(f"http://127.0.0.1:{admin}/settings/", timeout=5).read()
            panel = urllib.request.urlopen(f"http://127.0.0.1:{phone}/panel/", timeout=5).read()
            assert ok and b"Dockly" in page and b"panel.js" in panel
            print("installed copy runs: health ok, Settings and the panel are served")
        finally:
            run(py, "-m", "dockly", "stop", env=env)
        time.sleep(1)
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
