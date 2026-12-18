"""Now Playing + transport controls through Windows' System Media Transport Controls (SMTC) -
the same source as the volume flyout / lock screen media card. Works for Spotify, browsers (YouTube,
YouTube Music), VLC, Apple Music, etc. Needs `pip install winsdk`; on other systems everything here
degrades to "nothing playing" and the caller falls back to media keys.

Several players can be open at once (Spotify AND YouTube in a browser): players() lists every session so the phone
can show them as a stack you swipe through, and control() can target one of them by its `sid`.
"""
import os
import platform
from datetime import datetime, timezone

try:
    if platform.system() != "Windows":
        raise ImportError
    from winsdk.windows.media.control import GlobalSystemMediaTransportControlsSessionManager as _Manager
    from winsdk.windows.storage.streams import Buffer, DataReader, InputStreamOptions
except Exception:  # not Windows, or winsdk not installed
    _Manager = None

AVAILABLE = _Manager is not None
PLAYING = 4  # GlobalSystemMediaTransportControlsSessionPlaybackStatus.PLAYING

_mgr = None
_arts: dict = {}              # sid -> {"track", "id", "bytes", "type"}: one cover per player
_seq = {"id": 0, "cur": ""}   # cover ids are unique across players (the phone caches by id); cur = sid of the system's current player


def _friendly(app_id: str) -> str:
    """A readable player name for the card: 'SpotifyAB.SpotifyMusic_xxx!Spotify' -> 'Spotify'."""
    a = (app_id or "").replace(".exe", "")
    low = a.lower()
    for key, name in (("spotify", "Spotify"), ("brave", "Brave"), ("chrome", "Chrome"), ("msedge", "Edge"), ("firefox", "Firefox"), ("opera", "Opera"),
                      ("vivaldi", "Vivaldi"), ("vlc", "VLC"), ("applemusic", "Apple Music"), ("itunes", "iTunes")):
        if key in low:
            return name
    return a.split("!")[-1].split("_")[0] or a or "Player"


async def _manager():
    global _mgr
    if _Manager is None:
        return None
    if _mgr is None:
        _mgr = await _Manager.request_async()
    return _mgr


def _keyed(mgr):
    """[(session, sid)]: sid = the app's id, with #2, #3 added when one app has several sessions."""
    seen, out = {}, []
    for s in mgr.get_sessions():
        base = s.source_app_user_model_id or "app"
        seen[base] = seen.get(base, 0) + 1
        out.append((s, base if seen[base] == 1 else f"{base}#{seen[base]}"))
    return out


async def _session(sid=None):
    mgr = await _manager()
    if mgr is None:
        return None
    if sid:
        return next((s for s, k in _keyed(mgr) if k == sid), None)
    return mgr.get_current_session()


async def _load_art(props, entry):
    """Fetch the cover once per track (a few tens of KB), keep it in memory, serve it from /api/nowplaying/art."""
    entry["bytes"] = None
    try:
        ref = props.thumbnail
        if not ref:
            return
        stream = await ref.open_read_async()
        size = int(stream.size)
        if not size or size > 4_000_000:
            return
        buf = Buffer(size)
        await stream.read_async(buf, size, InputStreamOptions.READ_AHEAD)
        arr = bytearray(buf.length)
        DataReader.from_buffer(buf).read_bytes(arr)
        data = bytes(arr)
        entry["bytes"] = data
        entry["type"] = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    except Exception:
        entry["bytes"] = None


async def _describe(s, sid: str, current: bool):
    """Dict for the phone (title, artist, progress...) for ONE session, or None when it has nothing to show."""
    props = await s.try_get_media_properties_async()
    info = s.get_playback_info()
    tl = s.get_timeline_properties()
    title = props.title or ""
    if not title and not props.artist:
        return None
    entry = _arts.setdefault(sid, {"track": None, "id": 0, "bytes": None, "type": "image/jpeg"})
    track = f"{s.source_app_user_model_id}|{title}|{props.artist}|{props.album_title}"
    if track != entry["track"]:
        entry["track"] = track
        _seq["id"] += 1
        entry["id"] = _seq["id"]
        await _load_art(props, entry)

    playing = int(info.playback_status) == PLAYING
    start = tl.start_time.total_seconds()
    duration = max(0.0, tl.end_time.total_seconds() - start)
    position = max(0.0, tl.position.total_seconds() - start)
    if playing and tl.last_updated_time:  # SMTC reports the position at "last_updated"; move it up to now
        lu = tl.last_updated_time
        if lu.tzinfo is None:
            lu = lu.replace(tzinfo=timezone.utc)
        position += max(0.0, (datetime.now(timezone.utc) - lu).total_seconds())
    if duration:
        position = min(position, duration)

    c = info.controls
    shuffle = info.is_shuffle_active  # None when the player has no shuffle
    repeat = info.auto_repeat_mode    # None, or 0 off / 1 track / 2 list
    return {
        "sid": sid, "current": current,
        "shuffle": None if shuffle is None else bool(shuffle),
        "repeat": None if repeat is None else int(repeat),
        "title": title, "artist": props.artist or "", "album": props.album_title or "",
        "app": (s.source_app_user_model_id or "").replace(".exe", ""), "label": _friendly(s.source_app_user_model_id or ""),
        "playing": playing, "position": round(position, 1), "duration": round(duration, 1),
        "art": entry["id"] if entry["bytes"] else 0,  # changes per track; 0 = no cover
        "can_next": bool(c.is_next_enabled), "can_prev": bool(c.is_previous_enabled), "can_seek": bool(c.is_playback_position_enabled),
    }


