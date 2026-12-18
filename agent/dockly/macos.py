"""Native actions for a Dockly agent running in a macOS desktop session."""
import re
import subprocess
from pathlib import Path


# IDs and original values let saved stock buttons pick up their Mac equivalents.
BUILTIN_ACTIONS = {
    "sys-lock": ({"kind": "system", "value": "lock"}, {"label": "Lock Mac"}),
    "app-terminal": ({"kind": "command", "value": "wt"}, {"kind": "app", "value": "Terminal"}),
    "cod-vscode": ({"kind": "app", "value": "code"}, {"value": "Visual Studio Code"}),
    "cod-claude": (
        {"kind": "command", "value": "wt claude"},
        {"value": """osascript -e 'tell application "Terminal" to do script "claude"' -e 'tell application "Terminal" to activate'"""},
    ),
    "cod-palette": ({"kind": "hotkey", "value": "ctrl+shift+p"}, {"value": "cmd+shift+p"}),
    "cod-save": ({"kind": "hotkey", "value": "ctrl+s"}, {"value": "cmd+s"}),
    "cod-side": ({"kind": "hotkey", "value": "ctrl+b"}, {"value": "cmd+b"}),
    "ent-applemusic": ({"kind": "url", "value": "https://music.apple.com/"}, {"kind": "app", "value": "com.apple.Music"}),
    "os-taskmgr": (
        {"kind": "command", "value": "taskmgr"},
        {"label": "Activity Monitor", "kind": "app", "value": "Activity Monitor"},
    ),
    "os-settings": ({"kind": "app", "value": "ms-settings:"}, {"label": "System Settings", "value": "System Settings"}),
    "os-files": ({"kind": "command", "value": "explorer"}, {"label": "Finder", "kind": "app", "value": "Finder"}),
}

_APP_ALIASES = {
    "code": "Visual Studio Code", "chrome": "Google Chrome", "brave": "Brave Browser",
    "msedge": "Microsoft Edge", "wt": "Terminal", "taskmgr": "Activity Monitor",
    "explorer": "Finder", "notepad": "TextEdit", "ms-settings:": "System Settings",
}
_BROWSERS = {
    "com.apple.Safari", "com.google.Chrome", "com.brave.Browser", "com.microsoft.edgemac",
    "com.vivaldi.Vivaldi", "com.operasoftware.Opera",
}
_SCRIPT_DIR = Path(__file__).with_name("mac_scripts")


def adapt_action(action_id, action):
    original, changes = BUILTIN_ACTIONS.get(action_id, ({}, {}))
    if not changes or not all(action.get(key) == value for key, value in original.items()):
        return action
    updates = dict(changes)
    stock_labels = {"sys-lock": "Lock PC", "os-taskmgr": "Task Manager", "os-files": "Files", "os-settings": "Settings"}
    if "label" in updates and action.get("label") != stock_labels.get(action_id):
        del updates["label"]
    return {**action, **updates}


def run_native(*args, timeout=3):
    result = subprocess.run(args, capture_output=True, text=True, timeout=timeout)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f"{Path(args[0]).name} failed ({result.returncode})")
    return result.stdout.strip()


def applescript(source):
    return run_native("/usr/bin/osascript", "-e", source)


def javascript(script, *args, timeout=3):
    return run_native("/usr/bin/osascript", "-l", "JavaScript", str(_SCRIPT_DIR / script), *args, timeout=timeout)


def _app_selector(value):
    name = _APP_ALIASES.get(value.casefold(), value)
    if re.fullmatch(r"[\w-]+(?:\.[\w-]+){2,}", name) and not name.lower().endswith(".app"):
        return ["-b", name]
    return ["-a", str(Path(name).expanduser()) if name.startswith(("~", "/")) else name]


def launch_app(value, new):
    if not value or value.startswith("-"):
        raise ValueError("enter an application name, bundle ID, path, or app link")
    if new and value.casefold() in {"finder", "com.apple.finder"}:
        applescript('tell application "Finder"\nmake new Finder window\nactivate\nend tell')
        return
    if new and value.casefold() in {"terminal", "com.apple.terminal", "wt"}:
        applescript('tell application "Terminal"\ndo script ""\nactivate\nend tell')
        return
    value = _APP_ALIASES.get(value.casefold(), value)
    if re.match(r"^[a-z][a-z\d+.-]*:", value, re.I):
        run_native("/usr/bin/open", "--", value)
        return
    selector = _app_selector(value)
    if new and value.casefold() in {"visual studio code", "com.microsoft.vscode"}:
        from AppKit import NSWorkspace

        app = NSWorkspace.sharedWorkspace().URLForApplicationWithBundleIdentifier_("com.microsoft.VSCode")
        if app is not None:
            cli = Path(app.path()) / "Contents/Resources/app/bin/code"
            subprocess.Popen([str(cli), "--new-window"])
            return
    run_native("/usr/bin/open", *(["-n"] if new else []), *selector)


def open_url(url, new):
    if not new:
        from AppKit import NSURL, NSWorkspace

        browser = NSWorkspace.sharedWorkspace().URLForApplicationToOpenURL_(NSURL.URLWithString_(url))
        if browser is not None:
            from Foundation import NSBundle

            bundle = NSBundle.bundleWithURL_(browser)
            bundle_id = bundle.bundleIdentifier() if bundle is not None else None
            if bundle_id in _BROWSERS:
                try:
                    if javascript("browser.js", bundle_id, url, timeout=1.5) == "true":
                        return "focused"
                except (RuntimeError, subprocess.TimeoutExpired):
                    pass
    run_native("/usr/bin/open", "--", url)
    return "launched"


def require_accessibility():
    from ApplicationServices import AXIsProcessTrusted

    if not AXIsProcessTrusted():
        raise RuntimeError("Allow Dockly's terminal or launcher in System Settings → Privacy & Security → Accessibility")


def focus(match):
    """Bring a matching macOS app or accessible window forward."""
    from AppKit import NSWorkspace
    import ApplicationServices as ax

    mode, separator, pattern = match.partition(":")
    if not separator or mode not in {"proc", "title"}:
        mode, pattern = "title", match
    pattern = pattern.strip().casefold()
    if not pattern:
        return False
    workspace = NSWorkspace.sharedWorkspace()
    trusted = ax.AXIsProcessTrusted()
    for app in workspace.runningApplications():
        if mode == "proc":
            names = [app.localizedName(), app.bundleIdentifier()]
            executable = app.executableURL()
            if executable is not None:
                names.append(executable.lastPathComponent())
            if pattern in {name.casefold() for name in names if name}:
                bundle_id = app.bundleIdentifier()
                if bundle_id:
                    run_native("/usr/bin/open", "-b", bundle_id)
                    return True
                return bool(app.activateWithOptions_(0))
        elif trusted:
            item = ax.AXUIElementCreateApplication(app.processIdentifier())
            ax.AXUIElementSetMessagingTimeout(item, 0.15)
            _, windows = ax.AXUIElementCopyAttributeValue(item, ax.kAXWindowsAttribute, None)
            for window in windows or ():
                _, title = ax.AXUIElementCopyAttributeValue(window, ax.kAXTitleAttribute, None)
                if title and pattern in title.casefold():
                    ax.AXUIElementSetAttributeValue(window, ax.kAXMinimizedAttribute, False)
                    if ax.AXUIElementPerformAction(window, ax.kAXRaiseAction) == ax.kAXErrorSuccess:
                        app.activateWithOptions_(0)
                        return True
    return False
