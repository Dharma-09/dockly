"""The `dockly` command: run the local server, keep it running in the background, open Settings.

    dockly                run in this window (Ctrl+C stops it) and open Settings
    dockly start          run hidden in the background (restarts itself if it crashes) and open Settings
    dockly stop           stop it          dockly status   is it running?        dockly open   open Settings
    dockly autostart      start it at every login (Windows)        dockly noautostart   turn that off
"""
import json
import os
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

from . import __version__
from .paths import DATA, IS_CHECKOUT, launch_argv, windowless_python

HELP = __doc__
STARTUP_LNK = lambda: Path(os.environ.get("APPDATA", "")) / "Microsoft" / "Windows" / "Start Menu" / "Programs" / "Startup" / "Dockly.lnk"   # noqa: E731


def _config() -> dict:
    try:
        return json.loads(Path(os.environ.get("DOCKLY_CONFIG") or DATA / "config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _admin_port() -> int:
    return int(_config().get("admin_port", 8766))


def _settings_url() -> str:
    return f"http://127.0.0.1:{_admin_port()}/settings/"


def healthy(timeout: float = 1.5) -> bool:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{_admin_port()}/api/health", timeout=timeout) as r:
            return r.status == 200
    except Exception:
        return False


def _is_dockly(cmd: list[str]) -> bool:
    toks = [str(t).replace("\\", "/").lower() for t in cmd]
    if "-m" in toks and toks[toks.index("-m") + 1:toks.index("-m") + 2] == ["dockly"]:
        return True
    return any(t.endswith(("agent/run.py", "/dockly", "/dockly.exe")) or t == "dockly" for t in toks)


def _listener_pid(port: int):
    """(pid, trusted): the process behind `port`. First choice: ask the agent itself over /api/health, which needs no special
    rights on any system (macOS only lets root list every socket); that answer is trusted. Otherwise look for a Dockly process that listens there."""
    import psutil
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=1.5) as r:
            data = json.load(r)
        if data.get("ok") is True and isinstance(data.get("pid"), int):
            return data["pid"], True
    except Exception:
        pass
    try:
        pid = next((c.pid for c in psutil.net_connections(kind="tcp") if c.status == psutil.CONN_LISTEN and c.laddr and c.laddr.port == port and c.pid), None)
        return (pid, False) if pid else (None, False)
    except (psutil.AccessDenied, PermissionError, OSError):
        for p in psutil.process_iter(["pid", "cmdline"]):
            try:
                if not _is_dockly(p.info["cmdline"] or []):
                    continue
                conns = p.net_connections(kind="tcp") if hasattr(p, "net_connections") else p.connections(kind="tcp")
                if any(c.status == psutil.CONN_LISTEN and c.laddr and c.laddr.port == port for c in conns):
                    return p.pid, False
            except (psutil.Error, OSError):
                continue
        return None, False


def _agent_processes():
    """The Dockly agent THIS command's config points at (never another install or checkout on a different port), plus its watchdog /
    launcher parents, which must go first so nothing restarts it."""
    import psutil
    pid, trusted = _listener_pid(_admin_port())
    if not pid:
        return []
    me = os.getpid()
    try:
        proc = psutil.Process(pid)
    except psutil.Error:
        return []
    try:
        if not trusted and not _is_dockly(proc.cmdline()):
            return []                                          # something else owns that port: leave it alone
    except psutil.Error:
        return []
    chain = [proc]
    try:
        for parent in proc.parents():                          # the Windows venv launcher and the --watch supervisor
            try:
                if parent.pid != me and _is_dockly(parent.cmdline()):
                    chain.append(parent)
                    continue
            except psutil.Error:
                pass
            break
    except psutil.Error:
        pass
    try:
        kids = proc.children(recursive=True)
    except psutil.Error:
        kids = []
    return list(reversed(chain)) + kids


def cmd_start(args: list[str]) -> int:
    if healthy():
        print(f"Dockly is already running: {_settings_url()}")
    else:
        flags = 0x08000000 | 0x00000008 if sys.platform == "win32" else 0         # no window, detached
        kw = {"creationflags": flags} if sys.platform == "win32" else {"start_new_session": True}
        log = open(DATA / "dockly.log", "a", encoding="utf-8")
        exe = windowless_python()
        argv = [exe] + launch_argv()[1:] + ["--no-browser", "--watch"]
        subprocess.Popen(argv, cwd=str(DATA), stdin=subprocess.DEVNULL, stdout=log, stderr=log, close_fds=True, **kw)
        print("Starting Dockly...", end="", flush=True)
        for _ in range(40):
            time.sleep(0.5)
            if healthy():
                break
            print(".", end="", flush=True)
        print()
        if not healthy():
            print(f"Dockly did not answer in 20 s. Look at {DATA / 'dockly.log'}")
            return 1
        print(f"Dockly is running (hidden). Settings: {_settings_url()}")
    if "--no-browser" not in args:
        webbrowser.open(_settings_url())
    return 0


def cmd_stop(args: list[str]) -> int:
    procs = _agent_processes()
    if not procs:
        print("Dockly is not running.")
        return 0
    for p in procs:                                         # outermost first: the watchdog cannot restart the agent
        try:
            p.kill()
        except Exception:
            pass
    time.sleep(0.8)
    print(f"Dockly stopped ({len(procs)} process{'es' if len(procs) != 1 else ''}).")
    return 0


def cmd_status(args: list[str]) -> int:
    print(f"Dockly {__version__}  ({'git checkout' if IS_CHECKOUT else 'installed'}; your files: {DATA})")
    print("Running    : " + (f"yes, Settings at {_settings_url()}" if healthy() else "no"))
    if sys.platform == "win32":
        print("Auto-start : " + ("ON" if STARTUP_LNK().exists() else "off  (turn on with: dockly autostart)"))
    return 0


def cmd_open(args: list[str]) -> int:
    if not healthy():
        return cmd_start([])
    webbrowser.open(_settings_url())
    print(_settings_url())
    return 0


def cmd_autostart(args: list[str]) -> int:
    if sys.platform != "win32":
        print("Auto-start is for Windows. On Linux / macOS add `dockly start` to your login items or a systemd user service.")
        return 1
    lnk = STARTUP_LNK()
    argv = launch_argv()[1:] + ["--no-browser", "--watch"]
    arguments = " ".join(f'"{a}"' if " " in a else a for a in argv)
    ps = ("$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%s');$s.TargetPath='%s';$s.Arguments='%s';"
          "$s.WorkingDirectory='%s';$s.WindowStyle=7;$s.Description='Dockly (phone dashboard)';$s.Save()") % (
        str(lnk).replace("'", "''"), windowless_python().replace("'", "''"), arguments.replace("'", "''"), str(DATA).replace("'", "''"))
    r = subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True)
    if r.returncode != 0 or not lnk.exists():
        print("Could not create the start-up shortcut:", r.stderr.strip()[:200])
        return 1
    print("Auto-start is ON: Dockly starts hidden when you log in.")
    return 0


def cmd_noautostart(args: list[str]) -> int:
    lnk = STARTUP_LNK() if sys.platform == "win32" else None
    if lnk and lnk.exists():
        lnk.unlink()
        print("Auto-start is OFF.")
    else:
        print("Auto-start was not on.")
    return 0


COMMANDS = {"start": cmd_start, "stop": cmd_stop, "status": cmd_status, "open": cmd_open, "autostart": cmd_autostart, "noautostart": cmd_noautostart}


def main(argv: list[str] | None = None) -> None:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] in ("-h", "--help", "help"):
        print(HELP)
        return
    if argv and argv[0] in ("-V", "--version", "version"):
        print(f"dockly {__version__}")
        return
    if argv and argv[0] in COMMANDS:
        sys.exit(COMMANDS[argv[0]](argv[1:]))
    if argv and not argv[0].startswith("-"):
        print(f"Unknown command {argv[0]!r}.\n{HELP}")
        sys.exit(2)
    from .runner import main as run
    run(argv)                                     # no command (or only flags): run the server in this window
