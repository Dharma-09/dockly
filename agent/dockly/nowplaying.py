"""Now Playing + transport controls through Windows' System Media Transport Controls (SMTC) -
the same source as the volume flyout / lock screen media card. Works for Spotify, browsers (YouTube,
YouTube Music), VLC, Apple Music, etc. Needs `pip install winsdk`; on other systems everything here
degrades to "nothing playing" and the caller falls back to media keys.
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
_art = {"track": None, "id": 0, "bytes": None, "type": "image/jpeg"}


async def _session():
    global _mgr
    if _Manager is None:
        return None
    if _mgr is None:
        _mgr = await _Manager.request_async()
    return _mgr.get_current_session()


async def _load_art(props):
    """Fetch the cover once per track (a few tens of KB), keep it in memory, serve it from /api/nowplaying/art."""
    _art["bytes"] = None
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
        _art["bytes"] = data
        _art["type"] = "image/png" if data[:4] == b"\x89PNG" else "image/jpeg"
    except Exception:
        _art["bytes"] = None


async def current():
    """Dict for the phone (title, artist, progress...) or None when nothing is playing."""
    if os.environ.get("DOCKLY_NO_MEDIA"):   # demos / screenshots: pretend nothing is playing
        return None
    try:
        s = await _session()
        if s is None:
            return None
        props = await s.try_get_media_properties_async()
        info = s.get_playback_info()
        tl = s.get_timeline_properties()
        title = props.title or ""
        if not title and not props.artist:
            return None
        track = f"{s.source_app_user_model_id}|{title}|{props.artist}|{props.album_title}"
        if track != _art["track"]:
            _art["track"] = track
            _art["id"] += 1
            await _load_art(props)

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
            "shuffle": None if shuffle is None else bool(shuffle),
            "repeat": None if repeat is None else int(repeat),
            "title": title, "artist": props.artist or "", "album": props.album_title or "",
            "app": (s.source_app_user_model_id or "").replace(".exe", ""),
            "playing": playing, "position": round(position, 1), "duration": round(duration, 1),
            "art": _art["id"] if _art["bytes"] else 0,  # changes per track; 0 = no cover
            "can_next": bool(c.is_next_enabled), "can_prev": bool(c.is_previous_enabled), "can_seek": bool(c.is_playback_position_enabled),
        }
    except Exception:
        return None


def art():
    return _art["bytes"], _art["type"]


async def control(cmd: str, arg: float | None = None) -> bool:
    """next | prev | playpause | seek(arg=seconds). False if the player refuses or there is no session
    (the caller then falls back to a media key press)."""
    try:
        s = await _session()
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
