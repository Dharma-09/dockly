"""Live P&L: polls a JSON URL on the PC (your broker API) and keeps the latest value for the phone.

The API key lives in config.json on the PC and is sent only to the URL you configured. The phone only ever receives the
number, never the URL or the key.

Config (cfg.data["integrations"]["pnl"]):
  enabled, url, auth_header ("Authorization" / "X-API-Key" ...), auth_value, path, path_pct, currency, interval (s)
`path` is a dot path into the JSON: "pnl", "data.account.pnl", "positions.0.pnl".
A `*` sums everything it matches: "positions.*.unrealized_pnl".
"""
import asyncio
import json
import re
import time
import urllib.request
from collections import deque

state = {"value": None, "pct": None, "ts": 0.0, "error": "", "history": deque(maxlen=180)}
_task = {"t": None}


def _num(v):
    """number, or text like '$1,234.50', '(120.5)', '-3.2%' -> float; None if it isn't a number"""
    if isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return float(v)
    if isinstance(v, str):
        t = v.strip()
        neg = t.startswith("(") and t.endswith(")")
        t = re.sub(r"[^0-9eE+\-.]", "", t)
        try:
            n = float(t)
        except ValueError:
            return None
        return -abs(n) if neg else n
    return None


def extract(data, path: str):
    """Value at a dot path; `*` expands lists/objects and the numbers found are summed."""
    nodes = [data]
    for seg in [s for s in (path or "").split(".") if s != ""]:
        nxt = []
        for n in nodes:
            if seg == "*":
                nxt += list(n.values()) if isinstance(n, dict) else list(n) if isinstance(n, list) else []
            elif isinstance(n, dict) and seg in n:
                nxt.append(n[seg])
            elif isinstance(n, list) and seg.lstrip("-").isdigit() and -len(n) <= int(seg) < len(n):
                nxt.append(n[int(seg)])
        nodes = nxt
    nums = [x for x in (_num(n) for n in nodes) if x is not None]
    if not nums:
        raise ValueError(f"no number found at '{path}'")
    return sum(nums)


def fetch_once(conf: dict) -> dict:
    """One blocking request (run it in a thread). Returns {"raw": text, "value", "pct"}; raises on any problem."""
    url = conf.get("url", "")
    if not url.startswith(("http://", "https://")):
        raise ValueError("URL must start with http:// or https://")
    headers = {"Accept": "application/json", "User-Agent": "Dockly"}
    if conf.get("auth_value"):
        headers[conf.get("auth_header") or "Authorization"] = conf["auth_value"]
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=6) as r:
        raw = r.read(2_000_000).decode("utf-8", "replace")
    data = json.loads(raw)
    value = extract(data, conf.get("path", ""))
    pct = None
    if conf.get("path_pct"):
        try:
            pct = extract(data, conf["path_pct"])
        except ValueError:
            pct = None
    return {"raw": raw, "value": value, "pct": pct}


async def _loop(get_conf):
    while True:
        conf = get_conf() or {}
        wait = 5
        if conf.get("enabled") and conf.get("url"):
            wait = max(2, int(conf.get("interval", 5)))
            try:
                res = await asyncio.to_thread(fetch_once, conf)
                state.update(value=res["value"], pct=res["pct"], ts=time.time(), error="")
                state["history"].append(res["value"])
            except Exception as e:
                state["error"] = f"{type(e).__name__}: {e}"[:160]
        else:
            state.update(value=None, pct=None, error="")
            state["history"].clear()
        await asyncio.sleep(wait)


def ensure_started(get_conf):
    """Start the background poller once (called from the running event loop)."""
    t = _task["t"]
    if t is None or t.done():
        _task["t"] = asyncio.get_running_loop().create_task(_loop(get_conf))


def public(conf: dict | None):
    """What the phone gets: numbers + a status, never the URL or key. None when the feature is off."""
    if not conf or not conf.get("enabled"):
        return None
    return {"value": state["value"], "pct": state["pct"], "age": round(time.time() - state["ts"], 1) if state["ts"] else None,
            "error": state["error"], "currency": conf.get("currency", "$"), "history": list(state["history"])[-90:]}
