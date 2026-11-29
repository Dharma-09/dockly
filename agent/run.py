"""Start the Dockly agent:  python agent/run.py"""
import sys
import webbrowser
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dockly.main import app, cfg  # noqa: E402

if __name__ == "__main__":
    port = cfg.data["port"]
    host = "0.0.0.0" if cfg.data["lan_enabled"] else "127.0.0.1"
    print(f"\n  Dockly agent running")
    print(f"  Settings : http://127.0.0.1:{port}/settings/")
    print(f"  Wi-Fi    : {'ON' if cfg.data['lan_enabled'] else 'OFF (USB/localhost only)'}\n")
    if "--no-browser" not in sys.argv:
        webbrowser.open(f"http://127.0.0.1:{port}/settings/")
    uvicorn.run(app, host=host, port=port, log_level="warning")
