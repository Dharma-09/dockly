"""Runs Control Deck actions. The phone only sends an action id; what it does is defined on the PC.

Kinds:
  url     -> open a URL in the default browser          value: "https://..."
  app     -> launch a program                           value: "notepad" / "Spotify" / "code"
  command -> run a command (no shell)                   value: "python C:/scripts/backup.py"
  (url/app/command: a press focuses the window if it is already open; a long-press opens a new one. optional `match`:
   "proc:code" or "title:YouTube" says which window counts as "already open")
  browser -> open a web browser                         value: "default" (this PC's default) | chrome | edge | firefox | brave | opera | vivaldi | safari | arc
  hotkey  -> press a key combo (needs pynput)           value: "ctrl+shift+m"
  media   -> media key (needs pynput)                   value: playpause | next | prev | volup | voldown | mute
  system  -> built-in system action                     value: lock | sleep
"""
import os
import platform
import re
import shlex
import subprocess
import threading
import time
import webbrowser
from urllib.parse import urlparse

from . import browsers, browsertabs, winfocus

OS = platform.system()  # "Windows", "Darwin", "Linux"

if OS == "Darwin":
    from . import macos, volume

try:
    from pynput.keyboard import Controller, Key
    _kb = Controller()
except Exception:  # pynput missing or no display (headless Linux)
    _kb, Key = None, None


# Windows virtual-key codes for the media keys
_WIN_MEDIA_VK = {"playpause": 0xB3, "next": 0xB0, "prev": 0xB1, "stop": 0xB2, "mute": 0xAD, "voldown": 0xAE, "volup": 0xAF}
_key_lock = threading.Lock()


def press_media_key(name: str):
    """Press a media key. On Windows this calls keybd_event directly (works without pynput and for every
    player/browser); elsewhere it uses pynput."""
    if OS == "Windows":
        vk = _WIN_MEDIA_VK.get(name)
        if vk is None:
            raise ValueError(f"unknown media key: {name}")
        import ctypes
        import time
        user32 = ctypes.windll.user32
        KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP = 0x1, 0x2
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY, 0)
        time.sleep(0.03)  # some players ignore a zero-length key press
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0)
        return
    if OS == "Darwin":
        if name in {"volup", "voldown"}:
            volume.step(6 if name == "volup" else -6)
            return
        if name == "mute":
            if not volume.set_mute():
                raise RuntimeError("Could not mute the Mac’s current audio output")
            return
        macos.require_accessibility()
    key = _media_key(name)
    if key is None:
        raise RuntimeError("media keys need pynput (pip install pynput)")
    with _key_lock:
        _kb.tap(key)


def _media_key(name):
    if not Key:
        return None
    return {
        "playpause": Key.media_play_pause, "next": Key.media_next, "prev": Key.media_previous,
        "volup": Key.media_volume_up, "voldown": Key.media_volume_down, "mute": Key.media_volume_mute,
    }.get(name)


def _parse_key(token):
    token = token.strip().lower()
    if Key and hasattr(Key, token):
        return getattr(Key, token)
    aliases = {"win": "cmd", "super": "cmd", "control": "ctrl", "option": "alt", "return": "enter"}
    if Key and token in aliases:
        return getattr(Key, aliases[token])
    return token  # normal character


def _hotkey(combo):
    if not _kb:
        raise RuntimeError("pynput not available - install it with: pip install pynput")
    if OS == "Darwin":
        macos.require_accessibility()
    keys = [_parse_key(k) for k in combo.split("+")]
    with _key_lock:
        with _kb.pressed(*keys):
            pass


def _launch_app(value):
    if OS == "Windows":
        v = value.strip()
        # paths, .lnk shortcuts, protocol links (spotify:), shell:AppsFolder\... -> ShellExecute directly: instant.
        # (the old `cmd /c start` spawned a console host first, which added a noticeable delay on every tap)
        if re.search(r"[\/]", v) or v.endswith(":") or v.lower().startswith("shell:"):
            os.startfile(v)
        else:
            subprocess.Popen(["cmd", "/c", "start", "", v], creationflags=0x08000000)  # PATH lookups like "code"; no console window
    else:
        argv = ["xdg-open", value] if re.match(r"^[a-z][a-z\d+.-]*:", value, re.I) else shlex.split(value)
        subprocess.Popen(argv, start_new_session=True)


