"""Claude Code PermissionRequest hook: asks your phone (through the local Dockly agent) whether Claude may run a tool.

Claude Code starts this script when it is about to show a permission prompt and passes the request as JSON on stdin.
We forward it to Dockly on this PC (127.0.0.1) and wait for the phone's answer. If Dockly is not running, approvals
are switched off, no phone is connected, or nobody answers in time, we print nothing and Claude Code shows its normal
prompt in the terminal as usual. Standard library only, so it starts fast.
"""
import json
import os
import sys
import urllib.request
from pathlib import Path


def admin_port() -> int:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))      # this file runs as a plain script: make `dockly` importable
    try:
        from dockly.paths import DATA
    except Exception:
        DATA = Path(__file__).resolve().parent.parent
    cfg = Path(os.environ.get("DOCKLY_CONFIG") or DATA / "config.json")
    try:
        return int(json.loads(cfg.read_text(encoding="utf-8")).get("admin_port", 8766))
    except (OSError, ValueError):
        return 8766


def main() -> None:
    try:
        req = json.load(sys.stdin)
    except ValueError:
        return
    body = json.dumps({"session_id": req.get("session_id", ""), "tool_name": req.get("tool_name", ""),
                       "tool_input": req.get("tool_input", {}), "cwd": req.get("cwd", ""),
                       "suggestions": req.get("permission_suggestions", [])}).encode()
    port = admin_port()
    r = urllib.request.Request(f"http://127.0.0.1:{port}/api/claude/hook/permission", data=body, method="POST",
                               headers={"Content-Type": "application/json", "Host": f"127.0.0.1:{port}"})
    try:
        with urllib.request.urlopen(r, timeout=130) as resp:
            answer = json.loads(resp.read().decode("utf-8"))
            decision, rules = answer.get("decision"), answer.get("rules")
    except Exception:
        return   # Dockly is not running or not reachable: normal terminal prompt
    if decision == "allow":
        out = {"behavior": "allow"}
        if rules:
            out["updatedPermissions"] = rules
    elif decision == "deny":
        out = {"behavior": "deny", "message": "Denied from your phone (Dockly)."}
    else:
        return
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PermissionRequest", "decision": out}}))


if __name__ == "__main__":
    main()
