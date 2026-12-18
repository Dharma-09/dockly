"""Send a Codex PermissionRequest to the private Dockly broker, or defer to Codex."""
import argparse
import hashlib
import json
import os
import secrets
import shlex
import socket
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit

STATE = Path(os.environ.get("DOCKLY_APPROVALS_STATE", str(Path.home() / ".dockly"))).expanduser()
MAX_EVENT = 128 * 1024


def review(socket_path):
    try:
        event = json.loads(sys.stdin.buffer.read(MAX_EVENT + 1))
        if not isinstance(event, dict) or event.get("hook_event_name") != "PermissionRequest":
            return {}
        fields = ("hook_event_name", "tool_name", "tool_input", "cwd", "session_id", "turn_id")
        payload = json.dumps({key: event.get(key) for key in fields}, ensure_ascii=False).encode()
        if len(payload) >= MAX_EVENT:
            return {}
        with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
            client.settimeout(1)
            client.connect(str(socket_path))
            client.sendall(payload + b"\n")
            client.settimeout(95)
            with client.makefile("rb") as response:
                decision = json.loads(response.readline(512)).get("decision")
    except (OSError, ValueError, AttributeError, RecursionError):
        return {}
    if decision not in ("allow", "deny"):
        return {}
    result = {"behavior": decision}
    if decision == "deny":
        result["message"] = "Denied by the user in Dockly."
    return {"hookSpecificOutput": {"hookEventName": "PermissionRequest", "decision": result}}


def _write(path, content):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        temporary = Path(tmp.name)
        try:
            tmp.write(content)
            tmp.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def _ensure_private_state():
    STATE.mkdir(mode=0o700, parents=True, exist_ok=True)
    st = STATE.lstat()
    if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
        raise ValueError(f"{STATE} must be a private directory owned by this user")


def pair():
    _ensure_private_state()
    if not (STATE / "approvals.sock").is_socket():
        raise ValueError("Start Dockly's approval listener before pairing a phone.")
    origin = (STATE / "approval-origin").read_text().strip()
    directory = STATE / "approval-pairs"
    directory.mkdir(mode=0o700, exist_ok=True)
    for link in directory.iterdir():
        try:
            if time.time() - link.stat().st_mtime >= 600:
                link.unlink(missing_ok=True)
        except FileNotFoundError:
            pass
    code = secrets.token_urlsafe(24)
    digest = hashlib.sha256(code.encode()).hexdigest()
    _write(directory / digest, b"")
    print(f"{origin}/#code={code}")


def configure_local(origin):
    address = urlsplit(origin)
    if (address.scheme != "http" or not address.hostname or address.username is not None
            or not address.port or address.path not in ("", "/") or address.query or address.fragment):
        raise ValueError("Use a local HTTP address with its own port, such as http://192.168.1.20:8767")
    _ensure_private_state()
    _write(STATE / "local-approval-origin", origin.encode())
    print("Saved Dockly's local approval address. Restart the agent to use it.")


def _is_dockly_hook(hook):
    if hook.get("type") != "command" or not isinstance(hook.get("command"), str):
        return False
    try:
        args = shlex.split(hook["command"])
    except ValueError:
        return False
    if len(args) != 5 or args[1] != "-I" or args[3:] != ["--socket", str(STATE / "approvals.sock")]:
        return False
    script = Path(args[2])
    return script.parent == STATE and script.name.startswith("permission-request-") and script.suffix == ".py"


def install(target):
    _ensure_private_state()
    source = Path(__file__).read_bytes()
    script = STATE / ("permission-request-" + hashlib.sha256(source).hexdigest()[:16] + ".py")
    config = json.loads(target.read_bytes()) if target.exists() else {}
    hooks = config.setdefault("hooks", {}).setdefault("PermissionRequest", [])
    interpreter = str(Path(sys.executable).resolve())
    command = shlex.join((interpreter, "-I", str(script), "--socket", str(STATE / "approvals.sock")))
    entry = {"hooks": [{"type": "command", "command": command, "timeout": 100,
                        "statusMessage": "Waiting for review in Dockly"}]}
    groups = []
    for group in hooks:
        current = group.get("hooks")
        if not current:
            groups.append(group)
            continue
        others = [hook for hook in current if not _is_dockly_hook(hook)]
        if others:
            groups.append({**group, "hooks": others})
    config["hooks"]["PermissionRequest"] = [*groups, entry]
    _write(script, source)
    _write(target, (json.dumps(config, indent=2) + "\n").encode())
    print(f"Installed Dockly's PermissionRequest hook in {target}. Review and trust it in Codex Settings → Hooks.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--install-project", action="store_true", help="install for the current Git project's trusted hooks")
    mode.add_argument("--install-user", action="store_true", help="install for all local Codex projects")
    mode.add_argument("--pair", action="store_true", help="print a one-time approval pairing link")
    mode.add_argument("--configure-local", metavar="HTTP_URL", help="enable local-subnet HTTP approvals on the next start")
    parser.add_argument("--socket", type=Path, default=STATE / "approvals.sock")
    args = parser.parse_args()
    if args.install_project or args.install_user:
        if args.install_user:
            directory = Path(os.environ.get("CODEX_HOME", str(Path.home() / ".codex"))).expanduser()
        else:
            directory = Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip()) / ".codex"
        install(directory / "hooks.json")
    elif args.pair:
        pair()
    elif args.configure_local:
        configure_local(args.configure_local)
    else:
        print(json.dumps(review(args.socket)))


if __name__ == "__main__":
    main()
