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


def _norm(s: str) -> str:
    return re.sub(r"[\W_]+", "", (s or "").lower())


def _all_browser_windows():
    wins = []
    for name in ("brave", "chrome", "msedge", "firefox", "opera", "vivaldi"):
        wins += winfocus.find_windows("proc:" + name)
    return wins


def skip(cmd: str, media_title: str) -> bool:
    """Press YouTube's next/previous shortcut in the browser tab that is playing `media_title`.

    The playing tab can be a background tab of ANY browser window, so we look at every window's current tab first, then
    step through each window's tabs (Ctrl+Tab). Afterwards we step back to the tab you were on and hand the focus back."""
    if not winfocus.AVAILABLE or cmd not in ("next", "prev") or not media_title:
        return False
    # compare letters and digits only: YouTube collapses double spaces and may change symbols in the tab title,
    # so "Gale Lag Ja -  Lyrical | De Dana Dan" (media session) must still match "Gale Lag Ja - Lyrical | De Dana Dan ..." (tab)
    key = _norm(media_title)[:24]
    if len(key) < 6:
        return False
    is_yt = lambda t: key in _norm(t) and "youtube" in t.lower()   # noqa: E731
    wins = _all_browser_windows()
    if not wins:
        return False
    u = winfocus.user32
    back_to = u.GetForegroundWindow()
    target, orig_title, cycled, before_title = None, "", False, ""
    try:
        for hwnd, title, _p in wins:                      # 1) a window whose open tab is already the video
            if is_yt(title):
                target, before_title = hwnd, title
                break
        if target is None:                                # 2) look inside each window's tabs
            for hwnd, title, _p in wins:
                _raise(hwnd)
                time.sleep(0.2)
                orig_title = winfocus._title(hwnd)
                for _ in range(40):
                    _chord(0x11, 0x09)                    # Ctrl+Tab
                    time.sleep(0.13)
                    t = winfocus._title(hwnd)
                    if is_yt(t):
                        target, before_title, cycled = hwnd, t, True
                        break
                    if t == orig_title:                   # full circle: not in this window
                        break
                if target is not None:
                    break
        if target is None:
            print(f"[dockly] {cmd}: playing tab NOT found among {len(wins)} browser window(s)", flush=True)
            return False
        if u.GetForegroundWindow() != target:
            _raise(target)
            time.sleep(0.25)
        _chord(VK_SHIFT, VK_N if cmd == "next" else VK_P)
        if cmd == "prev":
            time.sleep(0.9)
            if winfocus._title(target) == before_title:   # no playlist: go back in the browser history instead
                _chord(VK_MENU, VK_LEFT)
        time.sleep(0.15)
        if cycled and orig_title:                         # step back to the tab you were on
            time.sleep(0.4)
            for _ in range(40):
                if winfocus._title(target) == orig_title:
                    break
                _chord(0x11, 0x09)
                time.sleep(0.13)
    finally:
        if back_to and u.IsWindow(back_to) and (target is None or back_to != target):
            _raise(back_to)
    print(f"[dockly] {cmd}: playing tab {'found' if target is not None else 'NOT found'} among {len(wins)} browser window(s)", flush=True)
    return target is not None
