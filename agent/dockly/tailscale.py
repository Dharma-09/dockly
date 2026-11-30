"""Detect Tailscale so the phone can reach this PC from any network (home, public Wi-Fi, mobile data).

Tailscale gives every device a stable private address (100.x.y.z) and optionally a name (pc.tailnet.ts.net).
Nothing here talks to the internet: we only look at this PC's network interfaces and, if present, the local
`tailscale` command-line tool.
"""
import ipaddress
import json
import os
import shutil
import subprocess
import sys
import time

import psutil

_CGNAT = ipaddress.ip_network("100.64.0.0/10")   # the range Tailscale hands out
_cache = {"t": 0.0, "v": None}


def _cli() -> str | None:
    found = shutil.which("tailscale")
    if found:
        return found
    for base in (os.environ.get("ProgramFiles"), os.environ.get("ProgramFiles(x86)")):
        if base:
            p = os.path.join(base, "Tailscale", "tailscale.exe")
            if os.path.exists(p):
                return p
    return None


def _interface_ip() -> str | None:
    best = None
    for name, addrs in psutil.net_if_addrs().items():
        for a in addrs:
            if a.family.name != "AF_INET":
                continue
            try:
                if ipaddress.ip_address(a.address) in _CGNAT:
                    if "tailscale" in name.lower():
                        return a.address
                    best = best or a.address
            except ValueError:
                pass
    return best


def info(max_age: float = 8.0) -> dict:
    """{installed, connected, ip, name}. Cached for a few seconds (the CLI call is slowish)."""
    now = time.time()
    if _cache["v"] is not None and now - _cache["t"] < max_age:
        return _cache["v"]
    cli = _cli()
    ip = _interface_ip()
    name = None
    if cli:
        try:
            flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
            out = subprocess.run([cli, "status", "--json"], capture_output=True, text=True, timeout=4, creationflags=flags).stdout
            me = (json.loads(out) or {}).get("Self") or {}
            name = (me.get("DNSName") or "").rstrip(".") or None
            ips = [i for i in me.get("TailscaleIPs", []) if "." in i]
            ip = ip or (ips[0] if ips else None)
        except Exception:
            pass
    v = {"installed": bool(cli or ip), "connected": bool(ip), "ip": ip, "name": name}
    _cache.update(t=now, v=v)
    return v
