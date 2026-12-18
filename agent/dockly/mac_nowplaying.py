"""macOS media via Music and Spotify scripting, plus optional system Now Playing."""
import asyncio
import base64
import json
import math
import shutil
import subprocess
import tempfile
import time
import urllib.request
from pathlib import Path

from .macos import applescript, javascript, run_native

_SCRIPTS = Path(__file__).with_name("mac_scripts")
_MAX_ART = 4_000_000
_current = None
_task = None
_sample_at = 0.0
_sample_due = 0.0
_native_retry_at = 0.0
_transport_revision = 0
_cover = {"key": None, "bytes": None, "id": 0, "type": "image/jpeg", "retry_at": 0.0}

_PLAYER_IDS = {"Apple Music": "com.apple.Music", "Spotify": "com.spotify.client"}
_SYSTEM_COMMANDS = {"playpause": "togglePlayPause", "prev": "previous", "next": "next", "seek": "seek"}
_APPLE_COMMANDS = {"playpause": "playpause", "prev": "previous track", "next": "next track"}
_SYSTEM_FIELDS = ("title", "artist", "album", "clientBundleIdentifier", "isMusicApp", "playbackRate",
                  "elapsedTime", "duration")


def _number(value):
    return float(value) if isinstance(value, (int, float)) and math.isfinite(value) else 0.0


def _system_info(*fields, raw=False):
    cli = shutil.which("nowplaying-cli")
    if not cli:
        return {}
    try:
        command = ("get-raw",) if raw else ("get", "--json", *fields)
        result = json.loads(run_native(cli, *command, timeout=3))
        return result if isinstance(result, dict) else {}
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired):
        return {}


def _system_player():
    # nowplaying-cli 2.1 may report zero through its formatted elapsedTime getter
    # even when the raw dictionary has a real position on the same track.
    raw = _system_info(raw=True)
    track = {field: raw.get("kMRMediaRemoteNowPlayingInfo" + field[0].upper() + field[1:])
             for field in (*_SYSTEM_FIELDS, "artworkData")}
    if not track["title"]:
        track = _system_info(*_SYSTEM_FIELDS)
    if not track.get("title"):
        return None
    app = track.get("clientBundleIdentifier") or ("com.apple.Music" if track.get("isMusicApp") else "")
    app = next((name for name, bundle in _PLAYER_IDS.items() if app == bundle), app)
    return {
        "title": track["title"], "artist": track.get("artist") or "", "album": track.get("album") or "",
        "app": app, "playing": _number(track.get("playbackRate")) > 0,
        "position": _number(track.get("elapsedTime")), "duration": _number(track.get("duration")),
        "reported_position": track.get("elapsedTime"), "artwork_data": track.get("artworkData"),
        "shuffle": None, "repeat": None, "system": True,
    }


def _native_players():
    try:
        return json.loads(javascript("players.js", timeout=2))
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired):
        return None


def _choose_player(system, native, previous):
    if system:
        same = next((p for p in native if p["title"] == system["title"] and
                     (system["app"] in ("", p["app"]))), None)
        # The system can see streamed tracks that Music's current track cannot describe.
        if same:
            return {**system, **same, "system": True, "native": True}
        if system["playing"] or not any(p["playing"] for p in native):
            return system
    return next((p for p in native if p["playing"]),
                next((p for p in native if previous and p["app"] == previous["app"]), next(iter(native), None)))


