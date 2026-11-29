"""Start the Dockly agent:  python agent/run.py"""
import asyncio
import sys
import webbrowser
from pathlib import Path

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dockly.main import admin, cfg, phone, start_background  # noqa: E402


async def serve():
    start_background()   # e.g. the live P&L poller runs from the start, not only after the first phone connects
    port, admin_port = cfg.data["port"], cfg.data["admin_port"]
    lan = cfg.data["lan_enabled"]
    servers = [
        # phone-facing: panel + token API only
        uvicorn.Server(uvicorn.Config(phone, host="0.0.0.0" if lan else "127.0.0.1", port=port, log_level="warning")),
        # settings editor: never leaves this computer
        uvicorn.Server(uvicorn.Config(admin, host="127.0.0.1", port=admin_port, log_level="warning")),
    ]
    await asyncio.gather(*(s.serve() for s in servers))


if __name__ == "__main__":
    port, admin_port = cfg.data["port"], cfg.data["admin_port"]
    print("\n  Dockly agent running")
    print(f"  Settings : http://127.0.0.1:{admin_port}/settings/   (this PC only)")
    print(f"  Phone    : port {port}  |  Wi-Fi: {'ON' if cfg.data['lan_enabled'] else 'OFF (USB/localhost only)'}\n")
    if "--no-browser" not in sys.argv:
        webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")
    asyncio.run(serve())
