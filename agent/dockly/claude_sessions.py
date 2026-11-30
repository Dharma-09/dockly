"""Live Claude Code sessions on this PC, for the "Claude sessions" widget.

Claude Code writes every session to ~/.claude/projects/<project>/<id>.jsonl as it goes. We only read the tail of
the most recently changed files (read-only, nothing is sent anywhere except to your paired phone) and work out:

  working  - Claude is thinking or running a tool right now (the file changed a moment ago)
  waiting  - Claude asked for a tool and nothing happened for a while: a permission prompt or a long command
  done     - Claude finished its turn and is waiting for your next message
  idle     - nothing for a while (hidden after MAX_AGE)
"""
import json
import time
from pathlib import Path

ROOT = Path.home() / ".claude" / "projects"
MAX_AGE = 6 * 3600     # sessions untouched for longer are not shown
TAIL = 2 * 1024 * 1024       # bytes read from the end of each file
BUSY = 15              # seconds without a write before a "tool_use" counts as waiting
_cache = {"t": 0.0, "v": []}


def _text(content) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        return " ".join(b.get("text", "") for b in content if isinstance(b, dict) and b.get("type") == "text")
    return ""


def _clean(s: str, n: int) -> str:
    s = " ".join(s.split())
    return s if len(s) <= n else s[: n - 1] + "…"


def _read(path: Path, now: float):
    mtime = path.stat().st_mtime
    with open(path, "rb") as f:
        f.seek(0, 2)
        size = f.tell()
        f.seek(max(0, size - TAIL))
        raw = f.read().decode("utf-8", "replace")
    lines = raw.splitlines()
    if size > TAIL:
        lines = lines[1:]                       # first line is probably cut in half
    cwd, last_assistant, last_user, last = "", "", "", None
    for line in reversed(lines):
        try:
            d = json.loads(line)
        except ValueError:
            continue
        t = d.get("type")
        if t not in ("assistant", "user"):
            continue
        msg = d.get("message") or {}
        content = msg.get("content")
        if last is None:
            kinds = [b.get("type") for b in content if isinstance(b, dict)] if isinstance(content, list) else ["text"]
            last = {"type": t, "stop": msg.get("stop_reason"), "tool": "tool_use" in kinds}
        cwd = cwd or d.get("cwd") or ""
        if t == "assistant" and not last_assistant:
            last_assistant = _text(content).strip()
        elif t == "user" and not last_user and not d.get("isMeta"):
            tx = _text(content).strip()
            if tx and not tx.startswith("<"):   # skip tool results and injected system reminders
                last_user = tx
        if cwd and last_assistant and last_user:
            break
    if last is None:
        return None
    age = now - mtime
    if last["type"] == "assistant" and last["tool"]:
        state = "working" if age < BUSY else "waiting"
    elif last["type"] == "assistant" and last["stop"] in ("end_turn", "stop_sequence", None) and not last["tool"]:
        state = "done"
    else:
        state = "working" if age < 45 else "idle"
    name = Path(cwd).name if cwd else path.parent.name
    return {
        "name": name or path.parent.name,
        "state": state,
        "age": round(age),
        "you": _clean(last_user, 90),
        "claude": _clean(last_assistant, 140),
        "id": path.stem[:8],
        "cwd": cwd,
    }


def snapshot(limit: int = 4) -> list:
    now = time.time()
    if now - _cache["t"] < 1.5:
        return _cache["v"][:limit]
    out = []
    try:
        files = []
        for p in ROOT.glob("*/*.jsonl"):
            try:
                files.append((p.stat().st_mtime, p))
            except OSError:
                pass
        files.sort(reverse=True)
        for mtime, p in files[:8]:
            if now - mtime > MAX_AGE:
                break
            try:
                s = _read(p, now)
            except OSError:
                continue
            if s:
                out.append(s)
    except OSError:
        out = []
    _cache["t"], _cache["v"] = now, out
    return out[:limit]