# ---- Playlists (the "Playlists" button of the media cards) ------------------------------------------------------------
# The phone sends a LINK, not a command, so only a strict allow-list of Spotify / YouTube playlist links is ever opened.
_SP_ID = r"[A-Za-z0-9]{10,32}"
_SPOTIFY_URI = re.compile(rf"^spotify:(playlist|album|artist|show|track):({_SP_ID})$")
_SPOTIFY_WEB = re.compile(rf"^https://open\.spotify\.com/(?:intl-[a-z]{{2}}/)?(playlist|album|artist|show|track)/({_SP_ID})(?:\?[A-Za-z0-9_=&%.-]*)?$")
_YOUTUBE = re.compile(r"^https://(?:www\.|music\.|m\.)?youtube\.com/(?:playlist|watch)\?[A-Za-z0-9_=&%.-]*list=[A-Za-z0-9_-]{10,64}[A-Za-z0-9_=&%.-]*$")


def playlist_target(link: str) -> tuple[str, str]:
    """('spotify' | 'youtube', what to open) for an allowed playlist link, else ValueError."""
    link = (link or "").strip()
    if not link or len(link) > 300 or any(c in link for c in " \t\r\n\"'<>`\\"):
        raise ValueError("not a playlist link")
    m = _SPOTIFY_URI.match(link) or _SPOTIFY_WEB.match(link)
    if m:
        kind, ident = m.group(1), m.group(2)
        # ":play" makes the Spotify desktop app start playing instead of only showing the page
        return "spotify", f"spotify:{kind}:{ident}" + (":play" if kind in ("playlist", "album", "track") else "")
    if _YOUTUBE.match(link):
        return "youtube", link
    raise ValueError("only Spotify and YouTube playlist links can be opened")


def open_playlist(link: str) -> str:
    service, target = playlist_target(link)
    if OS == "Windows":
        os.startfile(target)           # spotify: -> the desktop app, https -> the default browser
    elif OS == "Darwin":
        subprocess.Popen(["open", target])
    else:
        subprocess.Popen(["xdg-open", target], start_new_session=True)
    return service


def _open_url(url: str, new: bool):
    if OS == "Windows":
        os.startfile(url)              # straight to the default browser (webbrowser.open can be slow to pick one)
    else:
        (webbrowser.open_new_tab if new else webbrowser.open)(url)


# ---- Sleep ---------------------------------------------------------------------------------------------------------
# Putting the PC to sleep from a phone tap has two traps:
#   1. The tap's own HTTP request is still open when Windows suspends, and the phone re-sends it when it reconnects, so
#      the PC would fall asleep AGAIN right after you wake it. We answer first, sleep 1.5 s later, and ignore any further
#      sleep request for 45 s (the clock keeps counting while the PC sleeps, so this also covers the wake-up).
#   2. forceCritical=True makes Windows suspend without letting apps prepare, which looks like a crash. We ask politely.
_sleep_lock = threading.Lock()
_sleep_at = float("-inf")
_sleep_clock = time.monotonic if OS == "Darwin" else time.time


def _suspend_now():
    global _sleep_at
    time.sleep(1.5)                                         # let the reply reach the phone, keys settle
    try:
        if OS == "Windows":
            import ctypes
            from ctypes import wintypes
            dll = ctypes.WinDLL("powrprof", use_last_error=True)
            dll.SetSuspendState.argtypes = [wintypes.BOOLEAN, wintypes.BOOLEAN, wintypes.BOOLEAN]
            dll.SetSuspendState.restype = wintypes.BOOLEAN
            # hibernate=False (sleep, not hibernate), forceCritical=False, disableWakeEvent=False
            if not dll.SetSuspendState(False, False, False):
                print("sleep failed, Windows error", ctypes.get_last_error(), flush=True)
        elif OS == "Darwin":
            macos.run_native("/usr/bin/pmset", "sleepnow", timeout=15)
        else:
            subprocess.run(["systemctl", "suspend"], check=False)
    except Exception as e:
        print("sleep failed:", e, flush=True)
    finally:
        _sleep_at = _sleep_clock()


def _sleep_pc():
    global _sleep_at
    with _sleep_lock:
        now = _sleep_clock()
        if now - _sleep_at < 45:
            return                                          # double tap, or a request replayed after waking: ignore
        _sleep_at = now
    threading.Thread(target=_suspend_now, name="dockly-sleep", daemon=True).start()


def _system(value):
    if value == "lock":
        if OS == "Windows":
            # Call the API directly. `rundll32 user32.dll,LockWorkStation` exits 0 but silently does
            # nothing when the agent isn't started from a normal interactive shell.
            import ctypes
            if not ctypes.windll.user32.LockWorkStation():
                raise RuntimeError(f"LockWorkStation failed (error {ctypes.GetLastError()})")
        elif OS == "Darwin":
            _hotkey("ctrl+cmd+q")
        else:
            subprocess.Popen(["loginctl", "lock-session"])
    elif value == "sleep":
        _sleep_pc()
    else:
        raise ValueError(f"unknown system action: {value}")