def _read_cover(player):
    if player.get("system"):
        encoded = player.get("artwork_data")
        if not encoded:
            cover = _system_info("title", "artist", "artworkData")
            if cover.get("title") == player["title"] and (cover.get("artist") or "") == player["artist"]:
                encoded = cover.get("artworkData")
        if isinstance(encoded, str) and len(encoded) <= 4 * ((_MAX_ART + 2) // 3):
            return base64.b64decode(encoded, validate=True)
    if player["app"] == "Apple Music":
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "artwork"
            result = run_native("/usr/bin/osascript", str(_SCRIPTS / "music_art.applescript"),
                                str(path), player["title"], player["artist"], timeout=2)
            return path.read_bytes() if result == "true" and path.stat().st_size <= _MAX_ART else None
    url = player.get("artworkUrl") or ""
    if url.startswith("https://i.scdn.co/image/"):
        with urllib.request.urlopen(url, timeout=2) as response:
            return response.read(_MAX_ART + 1)
    return None


def _image_type(data):
    if not data or len(data) > _MAX_ART:
        return None
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    return None


async def _refresh_cover(player, key):
    if key != _cover["key"]:
        _cover.update(key=key, bytes=None, retry_at=0.0)
    if _cover["bytes"] or time.monotonic() < _cover["retry_at"]:
        return
    _cover["retry_at"] = time.monotonic() + 20
    try:
        data = await asyncio.to_thread(_read_cover, player)
    except (OSError, RuntimeError, ValueError, subprocess.TimeoutExpired):
        return
    mime = _image_type(data)
    if mime and _cover["key"] == key:
        _cover.update(bytes=data, type=mime, id=_cover["id"] + 1)


_cover_task = None


async def _sample():
    global _current, _sample_at, _sample_due, _cover_task, _native_retry_at
    revision = _transport_revision
    if time.monotonic() >= _native_retry_at:
        native, system = await asyncio.gather(asyncio.to_thread(_native_players), asyncio.to_thread(_system_player))
        if native is None:
            _native_retry_at = time.monotonic() + 15
    else:
        native, system = [], await asyncio.to_thread(_system_player)
    if revision != _transport_revision:
        return
    player = _choose_player(system, native or [], _current)
    now = time.monotonic()
    if player and _current and player.get("system") and not player.get("native") and _track_key(player) == _track_key(_current):
        # MediaRemote may repeat its last published position between updates.
        # Anchor to the last sample until the player actually reports a new one.
        if player.get("reported_position") is None or player["reported_position"] == _current.get("reported_position"):
            player["position"] = _position(_current, now)
    _sample_at = now
    _sample_due = now + (1 if player else 3)
    if not player:
        _current = None
        return
    _current = player
    key = _track_key(player)
    if _cover_task is None or _cover_task.done():
        _cover_task = asyncio.create_task(_refresh_cover(player, key))


def _track_key(track):
    return (track["app"], track["title"], track["artist"], track["album"])


def _position(player, now):
    duration = max(0.0, _number(player["duration"]))
    position = max(0.0, _number(player["position"]))
    if player["playing"]:
        position += max(0.0, now - _sample_at)
    return min(position, duration) if duration else position


async def current():
    global _task
    if (_task is None or _task.done()) and time.monotonic() >= _sample_due:
        _task = asyncio.create_task(_sample())
    if not _current:
        return None
    player = _current
    duration = max(0.0, _number(player["duration"]))
    return {
        **{k: player.get(k) for k in ("app", "title", "artist", "album", "playing", "shuffle", "repeat")},
        "position": round(_position(player, time.monotonic()), 1), "duration": round(duration, 1),
        "can_next": True, "can_prev": True, "can_seek": duration > 0,
        "art": _cover["id"] if _cover["key"] == _track_key(player) and _cover["bytes"] else 0,
    }


def art():
    if _current and _track_key(_current) == _cover["key"]:
        return _cover["bytes"], _cover["type"]
    return None, "image/jpeg"


def _control_system(cmd, arg):
    command = _SYSTEM_COMMANDS.get(cmd)
    cli = shutil.which("nowplaying-cli") if command else None
    if cli:
        try:
            run_native(cli, command, *([str(arg)] if cmd == "seek" else []), timeout=2)
            return True
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            pass
    return False


def _control_player(player, cmd, arg):
    prefer_system = player.get("system") and not player.get("native")
    if prefer_system and _control_system(cmd, arg):
        return True
    bundle = _PLAYER_IDS.get(player["app"])
    if bundle:
        statement = _APPLE_COMMANDS.get(cmd)
        music = player["app"] == "Apple Music"
        if cmd == "seek":
            statement = f"set player position to {arg:.3f}"
        elif cmd == "shuffle":
            setting = "shuffle enabled" if music else "shuffling"
            statement = f"set {setting} to not ({setting})"
        elif cmd == "repeat":
            if music:
                statement = "if song repeat is off then\nset song repeat to all\nelse if song repeat is all then\nset song repeat to one\nelse\nset song repeat to off\nend if"
            else:
                statement = "set repeating to not repeating"
        try:
            if statement:
                return applescript(f'if application id "{bundle}" is not running then return false\n'
                                   f'tell application id "{bundle}"\n{statement}\nend tell\nreturn true') == "true"
        except (OSError, RuntimeError, subprocess.TimeoutExpired):
            pass
    return bool(player.get("system") and not prefer_system and _control_system(cmd, arg))


_control_lock = asyncio.Lock()


async def control(cmd, arg):
    global _sample_due, _transport_revision
    if cmd == "seek":
        if arg is None or not math.isfinite(arg):
            return False
        arg = max(0.0, arg)
    async with _control_lock:
        if not _current:
            return False
        if cmd == "seek":
            duration = _number(_current.get("duration"))
            if duration <= 0:
                return False
            arg = min(arg, duration)
        ok = await asyncio.to_thread(_control_player, _current, cmd, arg)
        if ok:
            _transport_revision += 1
            _sample_due = 0.0
        return ok
