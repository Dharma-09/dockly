"""Next / previous video for YouTube playing in a browser (Windows).

A browser only tells Windows "next track" is possible inside a playlist, so for a normal YouTube video the system
media keys do nothing. YouTube's own keyboard shortcuts do work: Shift+N = next video, Shift+P = previous video
(in a playlist). For a video with no playlist, "previous" falls back to the browser's Back button (Alt+Left).

We find the browser window whose title matches the playing video, bring it forward for a moment, press the keys,
then hand the focus back to whatever you were using.
"""
import re
import time

from . import winfocus

BROWSER_RE = re.compile(r"brave|chrome|msedge|edge|firefox|opera|vivaldi", re.I)
VK_SHIFT, VK_MENU, VK_LEFT, VK_N, VK_P = 0x10, 0x12, 0x25, 0x4E, 0x50
KEYUP = 0x2


def is_browser(app: str) -> bool:
    return bool(BROWSER_RE.search(app or ""))


def _chord(*vks):
    u = winfocus.user32
    for vk in vks:
        u.keybd_event(vk, 0, 0, 0)
    time.sleep(0.04)
    for vk in reversed(vks):
        u.keybd_event(vk, 0, KEYUP, 0)


def _raise(hwnd):
    u = winfocus.user32
    if u.IsIconic(hwnd):
        u.ShowWindow(hwnd, winfocus.SW_RESTORE)
    u.keybd_event(0x12, 0, 0, 0); u.keybd_event(0x12, 0, 2, 0)   # tap ALT: lets us take the focus
    u.BringWindowToTop(hwnd)
    u.SetForegroundWindow(hwnd)


def skip(cmd: str, media_title: str) -> bool:
    """Press YouTube's next/previous shortcut in the browser window that is playing `media_title`."""
    if not winfocus.AVAILABLE or cmd not in ("next", "prev") or not media_title:
        return False
    key = media_title.strip()[:28].lower()
    is_yt = lambda t: key in t.lower() and "youtube" in t.lower()   # noqa: E731
    wins = [w for w in winfocus.find_windows("title:" + key) if BROWSER_RE.search(w[2]) and "youtube" in w[1].lower()]
    cycled = 0       # tabs we stepped through to reach the playing one (so we can step back afterwards)
    orig_title = ""
    if wins:
        hwnd, before_title = wins[0][0], wins[0][1]
    else:
        # the video is in a background tab: the window title shows whichever tab is open. Step through the tabs
        # (Ctrl+Tab) until the playing one is on top, then come back to the tab you were on.
        browsers = []
        for name in ("brave", "chrome", "msedge", "firefox", "opera", "vivaldi"):
            browsers += winfocus.find_windows("proc:" + name)
        if not browsers:
            return False
        hwnd, orig_title = browsers[0][0], browsers[0][1]
        before_title = orig_title
    u = winfocus.user32
    back_to = u.GetForegroundWindow()
    try:
        if back_to != hwnd:
            _raise(hwnd)
            time.sleep(0.2)
        if not wins:
            found = False
            for i in range(40):
                _chord(0x11, 0x09)   # Ctrl+Tab
                time.sleep(0.13)
                t = winfocus._title(hwnd)
                cycled += 1
                if is_yt(t):
                    found, before_title = True, t
                    break
                if t == orig_title:   # full circle: no such tab in this window
                    break
            if not found:
                return False
        _chord(VK_SHIFT, VK_N if cmd == "next" else VK_P)
        if cmd == "prev":
            time.sleep(0.9)
            if winfocus._title(hwnd) == before_title:   # no playlist: go back in the browser history instead
                _chord(VK_MENU, VK_LEFT)
        time.sleep(0.1)
        if cycled and orig_title:   # step back to the tab you were on
            time.sleep(0.5)
            for _ in range(40):
                if winfocus._title(hwnd) == orig_title:
                    break
                _chord(0x11, 0x09)
                time.sleep(0.13)
    finally:
        if back_to and back_to != hwnd and u.IsWindow(back_to):
            _raise(back_to)
    return True
