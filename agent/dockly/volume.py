"""PC master volume + mute (Windows, via pycaw / Core Audio). Every call degrades to None/False elsewhere.
Called from worker threads, so each call initialises COM for its own thread."""
import platform
import sys
import time
from contextlib import contextmanager

try:
    if platform.system() != "Windows":
        raise ImportError
    # comtypes defaults to a single-threaded COM apartment for the main thread. winsdk (Now Playing) needs the
    # multithreaded one: with an STA main thread its async calls never complete and the whole stream freezes.
    # Must be set BEFORE comtypes is imported.
    sys.coinit_flags = 0  # COINIT_MULTITHREADED
    import comtypes
    from pycaw.pycaw import AudioUtilities
except Exception:  # not Windows / pycaw missing
    comtypes = None

AVAILABLE = comtypes is not None
last_error = ""   # last failure, for debugging (shown by /api/status)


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
    if not AVAILABLE:
        return None
    if time.monotonic() - _cache["t"] < 1.0 and _cache["v"] is not None:
        return _cache["v"]
    try:
        with _endpoint() as v:
            _cache["v"] = {"level": round(v.GetMasterVolumeLevelScalar() * 100), "muted": bool(v.GetMute())}
            _cache["t"] = time.monotonic()
            return _cache["v"]
    except Exception as e:
        global last_error
        last_error = f"{type(e).__name__}: {e}"
        return None


def set_level(percent: float) -> bool:
    if not AVAILABLE:
        return False
    _cache["t"] = 0.0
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
    try:
        with _endpoint() as v:
            v.SetMute(int(not v.GetMute()) if on is None else int(on), None)
        return True
    except Exception:
        return False
