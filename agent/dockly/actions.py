"""Runs Control Deck actions. The phone only sends an action id; what it does is defined on the PC.

Kinds:
  url     -> open a URL in the default browser          value: "https://..."
  app     -> launch a program                           value: "notepad" / "Spotify" / "code"
  command -> run a command (no shell)                   value: "python C:/scripts/backup.py"
  hotkey  -> press a key combo (needs pynput)           value: "ctrl+shift+m"
  media   -> media key (needs pynput)                   value: playpause | next | prev | volup | voldown | mute
  system  -> built-in system action                     value: lock | sleep
"""
import platform
import shlex
import subprocess
import webbrowser

OS = platform.system()  # "Windows", "Darwin", "Linux"

try:
    from pynput.keyboard import Controller, Key
    _kb = Controller()
except Exception:  # pynput missing or no display (headless Linux)
    _kb, Key = None, None


# Windows virtual-key codes for the media keys
_WIN_MEDIA_VK = {"playpause": 0xB3, "next": 0xB0, "prev": 0xB1, "stop": 0xB2, "mute": 0xAD, "voldown": 0xAE, "volup": 0xAF}


def press_media_key(name: str):
    """Press a media key. On Windows this calls keybd_event directly (works without pynput and for every
    player/browser); elsewhere it uses pynput."""
    if OS == "Windows":
        vk = _WIN_MEDIA_VK.get(name)
        if vk is None:
            raise ValueError(f"unknown media key: {name}")
        import ctypes, time
        user32 = ctypes.windll.user32
        KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP = 0x1, 0x2
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY, 0)
        time.sleep(0.03)  # some players ignore a zero-length key press
        user32.keybd_event(vk, 0, KEYEVENTF_EXTENDEDKEY | KEYEVENTF_KEYUP, 0)
        return
    key = _media_key(name)
    if key is None:
        raise RuntimeError("media keys need pynput (pip install pynput)")
    _kb.press(key)
    _kb.release(key)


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
    keys = [_parse_key(k) for k in combo.split("+")]
    for k in keys:
        _kb.press(k)
    for k in reversed(keys):
        _kb.release(k)


def _launch_app(value):
    if OS == "Windows":
        subprocess.Popen(["cmd", "/c", "start", "", value], creationflags=0x08000000)  # no console window
    elif OS == "Darwin":
        subprocess.Popen(["open", "-a", value])
    else:
        subprocess.Popen(shlex.split(value), start_new_session=True)


def _system(value):
    if value == "lock":
        if OS == "Windows":
            # Call the API directly. `rundll32 user32.dll,LockWorkStation` exits 0 but silently does
            # nothing when the agent isn't started from a normal interactive shell.
            import ctypes
            if not ctypes.windll.user32.LockWorkStation():
                raise RuntimeError(f"LockWorkStation failed (error {ctypes.GetLastError()})")
        elif OS == "Darwin":
            subprocess.Popen(["pmset", "displaysleepnow"])
        else:
            subprocess.Popen(["loginctl", "lock-session"])
    elif value == "sleep":
        if OS == "Windows":
            import ctypes
            # SetSuspendState(hibernate=False, forceCritical=True, disableWakeEvent=False)
            if not ctypes.windll.powrprof.SetSuspendState(False, True, False):
                raise RuntimeError(f"SetSuspendState failed (error {ctypes.GetLastError()})")
        elif OS == "Darwin":
            subprocess.Popen(["pmset", "sleepnow"])
        else:
            subprocess.Popen(["systemctl", "suspend"])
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


def run_action(action: dict):
    kind, value = action.get("kind"), action.get("value", "")
    if kind == "url":
        if not value.startswith(("http://", "https://")):
            raise ValueError("url must start with http:// or https://")
        webbrowser.open(value)
    elif kind == "app":
        _launch_app(value)
    elif kind == "command":
        subprocess.Popen(_split_command(value))
    elif kind == "hotkey":
        _hotkey(value)
    elif kind == "media":
        press_media_key(value)
    elif kind == "system":
        _system(value)
    else:
        raise ValueError(f"unknown action kind: {kind}")
