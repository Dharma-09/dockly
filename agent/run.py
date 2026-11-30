"""Start the Dockly agent:  python agent/run.py"""
import asyncio
import socket
import sys
import time
import webbrowser
from pathlib import Path

# Started by pythonw / Windows startup: there is no console, so send output to a log file instead of crashing.
if sys.stdout is None or sys.stderr is None:
    _log = open(Path(__file__).resolve().parent / "dockly.log", "a", encoding="utf-8", buffering=1)
    sys.stdout = sys.stdout or _log
    sys.stderr = sys.stderr or _log

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parent))

from dockly.main import admin, cfg, phone, start_background  # noqa: E402


def _quiet_disconnects(loop, context):
    """A phone that drops off Wi-Fi mid-request makes Windows' asyncio print a long, harmless traceback: skip those."""
    if isinstance(context.get("exception"), (ConnectionResetError, ConnectionAbortedError)):
        return
    loop.default_exception_handler(context)


async def serve():
    asyncio.get_running_loop().set_exception_handler(_quiet_disconnects)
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
    def _port_busy(p):
        with socket.socket() as probe:
            return probe.connect_ex(("127.0.0.1", p)) == 0

    if "--restart" in sys.argv:   # started by Settings -> Restart: the old copy is still letting go of its ports
        _until = time.time() + 20
        while time.time() < _until and (_port_busy(admin_port) or _port_busy(port)):
            time.sleep(0.3)
    with socket.socket() as _probe:   # already running (e.g. started at login)? don't start a second copy
        if _probe.connect_ex(("127.0.0.1", admin_port)) == 0:
            print(f"\n  Dockly is already running: http://127.0.0.1:{admin_port}/settings/\n")
            if "--no-browser" not in sys.argv:
                webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")
            sys.exit(0)
    print("\n  Dockly agent running")
    print(f"  Settings : http://127.0.0.1:{admin_port}/settings/   (this PC only)")
    print(f"  Phone    : port {port}  |  Wi-Fi: {'ON' if cfg.data['lan_enabled'] else 'OFF (USB/localhost only)'}\n")
    if "--no-browser" not in sys.argv:
        webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")
    asyncio.run(serve())
