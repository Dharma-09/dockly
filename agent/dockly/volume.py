"""PC master volume + mute (Windows, via pycaw / Core Audio). Every call degrades to None/False elsewhere.
Called from worker threads, so each call initialises COM for its own thread."""
import platform
import sys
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


@contextmanager
def _endpoint():
    comtypes.CoInitialize()
    try:
        yield AudioUtilities.GetSpeakers().EndpointVolume
    finally:
        comtypes.CoUninitialize()


def get():
    """{"level": 0-100, "muted": bool} or None."""
    if not AVAILABLE:
        return None
    try:
        with _endpoint() as v:
            return {"level": round(v.GetMasterVolumeLevelScalar() * 100), "muted": bool(v.GetMute())}
    except Exception as e:
        global last_error
        last_error = f"{type(e).__name__}: {e}"
        return None


def set_level(percent: float) -> bool:
    if not AVAILABLE:
        return False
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
    try:
        with _endpoint() as v:
            v.SetMute(int(not v.GetMute()) if on is None else int(on), None)
        return True
    except Exception:
        return False