def _split_command(value):
    """Split a command line into argv. On Windows shlex(posix=False) keeps the quote characters
    ('"C:/Program Files/x.exe"' -> with quotes), which breaks the program path, so strip them."""
    parts = shlex.split(value, posix=(OS != "Windows"))
    if OS == "Windows":
        parts = [p[1:-1] if len(p) >= 2 and p[0] == p[-1] and p[0] in "\"'" else p for p in parts]
    if not parts:
        raise ValueError("command is empty")
    return parts


# long-press = "open another one": apps whose plain launch would just focus the old window get a "new window" flag
_NEW_WINDOW = {"code": "code -n", "wt": "wt -w -1", "chrome": "chrome --new-window", "msedge": "msedge --new-window", "brave": "brave --new-window"}


def focus_target(action: dict) -> str:
    """What window to look for before launching: the action's own `match` ("proc:code" / "title:YouTube" / plain title text),
    else a guess from the value (app name / website name). "" = no guess, always launch."""
    m = (action.get("match") or "").strip()
    if m:
        return m
    kind, v = action.get("kind"), (action.get("value") or "").strip()
    if kind == "app" and v:
        if v.lower().startswith("shell:appsfolder"):                       # Store app: ...\TradingView.Desktop_xxx!App
            name = v.split("\\")[-1].split("_")[0].split("!")[0].split(".")[0]
        elif v.endswith(":") and "\\" not in v:                              # protocol link: spotify: notion: slack:
            name = v[:-1]
        else:                                                              # program name or a .lnk/.exe path
            name = re.split(r"[\\/]", v.split(" ")[0] if " " in v and not re.search(r"[\\/]", v) else v)[-1].rsplit(".", 1)[0]
        return f"proc:{name.lower()}" if name else ""
    if kind == "url":
        host = (urlparse(v).hostname or "").split(".")
        label = host[-2] if len(host) >= 2 else ""
        return f"title:{label}" if len(label) >= 4 else ""                  # "x.com" is too short to match titles safely
    return ""


def run_action(action: dict, new: bool = False) -> str:
    """Run one action. Plain press: if the app/site is already open, bring ITS window forward instead of launching another
    (returns "focused"). new=True (long-press): always open a new window/tab. Returns what happened."""
    kind, value = action.get("kind"), action.get("value", "")
    if kind == "whatsapp":
        if OS == "Darwin":
            try:
                if value:
                    macos.run_native("/usr/bin/open", "-b", "net.whatsapp.WhatsApp", "--", f"whatsapp://send?phone={value}")
                else:
                    macos.launch_app("net.whatsapp.WhatsApp", False)
                return "launched"
            except (OSError, RuntimeError):
                pass
        kind, value = "url", f"https://wa.me/{value}" if value else "https://web.whatsapp.com/"
    if OS == "Darwin" and kind in ("app", "url", "command") and not new and action.get("match"):
        if macos.focus(action["match"]):
            return "focused"
    if kind == "url" and not new and winfocus.AVAILABLE:
        # a website: switch to the tab that already has it open (any browser window), else fall through and open a new tab
        if browsertabs.focus_site(value, action.get("match", "")):
            return "focused"
    elif kind in ("app", "command") and not new and winfocus.AVAILABLE:
        target = focus_target(action)
        if target and winfocus.focus(target):
            return "focused"
    elif kind == "browser":
        key = browsers.resolve(value)                     # "default" -> this PC's default browser
        if key is None and value.strip().lower() not in ("", "default"):
            raise ValueError(f"unknown browser: {value}")
        if not new and winfocus.AVAILABLE and key and winfocus.focus("proc:" + browsers.proc_of(key)):
            return "focused"
        browsers.launch(key, new)
        return "launched"
    if kind == "url":
        if not value.startswith(("http://", "https://")):
            raise ValueError("url must start with http:// or https://")
        if OS == "Darwin":
            return macos.open_url(value, new)
        _open_url(value, new)
    elif kind == "app":
        if OS == "Darwin":
            macos.launch_app(value.strip(), new)
        else:
            _launch_app(_NEW_WINDOW.get(value.strip().lower(), value) if new else value)
    elif kind == "command":
        subprocess.Popen(_split_command(_NEW_WINDOW.get(value.strip().lower(), value) if new else value))
    elif kind == "hotkey":
        _hotkey(value)
    elif kind == "media":
        press_media_key(value)
    elif kind == "system":
        _system(value)
    else:
        raise ValueError(f"unknown action kind: {kind}")
    return "launched"
