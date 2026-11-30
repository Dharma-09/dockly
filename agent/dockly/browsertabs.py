"""Open-site-or-switch-to-it for website buttons (Windows).

A press on a website button jumps straight to the browser tab that already has that site open, and only opens a new tab
if there is none. (A long-press always opens a new tab; that part lives in actions.py.)

How: the browser's tab strip is read through Windows UI Automation, which lists every tab's title without touching the
browser. The matching tab is selected directly (no stepping through tabs, no flicker). Tab titles are matched against
a per-site hint (see HINTS) or the action's own `match` text.
"""
import re
import time
from urllib.parse import urlparse

from . import webmedia, winfocus

BROWSERS = ("brave", "chrome", "msedge", "firefox", "opera", "vivaldi")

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


_uia = {"c": None, "ui": None, "bad": False}
_TAB, _TABITEM = 50018, 50019
_SUFFIX = re.compile(r" - (Memory usage|Audio playing|Muted|Camera recording|Microphone recording|Sharing|Recording).*$", re.I)


def _client():
    """The UI Automation client (created once). None if it is not available."""
    if _uia["bad"]:
        return None
    if _uia["c"] is None:
        try:
            import comtypes.client
            comtypes.client.GetModule("UIAutomationCore.dll")
            from comtypes.gen import UIAutomationClient as UIA
            _uia["ui"] = UIA
            _uia["c"] = comtypes.client.CreateObject("{ff48dba4-60ef-4201-aa87-54103eef594e}", interface=UIA.IUIAutomation)
        except Exception:
            _uia["bad"] = True
            return None
    return _uia["c"]


def tabs_of(hwnd) -> list:
    """[{name, selected, el}] for the tabs in a browser window's tab strip (empty if it has none / UIA is unavailable)."""
    c = _client()
    if c is None:
        return []
    UIA = _uia["ui"]
    out = []
    try:
        root = c.ElementFromHandle(hwnd)
        strips = root.FindAll(UIA.TreeScope_Descendants, c.CreatePropertyCondition(UIA.UIA_ControlTypePropertyId, _TAB))
        for i in range(strips.Length):
            items = strips.GetElement(i).FindAll(UIA.TreeScope_Descendants, c.CreatePropertyCondition(UIA.UIA_ControlTypePropertyId, _TABITEM))
            for j in range(items.Length):
                e = items.GetElement(j)
                name = _SUFFIX.sub("", e.CurrentName or "")
                sel = False
                try:
                    sel = bool(e.GetCurrentPattern(UIA.UIA_SelectionItemPatternId).QueryInterface(UIA.IUIAutomationSelectionItemPattern).CurrentIsSelected)
                except Exception:
                    pass
                out.append({"name": name, "selected": sel, "el": e})
    except Exception:
        return []
    return out


def select_tab(tab) -> bool:
    try:
        UIA = _uia["ui"]
        tab["el"].GetCurrentPattern(UIA.UIA_SelectionItemPatternId).QueryInterface(UIA.IUIAutomationSelectionItemPattern).Select()
        return True
    except Exception:
        return False


def find_tab(ok):
    """Look through every browser window's tab strip for a tab whose title satisfies ok(title.lower()).
    Returns (hwnd, tab, tabs_of_that_window) or None. Selects nothing."""
    for b in BROWSERS:
        for hwnd, _t, _p in winfocus.find_windows("proc:" + b):
            tabs = tabs_of(hwnd)
            for t in tabs:
                if ok(_clean(t["name"])):
                    return hwnd, t, tabs
    return None


def focus_site(url: str, match: str = "") -> bool:
    """Bring the tab that has `url`'s site open to the front, directly. True if found, False if it isn't open."""
    if not winfocus.WINDOWS:                 # needs the Windows UI Automation API
        return False
    ok = matcher(url, match)
    if ok is None:
        return False
    # 1) a window whose current tab already matches (also covers app-style windows without a tab strip)
    for b in BROWSERS:
        for hwnd, title, _p in winfocus.find_windows("proc:" + b):
            if ok(_clean(title)):
                webmedia._raise(hwnd)
                return True
    # 2) a background tab, found by reading the tab strip and selected directly
    hit = find_tab(ok)
    if hit:
        hwnd, tab, _tabs = hit
        if select_tab(tab):
            webmedia._raise(hwnd)
            return True
    return False