async def players():
    """Every player that has something to show, the system's current one first: [dict, ...]."""
    if os.environ.get("DOCKLY_NO_MEDIA"):   # demos / screenshots: pretend nothing is playing
        return []
    try:
        mgr = await _manager()
        if mgr is None:
            return []
        cur = mgr.get_current_session()
        cur_id = cur.source_app_user_model_id if cur else None
        out = []
        for s, sid in _keyed(mgr):
            try:
                d = await _describe(s, sid, bool(cur) and s.source_app_user_model_id == cur_id and not any(o["current"] for o in out))
            except Exception:
                d = None
            if d:
                out.append(d)
        out.sort(key=lambda d: (not d["current"], not d["playing"]))   # current first, then the ones that are playing
        if out and not any(d["current"] for d in out):
            out[0]["current"] = True
        _seq["cur"] = next((d["sid"] for d in out if d["current"]), "")
        return out
    except Exception:
        return []


async def pause(sid: str) -> bool:
    """Pause one player (used to keep only one player playing at a time)."""
    try:
        s = await _session(sid)
        return bool(s) and bool(await s.try_pause_async())
    except Exception:
        return False


async def current():
    """The system's current player as a dict, or None when nothing is playing."""
    if os.environ.get("DOCKLY_NO_MEDIA"):
        return None
    try:
        s = await _session()
        if s is None:
            return None
        mgr = await _manager()
        sid = next((k for x, k in _keyed(mgr) if x.source_app_user_model_id == s.source_app_user_model_id), s.source_app_user_model_id or "app")
        d = await _describe(s, sid, True)
        if d:
            _seq["cur"] = sid
        return d
    except Exception:
        return None


def art(sid: str | None = None):
    e = _arts.get(sid or _seq["cur"]) or {}
    return e.get("bytes"), e.get("type", "image/jpeg")


async def control(cmd: str, arg: float | None = None, sid: str | None = None) -> bool:
    """next | prev | playpause | seek(arg=seconds) on the player `sid` (default: the current one). False if the player
    refuses or there is no session (the caller then falls back to a media key press)."""
    try:
        s = await _session(sid)
        if s is None:
            return False
        c = s.get_playback_info().controls
        if cmd == "next" and c.is_next_enabled:
            return bool(await s.try_skip_next_async())
        if cmd == "prev" and c.is_previous_enabled:
            return bool(await s.try_skip_previous_async())
        if cmd == "playpause" and c.is_play_pause_toggle_enabled:
            return bool(await s.try_toggle_play_pause_async())
        if cmd == "shuffle" and c.is_shuffle_enabled:
            return bool(await s.try_change_shuffle_active_async(not bool(s.get_playback_info().is_shuffle_active)))
        if cmd == "repeat" and c.is_repeat_enabled:
            cur = s.get_playback_info().auto_repeat_mode
            nxt = {None: 2, 0: 2, 2: 1, 1: 0}[None if cur is None else int(cur)]  # off -> list -> track -> off
            from winsdk.windows.media import MediaPlaybackAutoRepeatMode as _Mode
            return bool(await s.try_change_auto_repeat_mode_async(_Mode(nxt)))
        if cmd == "seek" and arg is not None and c.is_playback_position_enabled:
            start = s.get_timeline_properties().start_time.total_seconds()
            return bool(await s.try_change_playback_position_async(int((start + float(arg)) * 10_000_000)))
    except Exception:
        pass
    return False


# ---- macOS and Linux use other backends with the same functions (media_mac.py / media_linux.py) ----
_SYSTEM = platform.system()
if _SYSTEM in ("Linux", "Darwin"):
    if _SYSTEM == "Linux":
        from . import media_linux as _backend
    else:
        from . import media_mac as _backend
    AVAILABLE = _backend.available()
    pause = _backend.pause
    if _SYSTEM == "Linux":
        players, current, control, art = _backend.players, _backend.current, _backend.control, _backend.art
    else:
        from . import mac_nowplaying

        _MAC_SYSTEM = "mac-system"

        async def players():
            if os.environ.get("DOCKLY_NO_MEDIA"):
                return []
            native = await _backend.players()
            active = await mac_nowplaying.current()
            if active and active.get("app") not in ("Music", "Apple Music", "Spotify"):
                return [{**active, "sid": _MAC_SYSTEM, "label": active.get("app") or "Now Playing", "current": True},
                        *({**player, "current": False} for player in native)]
            return native or ([{**active, "sid": _MAC_SYSTEM, "current": True}] if active else [])

        async def current():
            active = await players()
            return active[0] if active else None

        async def control(cmd, arg=None, sid=None):
            if sid == _MAC_SYSTEM:
                return await mac_nowplaying.control(cmd, arg)
            if sid:
                return await _backend.control(cmd, arg, sid)
            active = await current()
            if active and active["sid"] == _MAC_SYSTEM:
                return await mac_nowplaying.control(cmd, arg)
            return await _backend.control(cmd, arg, active["sid"] if active else None)

        def art(sid=None):
            return mac_nowplaying.art() if sid == _MAC_SYSTEM else _backend.art(sid)
