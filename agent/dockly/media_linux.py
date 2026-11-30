"""Now Playing + controls on Linux through MPRIS (the standard media-player protocol), using the `playerctl` command.

Install it with your package manager (`sudo apt install playerctl`, `sudo dnf install playerctl`, `sudo pacman -S playerctl`).
Spotify, VLC, Firefox / Chrome (YouTube), mpv with mpris, Rhythmbox and most other players show up. Same API as the Windows
backend in nowplaying.py: players(), pause(sid), control(cmd, arg, sid), art(sid). Everything degrades to "nothing playing".
"""
import asyncio
import os
import shutil
import subprocess
from pathlib import Path
from urllib.parse import unquote, urlparse

_FMT = "{{status}}\t{{title}}\t{{artist}}\t{{album}}\t{{position}}\t{{mpris:length}}\t{{mpris:artUrl}}"
_arts: dict = {}                 # sid -> {"url", "id", "bytes", "type"}
_seq = {"id": 0, "cur": ""}
_FRIENDLY = (("spotify", "Spotify"), ("firefox", "Firefox"), ("chrom", "Chrome"), ("brave", "Brave"), ("edge", "Edge"), ("vlc", "VLC"),
             ("rhythmbox", "Rhythmbox"), ("mpv", "mpv"), ("clementine", "Clementine"), ("strawberry", "Strawberry"), ("lollypop", "Lollypop"))


def available() -> bool:
    return shutil.which("playerctl") is not None


def _run(args: list[str], timeout: float = 2.0):
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        return r.stdout if r.returncode == 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


def _label(name: str) -> str:
    low = name.lower()
    return next((v for k, v in _FRIENDLY if k in low), name.split(".")[0] or name)


def _load_art(sid: str, url: str, entry: dict) -> None:
    """Local cover files only (file://): nothing is fetched from the internet."""
    entry["bytes"] = None
    try:
        if url.startswith("file://"):
            p = Path(unquote(urlparse(url).path))
            if os.name == "nt" and str(p).startswith("\\"):
                p = Path(str(p).lstrip("\\"))
            if p.is_file() and p.stat().st_size < 4_000_000:
                data = p.read_bytes()
                entry["bytes"] = data
                entry["type"] = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    except OSError:
        entry["bytes"] = None


def _players_sync() -> list[dict]:
    names = [n.strip() for n in (_run(["playerctl", "-l"]) or "").splitlines() if n.strip()]
    out = []
    for name in names:
        line = _run(["playerctl", "-p", name, "metadata", "--format", _FMT])
        if not line:
            continue
        status, title, artist, album, pos, length, art_url = (line.rstrip("\n").split("\t") + [""] * 7)[:7]
        if not title and not artist:
            continue
        entry = _arts.setdefault(name, {"url": None, "id": 0, "bytes": None, "type": "image/jpeg"})
        if art_url != entry["url"]:
            entry["url"] = art_url
            _seq["id"] += 1
            entry["id"] = _seq["id"]
            _load_art(name, art_url, entry)
        shuffle = (_run(["playerctl", "-p", name, "shuffle"]) or "").strip()
        loop = (_run(["playerctl", "-p", name, "loop"]) or "").strip()
        try:
            position, duration = float(pos or 0) / 1e6, float(length or 0) / 1e6
        except ValueError:
            position, duration = 0.0, 0.0
        out.append({
            "sid": name, "current": False,
            "shuffle": {"On": True, "Off": False}.get(shuffle),
            "repeat": {"None": 0, "Track": 1, "Playlist": 2}.get(loop),
            "title": title, "artist": artist, "album": album, "app": name.split(".")[0], "label": _label(name),
            "playing": status == "Playing", "position": round(position, 1), "duration": round(duration, 1),
            "art": entry["id"] if entry["bytes"] else 0,
            "can_next": True, "can_prev": True, "can_seek": duration > 0,
        })
    out.sort(key=lambda d: not d["playing"])
    if out:
        out[0]["current"] = True
        _seq["cur"] = out[0]["sid"]
    return out


async def players() -> list[dict]:
    if os.environ.get("DOCKLY_NO_MEDIA") or not available():
        return []
    try:
        return await asyncio.to_thread(_players_sync)
    except Exception:
        return []


async def current():
    p = await players()
    return p[0] if p else None


def art(sid: str | None = None):
    e = _arts.get(sid or _seq["cur"]) or {}
    return e.get("bytes"), e.get("type", "image/jpeg")


async def pause(sid: str) -> bool:
    return await asyncio.to_thread(lambda: _run(["playerctl", "-p", sid, "pause"]) is not None) if available() and sid else False


async def control(cmd: str, arg: float | None = None, sid: str | None = None) -> bool:
    """playpause | next | prev | seek(seconds) | shuffle | repeat on the player `sid` (default: the first one)."""
    if not available():
        return False
    base = ["playerctl"] + (["-p", sid] if sid else [])
    try:
        if cmd == "playpause":
            args = base + ["play-pause"]
        elif cmd == "next":
            args = base + ["next"]
        elif cmd == "prev":
            args = base + ["previous"]
        elif cmd == "seek" and arg is not None:
            args = base + ["position", str(float(arg))]
        elif cmd == "shuffle":
            args = base + ["shuffle", "Toggle"]
        elif cmd == "repeat":
            cur = (await asyncio.to_thread(_run, base + ["loop"]) or "").strip()
            args = base + ["loop", {"None": "Playlist", "Playlist": "Track", "Track": "None"}.get(cur, "Playlist")]
        else:
            return False
        return await asyncio.to_thread(lambda: _run(args) is not None)
    except Exception:
        return False
