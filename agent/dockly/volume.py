"""Master volume and mute on Windows and macOS."""
import platform
import re
import shutil
import subprocess
import sys
import time
import threading
from contextlib import contextmanager

OS = platform.system()

try:
    if OS != "Windows":
        raise ImportError
    # comtypes defaults to a single-threaded COM apartment for the main thread. winsdk (Now Playing) needs the
    # multithreaded one: with an STA main thread its async calls never complete and the whole stream freezes.
    # Must be set BEFORE comtypes is imported.
    sys.coinit_flags = 0  # COINIT_MULTITHREADED
    import comtypes
    from pycaw.pycaw import AudioUtilities
except Exception:  # not Windows / pycaw missing
    comtypes = None

_SYSTEM = platform.system()
AVAILABLE = comtypes is not None
if OS == "Darwin":
    from .macos import applescript
last_error = ""   # last failure, for debugging (shown by /api/status)
_lock = threading.Lock()


# ---- macOS (osascript) and Linux (wpctl / pactl / amixer): small command-line backends ----
def _sh(args, timeout=2.0):
    try:
        r = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
        return r.stdout if r.returncode == 0 else None
    except (OSError, subprocess.SubprocessError):
        return None


def _linux_tool():
    for tool in ("wpctl", "pactl", "amixer"):
        if shutil.which(tool):
            return tool
    return None


def _cli_get():
    if _SYSTEM == "Darwin":
        out = _sh(["osascript", "-e", "set v to get volume settings\nreturn (output volume of v as string) & \"|\" & (output muted of v as string)"])
        if out:
            lvl, _, muted = out.strip().partition("|")
            return {"level": int(float(lvl)), "muted": muted.strip().lower() == "true"} if lvl.replace(".", "").isdigit() else None
        return None
    tool = _linux_tool()
    if tool == "wpctl":
        out = _sh(["wpctl", "get-volume", "@DEFAULT_AUDIO_SINK@"])        # "Volume: 0.50" or "Volume: 0.50 [MUTED]"
        m = re.search(r"([0-9.]+)", out or "")
        return {"level": round(float(m.group(1)) * 100), "muted": "[MUTED]" in (out or "")} if m else None
    if tool == "pactl":
        vol, mute = _sh(["pactl", "get-sink-volume", "@DEFAULT_SINK@"]), _sh(["pactl", "get-sink-mute", "@DEFAULT_SINK@"])
        m = re.search(r"(\d+)%", vol or "")
        return {"level": int(m.group(1)), "muted": "yes" in (mute or "")} if m else None
    if tool == "amixer":
        out = _sh(["amixer", "sget", "Master"])
        m = re.search(r"\[(\d+)%\]", out or "")
        return {"level": int(m.group(1)), "muted": "[off]" in (out or "")} if m else None
    return None


def _cli_set(level=None, mute=None) -> bool:
    """level 0-100 and / or mute (True / False / None = toggle when level is None)."""
    if _SYSTEM == "Darwin":
        parts = []
        if level is not None:
            parts.append(f"set volume output volume {int(level)}")
        if mute is not None:
            parts.append(f"set volume output muted {'true' if mute else 'false'}")
        return _sh(["osascript", "-e", "\n".join(parts)]) is not None if parts else False
    tool = _linux_tool()
    ok = True
    if tool == "wpctl":
        if level is not None:
            ok &= _sh(["wpctl", "set-volume", "@DEFAULT_AUDIO_SINK@", f"{level / 100:.2f}"]) is not None
        if mute is not None:
            ok &= _sh(["wpctl", "set-mute", "@DEFAULT_AUDIO_SINK@", "1" if mute else "0"]) is not None
    elif tool == "pactl":
        if level is not None:
            ok &= _sh(["pactl", "set-sink-volume", "@DEFAULT_SINK@", f"{int(level)}%"]) is not None
        if mute is not None:
            ok &= _sh(["pactl", "set-sink-mute", "@DEFAULT_SINK@", "1" if mute else "0"]) is not None
    elif tool == "amixer":
        if level is not None:
            ok &= _sh(["amixer", "sset", "Master", f"{int(level)}%"]) is not None
        if mute is not None:
            ok &= _sh(["amixer", "sset", "Master", "mute" if mute else "unmute"]) is not None
    else:
        return False
    return ok


if _SYSTEM in ("Darwin", "Linux"):
    AVAILABLE = _SYSTEM == "Darwin" and shutil.which("osascript") is not None or _SYSTEM == "Linux" and _linux_tool() is not None


_ep = {"v": None}


@contextmanager
def _endpoint():
    """The speakers' volume interface. Opening the audio device costs ~40 ms of CPU, so it is opened once and reused (the
    multithreaded COM apartment is kept alive by the main thread, so any worker thread may call it). If a call fails, e.g. the
    default speakers changed, it is dropped and opened again next time."""
    comtypes.CoInitialize()
    try:
        if _ep["v"] is None:
            _ep["v"] = AudioUtilities.GetSpeakers().EndpointVolume
        yield _ep["v"]
    except Exception:
        _ep["v"] = None
        raise
    finally:
        comtypes.CoUninitialize()


_cache = {"t": 0.0, "v": None}


def get():
    """{"level": 0-100, "muted": bool} or None. Opening the audio device costs real CPU, so a reading is reused for 1 s
    (our own changes clear it, so the phone still sees them at once)."""
    global last_error
    if not AVAILABLE:
        return None
    if time.monotonic() - _cache["t"] < 1.0 and _cache["v"] is not None:
        return _cache["v"]
    if _SYSTEM != "Windows":
        _cache["v"], _cache["t"] = _cli_get(), time.monotonic()
        return _cache["v"]
    try:
        with _endpoint() as v:
            _cache["v"] = {"level": round(v.GetMasterVolumeLevelScalar() * 100), "muted": bool(v.GetMute())}
            _cache["t"] = time.monotonic()
            last_error = ""
            return _cache["v"]
    except Exception as e:
        last_error = f"{type(e).__name__}: {e}"
        return None


def set_level(percent: float) -> bool:
    if not AVAILABLE:
        return False
    _cache["t"] = 0.0
    if _SYSTEM != "Windows":
        with _lock:
            cur = _cli_get() or {}
            return _cli_set(level=max(0, min(100, percent)), mute=False if (percent > 0 and cur.get("muted")) else None)
    try:
        with _endpoint() as v:
            v.SetMasterVolumeLevelScalar(max(0.0, min(1.0, float(percent) / 100)), None)
            if percent > 0 and v.GetMute():  # moving the slider up should un-mute, like Windows does
                v.SetMute(0, None)
        return True
    except Exception:
        return False


def set_mute(on: bool | None = None) -> bool:
    """on=None toggles."""
    if not AVAILABLE:
        return False
    _cache["t"] = 0.0
    if _SYSTEM != "Windows":
        with _lock:
            if on is None:
                on = not bool((_cli_get() or {}).get("muted"))
            return _cli_set(mute=bool(on))
    try:
        with _endpoint() as v:
            v.SetMute(int(not v.GetMute()) if on is None else int(on), None)
        return True
    except Exception:
        return False


def step(amount: int):
    """Adjust macOS output volume by one keyboard step, including on repeated taps."""
    with _lock:
        _cache["t"] = 0.0
        applescript(f"set levelNow to (output volume of (get volume settings)) + ({amount})\n"
                    "if levelNow > 100 then set levelNow to 100\n"
                    "if levelNow < 0 then set levelNow to 0\n"
                    "set volume output volume levelNow without output muted")
