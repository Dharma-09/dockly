"""Starts the Dockly agent (used by `dockly`, `python -m dockly` and agent/run.py)."""
import asyncio
import os
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser

import uvicorn

from .paths import ASSETS, DATA, launch_argv


def _quiet_disconnects(loop, context):
    """A phone that drops off Wi-Fi mid-request makes Windows' asyncio print a long, harmless traceback: skip those."""
    if isinstance(context.get("exception"), (ConnectionResetError, ConnectionAbortedError)):
        return
    loop.default_exception_handler(context)


_app = None


async def serve():
    admin, approvals, cfg, phone, start_background = _app
    asyncio.get_running_loop().set_exception_handler(_quiet_disconnects)
    start_background()   # optional extensions start their background pollers here, not only after the first phone connects
    port, admin_port = cfg.data["port"], cfg.data["admin_port"]
    lan = cfg.data["lan_enabled"]
    servers = [
        # phone-facing: panel + token API only
        uvicorn.Server(uvicorn.Config(phone, host="0.0.0.0" if lan else "127.0.0.1", port=port, log_level="warning")),
        # settings editor: never leaves this computer
        uvicorn.Server(uvicorn.Config(admin, host="127.0.0.1", port=admin_port, log_level="warning")),
    ]
    listener = None
    if approvals:
        cert, key = os.environ.get("DOCKLY_APPROVALS_CERT"), os.environ.get("DOCKLY_APPROVALS_KEY")
        if approvals.port in (port, admin_port):
            raise RuntimeError("Codex approvals need a separate port")
        options = {}
        if approvals.secure:
            if not cert or not key:
                raise RuntimeError("HTTPS approvals need a TLS certificate and private key")
            options = {"ssl_certfile": os.path.expanduser(cert), "ssl_keyfile": os.path.expanduser(key)}
        review = uvicorn.Config(approvals.app, host=approvals.bind, port=approvals.port, log_level="warning",
                                proxy_headers=False, **options)
        review.load()
        listener = await approvals.start()
        servers.append(uvicorn.Server(review))
        print(f"  Codex approvals : {approvals.origin}/", flush=True)
    try:
        await asyncio.gather(*(server.serve() for server in servers))
    finally:
        if listener:
            await approvals.stop(listener)


def _health_ok(admin_port: int, timeout: float = 2.0) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{admin_port}/api/health", timeout=timeout) as r:
            return r.status == 200
    except Exception:
        return False


def _log(msg: str) -> None:
    line = time.strftime("%Y-%m-%d %H:%M:%S ") + "[supervisor] " + msg
    print(line, flush=True)


def supervise(admin_port: int) -> None:
    """run.py --watch: keep the agent alive. Restarts it with a growing pause if it crashes (1, 2, 4... up to 30 s), kills and
    restarts it if it stays up but stops answering for ~15 s, and starts a tray icon when pystray is installed.
    The reason for every restart goes to agent/dockly.log and to Settings (via /api/status)."""
    state = {"quit": False, "kill": False, "child": None}
    restarts, delay, last = 0, 1.0, ""

    def open_settings(*_):
        webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")

    def restart_now(*_):
        c = state["child"]
        if c and c.poll() is None:
            state["kill"] = True
            c.kill()

    def quit_all(icon=None, *_):
        state["quit"] = True
        restart_now()
        if icon:
            icon.stop()

    try:                                                         # optional tray icon (pip install pystray pillow)
        import pystray
        from PIL import Image
        icon_png = ASSETS / "panel" / "brand" / "dockly-180.png"
        tray = pystray.Icon("dockly", Image.open(icon_png) if icon_png.exists() else Image.new("RGB", (64, 64), "#4f9dff"), "Dockly",
                            pystray.Menu(pystray.MenuItem("Open Dockly settings", open_settings, default=True),
                                         pystray.MenuItem("Restart", restart_now), pystray.MenuItem("Quit Dockly", quit_all)))
        tray.run_detached()
    except Exception:
        tray = None

    while not state["quit"]:
        env = dict(os.environ, DOCKLY_SUPERVISED="1", DOCKLY_RESTARTS=str(restarts), DOCKLY_LAST_EXIT=last)
        flags = 0x08000000 if sys.platform == "win32" else 0     # no console window
        child = state["child"] = subprocess.Popen(launch_argv() + ["--no-browser", "--child"] + (["--restart"] if restarts else []), env=env, creationflags=flags)
        started, bad = time.time(), 0
        while child.poll() is None:
            time.sleep(3)
            if time.time() - started > 25:                       # after start-up: it must keep answering
                bad = 0 if _health_ok(admin_port) else bad + 1
                if bad >= 5:
                    _log("agent stopped answering for 15 s: restarting it")
                    last = "stopped answering"
                    child.kill()
        rc = child.wait()
        if state["quit"]:
            break
        if state["kill"]:                                        # asked from the tray
            state["kill"] = False; last = "restarted from the tray"
        elif rc == 75:                                           # Settings -> Save & restart
            last = "restarted from Settings"
        elif rc == 0:
            _log("agent exited normally: stopping the supervisor")
            break
        else:
            last = last or f"crashed (exit code {rc})"
            _log(f"agent {last}; restarting in {delay:.0f} s")
            time.sleep(delay)
            delay = 1.0 if time.time() - started > 60 else min(delay * 2, 30.0)
        restarts += 1
    if tray:
        tray.stop()


def main(argv: list[str] | None = None) -> None:
    argv = list(sys.argv[1:] if argv is None else argv)
    # Started by pythonw / Windows startup: there is no console, so send output to a log file instead of crashing.
    if sys.stdout is None or sys.stderr is None:
        _log_file = open(DATA / "dockly.log", "a", encoding="utf-8", buffering=1)
        sys.stdout = sys.stdout or _log_file
        sys.stderr = sys.stderr or _log_file
    from .main import admin, approvals, cfg, phone, start_background   # imported here so --help and `dockly stop` stay instant
    global _app
    _app = (admin, approvals, cfg, phone, start_background)
    port, admin_port = cfg.data["port"], cfg.data["admin_port"]

    def _port_busy(p):
        with socket.socket() as probe:
            return probe.connect_ex(("127.0.0.1", p)) == 0

    if "--restart" in argv:   # started by Settings -> Restart: the old copy is still letting go of its ports
        _until = time.time() + 20
        while time.time() < _until and (_port_busy(admin_port) or _port_busy(port)):
            time.sleep(0.3)
    if "--watch" in argv and not _port_busy(admin_port):    # keep the agent alive (and show a tray icon if pystray is installed)
        supervise(admin_port)
        sys.exit(0)
    if _port_busy(admin_port):   # already running (e.g. started at login)? don't start a second copy
        if _health_ok(admin_port):
            print(f"\n  Dockly is already running: http://127.0.0.1:{admin_port}/settings/\n")
            if "--no-browser" not in argv:
                webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")
            sys.exit(0)
        print(f"\n  Port {admin_port} is open but nothing answers: an old Dockly may be stuck. Run `dockly stop`, then start again.\n")
        sys.exit(1)
    print("\n  Dockly agent running")
    print(f"  Settings : http://127.0.0.1:{admin_port}/settings/   (this PC only)")
    print(f"  Phone    : port {port}  |  Wi-Fi: {'ON' if cfg.data['lan_enabled'] else 'OFF (USB/localhost only)'}\n")
    if "--no-browser" not in argv:
        webbrowser.open(f"http://127.0.0.1:{admin_port}/settings/")
    asyncio.run(serve())
