"""The Browser button: opens (or jumps to) a web browser on this PC.

Its value is "default" (follow this PC's default browser, and show ITS logo) or a browser key from BROWSERS
(the user picked one in Settings). The agent turns that into the real browser, so the phone only ever sees a
logo + name, never a path or command.
"""
import os
import platform
import plistlib
import shutil
import subprocess
import time

OS = platform.system()  # "Windows", "Darwin", "Linux"

# key -> label, Windows process / `start` name, macOS app name, Linux command, flag that makes it open a new window
BROWSERS = {
    "chrome":  {"label": "Chrome",   "proc": "chrome",  "win": "chrome",  "mac": "Google Chrome",     "linux": ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"], "new": "--new-window"},
    "edge":    {"label": "Edge",     "proc": "msedge",  "win": "msedge",  "mac": "Microsoft Edge",    "linux": ["microsoft-edge", "microsoft-edge-stable"], "new": "--new-window"},
    "firefox": {"label": "Firefox",  "proc": "firefox", "win": "firefox", "mac": "Firefox",           "linux": ["firefox"], "new": "-new-window"},
    "brave":   {"label": "Brave",    "proc": "brave",   "win": "brave",   "mac": "Brave Browser",     "linux": ["brave-browser", "brave"], "new": "--new-window"},
    "opera":   {"label": "Opera",    "proc": "opera",   "win": "opera",   "mac": "Opera",             "linux": ["opera"], "new": "--new-window"},
    "vivaldi": {"label": "Vivaldi",  "proc": "vivaldi", "win": "vivaldi", "mac": "Vivaldi",           "linux": ["vivaldi", "vivaldi-stable"], "new": "--new-window"},
    "safari":  {"label": "Safari",   "proc": "safari",  "win": "",        "mac": "Safari",            "linux": [], "new": ""},
    "arc":     {"label": "Arc",      "proc": "arc",     "win": "",        "mac": "Arc",               "linux": [], "new": ""},
}

# how each OS names the default browser -> our key (matched on the start of the name, lower case)
_WIN_PROGID = (("chromehtml", "chrome"), ("msedgehtm", "edge"), ("firefoxurl", "firefox"), ("bravehtml", "brave"),
               ("operastable", "opera"), ("operagx", "opera"), ("opera", "opera"), ("vivaldihtm", "vivaldi"))
_MAC_BUNDLE = {"com.google.chrome": "chrome", "com.microsoft.edgemac": "edge", "org.mozilla.firefox": "firefox",
               "com.brave.browser": "brave", "com.operasoftware.opera": "opera", "com.vivaldi.vivaldi": "vivaldi",
               "com.apple.safari": "safari", "company.thebrowser.browser": "arc"}
_LINUX_DESKTOP = (("google-chrome", "chrome"), ("chromium", "chrome"), ("microsoft-edge", "edge"), ("firefox", "firefox"),
                  ("brave", "brave"), ("opera", "opera"), ("vivaldi", "vivaldi"))


_cache = {"at": 0.0, "key": None}


def default_key() -> str | None:
    """The key of this PC's default web browser, or None if it can't be told (or isn't one we know).
    Looked up at most every 30 s: the phone asks for its layout often, and Linux runs a program to find out."""
    if time.monotonic() - _cache["at"] > 30 or not _cache["at"]:
        _cache["key"], _cache["at"] = _detect_default(), time.monotonic()
    return _cache["key"]


def _detect_default() -> str | None:
    try:
        if OS == "Windows":
            import winreg
            path = r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice"
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, path) as k:
                prog = str(winreg.QueryValueEx(k, "ProgId")[0]).lower()
            return next((key for pre, key in _WIN_PROGID if prog.startswith(pre)), None)
        if OS == "Darwin":
            plist = os.path.expanduser("~/Library/Preferences/com.apple.LaunchServices/com.apple.launchservices.secure.plist")
            if not os.path.exists(plist):
                return "safari"                      # never changed -> Safari
            with open(plist, "rb") as f:
                for h in plistlib.load(f).get("LSHandlers", []):
                    if h.get("LSHandlerURLScheme") == "https":
                        return _MAC_BUNDLE.get(str(h.get("LSHandlerRoleAll", "")).lower())
            return "safari"
        out = subprocess.run(["xdg-settings", "get", "default-web-browser"], capture_output=True, text=True, timeout=3).stdout.strip().lower()
        return next((key for pre, key in _LINUX_DESKTOP if out.startswith(pre)), None)
    except Exception:
        return None


def _installed(key: str) -> bool:
    b = BROWSERS[key]
    if OS == "Windows":
        if not b["win"]:
            return False
        import winreg
        for root in (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER):
            try:
                winreg.CloseKey(winreg.OpenKey(root, rf"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\{b['win']}.exe"))
                return True
            except OSError:
                pass
        return False
    if OS == "Darwin":
        return any(os.path.isdir(os.path.join(d, b["mac"] + ".app")) for d in ("/Applications", os.path.expanduser("~/Applications")))
    return any(shutil.which(c) for c in b["linux"])


def installed() -> list[str]:
    return [k for k in BROWSERS if _installed(k)]


def resolve(value: str) -> str | None:
    """"default" / "" -> this PC's default browser; a known key -> itself; anything else -> None."""
    v = (value or "").strip().lower()
    if v in BROWSERS:
        return v
    return default_key() if v in ("", "default") else None


def label_of(key: str | None) -> str:
    return BROWSERS[key]["label"] if key in BROWSERS else "Browser"


def proc_of(key: str | None) -> str:
    return BROWSERS[key]["proc"] if key in BROWSERS else ""


def launch(key: str | None, new: bool = False) -> None:
    """Start the browser (it brings its own window forward if it is already running). Unknown -> the system browser."""
    b = BROWSERS.get(key or "")
    if OS == "Windows":
        if b and b["win"]:
            # `start <name>` finds it through Windows' App Paths list, so no install folder has to be known
            subprocess.Popen(["cmd", "/c", "start", "", b["win"]] + ([b["new"]] if new and b["new"] else []), creationflags=0x08000000)
        else:
            os.startfile("about:blank")
    elif OS == "Darwin":
        if b:
            subprocess.Popen(["open", "-n", "-a", b["mac"], "--args", b["new"]] if new and b["new"] else ["open", "-a", b["mac"]])
        else:
            subprocess.Popen(["open", "about:blank"])
    else:
        cmd = next((c for c in (b["linux"] if b else []) if shutil.which(c)), None)
        if cmd:
            subprocess.Popen([cmd] + ([b["new"]] if new and b["new"] else []), start_new_session=True)
        else:
            subprocess.Popen(["xdg-open", "about:blank"], start_new_session=True)


def describe(value: str) -> dict:
    """What the phone / editor should show for a browser button: {key, icon, label}. Falls back to a globe + "Browser"."""
    key = resolve(value)
    return {"key": key, "icon": f"ic:{key}" if key else "ic:globe", "label": label_of(key)}
