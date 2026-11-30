"""Open-site-or-switch-to-it for website buttons (Windows).

A press on a website button should jump to the browser tab that already has that site open, and only open a new tab if
there is none. (A long-press always opens a new tab; that part lives in actions.py.)

How: a browser only exposes the title of its ACTIVE tab, so we
  1. look for a browser window whose current tab title matches the site, and bring it forward;
  2. otherwise step through each browser window's tabs with Ctrl+Tab, reading the title after each step, and stop on the match.
     (A full circle ends on the tab you started on, so nothing moves if the site isn't open.)
"""
import re
import time
from urllib.parse import urlparse

from . import webmedia, winfocus

BROWSERS = ("brave", "chrome", "msedge", "firefox", "opera", "vivaldi")
MAX_TABS = 40

# What the tab title looks like for sites whose name is not simply part of the address.
HINTS = {
    "x.com": r"(/ x$|\bon x:|^x$|\(\d+\) x$)", "twitter.com": r"(/ x$|\bon x:|twitter)",
    "mail.google.com": r"gmail", "calendar.google.com": r"google calendar", "drive.google.com": r"google drive|my drive",
    "docs.google.com": r"google docs|google sheets|google slides", "meet.google.com": r"google meet|^meet",
    "youtube.com": r"youtube", "music.youtube.com": r"youtube music",
    "teams.microsoft.com": r"microsoft teams|teams", "outlook.office.com": r"outlook", "outlook.live.com": r"outlook",
    "finance.yahoo.com": r"yahoo finance|yahoo", "news.yahoo.com": r"yahoo",
    "tv.apple.com": r"apple tv", "primevideo.com": r"prime video", "netflix.com": r"netflix",
    "claude.ai": r"claude", "github.com": r"github", "web.whatsapp.com": r"whatsapp", "discord.com": r"discord",
    "investing.com": r"investing", "tradingview.com": r"tradingview",
}


def matcher(url: str, match: str = ""):
    """A function(title) -> bool for the site, or None if we can't tell its tab apart safely."""
    m = (match or "").strip()
    if m:
        m = m[6:] if m.lower().startswith("title:") else m
        if m.lower().startswith("proc:"):
            return None
        needle = m.lower()
        return lambda t: needle in t
    host = (urlparse(url).hostname or "").lower()
    host = host[4:] if host.startswith("www.") else host
    pat = HINTS.get(host)
    if not pat:                                    # try the parent domain (music.youtube.com -> youtube.com)
        parts = host.split(".")
        pat = HINTS.get(".".join(parts[-2:])) if len(parts) > 2 else None
    if pat:
        rx = re.compile(pat)
        return lambda t: bool(rx.search(t))
    label = host.split(".")[-2] if host.count(".") >= 1 else ""
    if len(label) >= 4:
        return lambda t: label in t
    return None


def _clean(title: str) -> str:
    """Drop the browser's own suffix ('... - Brave') so 'x' style titles can be matched exactly."""
    t = title.lower()
    for sep in (" - ", " — ", " – "):
        if sep in t:
            head, tail = t.rsplit(sep, 1)
            if any(b in tail for b in ("brave", "chrome", "edge", "firefox", "opera", "vivaldi", "microsoft")):
                return head.strip()
    return t.strip()


def focus_site(url: str, match: str = "") -> bool:
    """Bring the tab that has `url`'s site open to the front. True if found, False if it isn't open."""
    if not winfocus.AVAILABLE:
        return False
    ok = matcher(url, match)
    if ok is None:
        return False
    wins = []
    for b in BROWSERS:
        wins += winfocus.find_windows("proc:" + b)
    if not wins:
        return False
    # 1) a window whose current tab already matches
    for hwnd, title, _p in wins:
        if ok(_clean(title)):
            webmedia._raise(hwnd)
            return True
    # 2) look inside each window's tabs
    u = winfocus.user32
    back_to = u.GetForegroundWindow()
    found = False
    try:
        for hwnd, title, _p in wins:
            webmedia._raise(hwnd)
            time.sleep(0.18)
            start = _clean(winfocus._title(hwnd))
            for _ in range(MAX_TABS):
                webmedia._chord(0x11, 0x09)          # Ctrl+Tab
                time.sleep(0.11)
                t = _clean(winfocus._title(hwnd))
                if ok(t):
                    found = True
                    return True
                if t == start:                       # back where we began: no such tab in this window
                    break
    finally:
        if not found and back_to and u.IsWindow(back_to):
            webmedia._raise(back_to)
    return False
