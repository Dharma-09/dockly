"""Open pull requests and latest commits of the repo you're working in, for the GitHub widget.

Uses the GitHub CLI (`gh`) that is already logged in on this PC, so Dockly never sees or stores a GitHub token.
"Active repo" = the GitHub repo of your most recently used Claude Code session (or a repo you pick in the widget).
"""
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

REPO_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}/[A-Za-z0-9_.-]{1,100}$")
_REMOTE = re.compile(r"github\.com[:/]+([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+?)(?:\.git)?/?$")
NOWIN = 0x08000000   # CREATE_NO_WINDOW
_cache: dict = {}


def available() -> bool:
    return shutil.which("gh") is not None


def _run(args, cwd=None, timeout=20):
    p = subprocess.run(args, capture_output=True, text=True, timeout=timeout, cwd=cwd, creationflags=NOWIN, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        raise RuntimeError((p.stderr or p.stdout or "failed").strip()[:200])
    return p.stdout


def repo_of(path: str):
    """'owner/name' for a folder whose git remote is on GitHub, else None."""
    if not path or not Path(path).is_dir():
        return None
    try:
        url = _run(["git", "-C", path, "remote", "get-url", "origin"], timeout=5).strip()
    except Exception:
        return None
    m = _REMOTE.search(url)
    return f"{m.group(1)}/{m.group(2)}" if m else None


def _checks(rollup) -> str:
    states = []
    for c in rollup or []:
        s = (c.get("conclusion") or c.get("state") or c.get("status") or "").upper()
        states.append(s)
    if not states:
        return ""
    if any(s in ("FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED") for s in states):
        return "fail"
    if any(s in ("PENDING", "IN_PROGRESS", "QUEUED", "EXPECTED", "WAITING") for s in states):
        return "pending"
    return "pass"


def snapshot(repo: str):
    """{repo, prs:[...], commits:[...], pr_count} (cached 60 s)."""
    if not REPO_RE.match(repo or ""):
        raise ValueError("bad repo")
    hit = _cache.get(repo)
    if hit and time.time() - hit[0] < 60:
        return hit[1]
    prs = json.loads(_run(["gh", "pr", "list", "-R", repo, "--state", "open", "--limit", "30", "--json",
                           "number,title,author,isDraft,reviewDecision,statusCheckRollup,updatedAt"]))
    commits = json.loads(_run(["gh", "api", f"repos/{repo}/commits?per_page=5"]))
    out = {
        "repo": repo,
        "pr_count": len(prs),
        "prs": [{"n": p["number"], "title": p["title"], "by": (p.get("author") or {}).get("login", ""), "draft": bool(p.get("isDraft")),
                 "review": (p.get("reviewDecision") or "").lower(), "checks": _checks(p.get("statusCheckRollup"))} for p in prs[:5]],
        "commits": [{"sha": c["sha"][:7], "msg": (c["commit"]["message"] or "").splitlines()[0] if (c["commit"]["message"] or "").strip() else "",
                     "by": ((c.get("author") or {}).get("login") or c["commit"]["author"]["name"]),
                     "when": c["commit"]["author"]["date"]} for c in commits[:5]],
    }
    _cache[repo] = (time.time(), out)
    return out
