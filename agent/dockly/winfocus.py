"""Bring an already-open window to the front instead of launching a second copy (Windows).

A "target" is a string:  "proc:code"      the window belongs to Code.exe        (process name without .exe)
                         "title:YouTube"   the window title contains YouTube      (case-insensitive)
"""
import ctypes
import platform
from ctypes import wintypes

AVAILABLE = platform.system() == "Windows"

if AVAILABLE:
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    dwmapi = ctypes.windll.dwmapi
    user32.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    user32.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    kernel32.OpenProcess.restype = wintypes.HANDLE
    kernel32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR, ctypes.POINTER(wintypes.DWORD)]
    WNDENUMPROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)

GWL_EXSTYLE, WS_EX_TOOLWINDOW, WS_EX_APPWINDOW = -20, 0x80, 0x40000
DWMWA_CLOAKED = 14
SW_RESTORE, SW_SHOW = 9, 5


def _title(hwnd) -> str:
    n = user32.GetWindowTextLengthW(hwnd)
    if not n:
        return ""
    buf = ctypes.create_unicode_buffer(n + 1)
    user32.GetWindowTextW(hwnd, buf, n + 1)
    return buf.value


def _proc_name(hwnd) -> str:
    pid = wintypes.DWORD()
    user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    h = kernel32.OpenProcess(0x1000, False, pid.value)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not h:
        return ""
    try:
        buf = ctypes.create_unicode_buffer(520)
        size = wintypes.DWORD(520)
        if kernel32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(size)):
            return buf.value.rsplit("\\", 1)[-1].lower().removesuffix(".exe")
        return ""
    finally:
        kernel32.CloseHandle(h)


def _is_app_window(hwnd) -> bool:
    """A real window you could alt-tab to (not a tooltip, tray helper, or hidden/cloaked UWP shell)."""
    if not user32.IsWindowVisible(hwnd) or not _title(hwnd):
        return False
    ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
    if ex & WS_EX_TOOLWINDOW and not ex & WS_EX_APPWINDOW:
        return False
    cloaked = wintypes.DWORD()
    if dwmapi.DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, ctypes.byref(cloaked), ctypes.sizeof(cloaked)) == 0 and cloaked.value:
        return False
    return True


def find_windows(target: str) -> list[tuple[int, str, str]]:
    """[(hwnd, title, process)] top-to-bottom in z-order for windows matching the target."""
    if not AVAILABLE or not target:
        return []
    kind, _, needle = target.partition(":")
    if not needle:                       # plain text = title contains
        kind, needle = "title", target
    needle = needle.strip().lower()
    out = []

    def cb(hwnd, _):
        if _is_app_window(hwnd):
            title, proc = _title(hwnd), _proc_name(hwnd)
            if (kind == "proc" and proc == needle) or (kind == "title" and needle in title.lower()):
                out.append((hwnd, title, proc))
        return True

    user32.EnumWindows(WNDENUMPROC(cb), 0)
    return out


def find_windows_by_pid(pids) -> list[tuple[int, str, str]]:
    """[(hwnd, title, process)] of app windows owned by any of these process ids (z-order, top first)."""
    if not AVAILABLE or not pids:
        return []
    out = []

    def cb(hwnd, _):
        pid = wintypes.DWORD()
        user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
        if pid.value in pids and _is_app_window(hwnd):
            out.append((hwnd, _title(hwnd), _proc_name(hwnd)))
        return True

    user32.EnumWindows(WNDENUMPROC(cb), 0)
    return out


def raise_window(hwnd) -> None:
    """Restore + bring one window to the front."""
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    else:
        user32.ShowWindow(hwnd, SW_SHOW)
    # Windows only lets the foreground app take focus; a tap of ALT (the classic trick) lifts that restriction.
    user32.keybd_event(0x12, 0, 0, 0)
    user32.keybd_event(0x12, 0, 2, 0)
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)


def focus(target: str) -> bool:
    """Restore + raise the first window that matches. True if one was found."""
    wins = find_windows(target)
    if not wins:
        return False
    hwnd = wins[0][0]
    if user32.IsIconic(hwnd):
        user32.ShowWindow(hwnd, SW_RESTORE)
    else:
        user32.ShowWindow(hwnd, SW_SHOW)
    # Windows only lets the foreground app take focus; a tap of ALT (the classic trick) lifts that restriction.
    user32.keybd_event(0x12, 0, 0, 0)
    user32.keybd_event(0x12, 0, 2, 0)
    user32.BringWindowToTop(hwnd)
    user32.SetForegroundWindow(hwnd)
    return True
