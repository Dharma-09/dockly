"""Loads and saves config.json: layout, actions, token and network settings."""
import copy
import json
import os
import platform
import re
import secrets
import threading
import time
from pathlib import Path

from . import browsers, shortcuts
from .paths import DATA  # ROOT = where panel/ and settings/ are; DATA = where your files go (see paths.py)

CONFIG_PATH = Path(os.environ.get("DOCKLY_CONFIG") or DATA / "config.json")   # DOCKLY_CONFIG: use another file (tests, 2nd instance)

DEFAULT_CONFIG = {
    "port": 8765,          # phone-facing port (panel + token API). Safe to expose / adb-reverse.
    "admin_port": 8766,    # settings editor. Always bound to 127.0.0.1, never reverse it to the phone.
    "lan_enabled": False,  # False = only localhost/USB. True = phone can connect over Wi-Fi.
    "token": "",           # admin/preview token (never put in a QR). Generated on first run.
    "devices": [],         # paired phones: {id, name, hash (sha256 of its token), created, last_seen}
    "legacy_phone_token": False,  # old "token in the link" mode for the phone port. Off for new installs (pair with the QR / code instead)
    "grid": {"cols": 12, "rows": 6},
    "theme": {"accent": "#4f9dff", "background": "#0b0f17", "card": "glass", "radius": 22, "density": "cozy", "transparency": 50, "wallpaper": "builtin", "wallpaper_dim": 22},
    "shortcuts": {group: [] for group in shortcuts.GROUPS},
    "claude": {"approve": True, "approve_timeout": 60, "launch": True},   # phone control of Claude Code: both ON by default (switch off in Settings)
    "ui": {"dim_after_min": 0, "island": True, "labels": True, "single_player": True, "eco": False, "haptics": True, "sound": True},   # phone: idle dim (min, 0 = never), Now Playing island, names under icons
    # Fresh installs start with the same "Main / Desk" layout as the Templates gallery:
    # big clock + weather + focus timer + What's Playing + Lock / Sleep (12 x 6 grid, same skeleton as every template).
    "pages": [
        {
            "name": "Main",
            "widgets": [
                {"id": "w1", "type": "clock", "x": 0, "y": 0, "w": 6, "h": 4, "opts": {"seconds": True}},
                {"id": "w2", "type": "weather", "x": 6, "y": 0, "w": 3, "h": 2,
                 "opts": {"auto": True}},   # follows this PC's location
                {"id": "w3", "type": "timer", "x": 9, "y": 0, "w": 3, "h": 2, "opts": {"minutes": 25}},
                {"id": "w7", "type": "button", "x": 6, "y": 2, "w": 2, "h": 2, "opts": {"action": "pro-gmail"}},
                {"id": "w8", "type": "button", "x": 8, "y": 2, "w": 2, "h": 2, "opts": {"action": "app-teamviewer"}},
                {"id": "w9", "type": "button", "x": 10, "y": 2, "w": 2, "h": 2, "opts": {"action": "ent-applemusic"}},
                {"id": "w4", "type": "nowplaying", "x": 0, "y": 4, "w": 6, "h": 2, "opts": {}},
                {"id": "w10", "type": "button", "x": 6, "y": 4, "w": 2, "h": 2, "opts": {"action": "app-whatsapp"}},
                {"id": "w5", "type": "button", "x": 8, "y": 4, "w": 2, "h": 2, "opts": {"action": "sys-lock"}},
                {"id": "w6", "type": "button", "x": 10, "y": 4, "w": 2, "h": 2, "opts": {"action": "sys-sleep"}},
            ],
        }
    ],
    # Actions live ONLY on the PC. The phone just sends an action id.
    "actions": {
        "sys-lock": {"label": "Lock PC", "icon": "ic:lock", "kind": "system", "value": "lock"},
        "sys-sleep": {"label": "Sleep", "icon": "ic:moon", "kind": "system", "value": "sleep"},
        "pro-gmail": {"label": "Gmail", "icon": "ic:gmail", "kind": "gmail", "value": ""},
        "app-teamviewer": {"label": "TeamViewer", "icon": "ic:teamviewer", "kind": "teamviewer", "value": ""},
        "app-whatsapp": {"label": "WhatsApp", "icon": "ic:whatsapp", "kind": "whatsapp", "value": ""},
        "ent-applemusic": {"label": "Apple Music", "icon": "ic:applemusic", "kind": "url", "value": "https://music.apple.com/"},
    },
}


ACTION_KINDS = {"url", "app", "command", "browser", "hotkey", "media", "system", *shortcuts.GROUPS}
REPEAT_MEDIA = {"volup", "voldown"}


def is_repeatable(action: dict) -> bool:
    """Volume keys: tap = one step, hold = keep stepping."""
    return action.get("kind") == "media" and action.get("value") in REPEAT_MEDIA


CARD_STYLES = {"glass", "liquid", "solid", "outline"}
DENSITIES = {"compact", "cozy", "roomy"}
_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
_ID = re.compile(r"^[A-Za-z0-9_-]{1,32}$")


def _need(cond, msg):
    if not cond:
        raise ValueError(msg)


def _int(v, lo, hi, what):
    _need(isinstance(v, int) and not isinstance(v, bool) and lo <= v <= hi, f"{what} must be an integer {lo}-{hi}")
    return v


def _str(v, max_len, what):
    _need(isinstance(v, str) and len(v) <= max_len, f"{what} must be text up to {max_len} chars")
    return v


def validate_shortcuts(data):
    _need(isinstance(data, dict), "shortcuts must be an object")
    groups = {}
    for group in shortcuts.GROUPS:
        entries = data.get(group, [])
        _need(isinstance(entries, list) and len(entries) <= 12, f"{group} supports up to 12 shortcuts")
        clean = []
        seen_ids = {"choose-account", shortcuts.SELECT_TEAMVIEWER_DEVICE}
        for entry in entries:
            _need(isinstance(entry, dict), f"invalid {group} shortcut")
            key = _str(entry.get("id"), 32, "shortcut id")
            _need(_ID.fullmatch(key) and key not in seen_ids, f"invalid or duplicate {group} shortcut id")
            label = _str(entry.get("label"), 40, "shortcut label").strip()
            target = _str(entry.get("target"), 254, "shortcut destination").strip()
            _need(label, "enter a name for each shortcut")
            if group == "gmail":
                _need(re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", target), "enter a Gmail account email address")
            elif group == "teamviewer":
                target = shortcuts.teamviewer_id(target)
                _need(target is not None, "enter a TeamViewer ID with 6 to 12 digits")
            else:
                target = shortcuts.whatsapp_number(target)
                _need(target is not None, "enter a WhatsApp number with its country code")
            clean.append({"id": key, "label": label, "target": target})
            seen_ids.add(key)
        groups[group] = clean
    return groups


def validate_settings(body) -> dict:
    """Whitelist + type-check everything the editor sends. Unknown keys are dropped.
    Settings can define commands that run on this PC, so nothing is trusted as-is."""
    _need(isinstance(body, dict), "settings must be an object")
    port = _int(body.get("port", 8765), 1024, 65535, "port")
    admin_port = _int(body.get("admin_port", 8766), 1024, 65535, "admin_port")
    _need(port != admin_port, "port and admin_port must differ")
    lan = body.get("lan_enabled", False)
    _need(isinstance(lan, bool), "lan_enabled must be true/false")

    grid = body.get("grid")
    _need(isinstance(grid, dict), "grid missing")
    grid = {"cols": _int(grid.get("cols"), 1, 48, "grid.cols"), "rows": _int(grid.get("rows"), 1, 48, "grid.rows")}

    theme = body.get("theme")
    _need(isinstance(theme, dict), "theme missing")
    for k in ("accent", "background"):
        _need(isinstance(theme.get(k), str) and _HEX.match(theme[k]), f"theme.{k} must be #rrggbb")
    card, density = theme.get("card", "glass"), theme.get("density", "cozy")
    _need(card in CARD_STYLES, f"theme.card must be one of {sorted(CARD_STYLES)}")
    _need(density in DENSITIES, f"theme.density must be one of {sorted(DENSITIES)}")
    wallpaper = _str(theme.get("wallpaper", "builtin"), 64, "wallpaper")
    _need(wallpaper in {"builtin", "mountains", "forest", "none"} or re.fullmatch(r"[a-f0-9]{64}", wallpaper), "invalid wallpaper")
    theme = {"accent": theme["accent"], "background": theme["background"], "card": card,
             "radius": _int(theme.get("radius", 22), 0, 40, "theme.radius"), "density": density,
             "transparency": _int(theme.get("transparency", 50), 10, 90, "theme.transparency"),
             "wallpaper": wallpaper, "wallpaper_dim": _int(theme.get("wallpaper_dim", 22), 0, 80, "wallpaper shading")}   # how see-through glass cards are (%)

    ui_in = body.get("ui", {})
    _need(isinstance(ui_in, dict), "ui must be an object")
    island = ui_in.get("island", True)
    _need(isinstance(island, bool), "ui.island must be true/false")
    labels = ui_in.get("labels", True)
    _need(isinstance(labels, bool), "ui.labels must be true/false")
    eco = ui_in.get("eco", False)
    _need(isinstance(eco, bool), "ui.eco must be true/false")
    haptics = ui_in.get("haptics", True)
    _need(isinstance(haptics, bool), "ui.haptics must be true/false")
    sound = ui_in.get("sound", True)
    _need(isinstance(sound, bool), "ui.sound must be true/false")
    single = ui_in.get("single_player", True)
    _need(isinstance(single, bool), "ui.single_player must be true/false")
    ui = {"dim_after_min": _int(ui_in.get("dim_after_min", 0), 0, 240, "ui.dim_after_min"), "island": island, "labels": labels, "single_player": single, "eco": eco, "haptics": haptics, "sound": sound}

    cl_in = body.get("claude", {})
    _need(isinstance(cl_in, dict), "claude must be an object")
    for k in ("approve", "launch"):
        _need(isinstance(cl_in.get(k, True), bool), f"claude.{k} must be true/false")
    claude = {"approve": cl_in.get("approve", True), "launch": cl_in.get("launch", True),
              "approve_timeout": _int(cl_in.get("approve_timeout", 60), 10, 120, "claude.approve_timeout")}

    pages_in = body.get("pages")
    _need(isinstance(pages_in, list) and 1 <= len(pages_in) <= 20, "need 1-20 pages")
    pages = []
    for p in pages_in:
        _need(isinstance(p, dict) and isinstance(p.get("widgets"), list) and len(p["widgets"]) <= 100, "bad page")
        widgets = []
        for w in p["widgets"]:
            _need(isinstance(w, dict), "bad widget")
            opts = w.get("opts", {})
            _need(isinstance(opts, dict) and len(json.dumps(opts)) <= 2000, "widget opts too big")
            widgets.append({
                "id": _str(w.get("id"), 40, "widget id"), "type": _str(w.get("type"), 32, "widget type"),
                "x": _int(w.get("x"), 0, 48, "x"), "y": _int(w.get("y"), 0, 48, "y"),
                "w": _int(w.get("w"), 1, 48, "w"), "h": _int(w.get("h"), 1, 48, "h"), "opts": opts,
            })
        pages.append({"name": _str(p.get("name"), 40, "page name"), "widgets": widgets})

    actions_in = body.get("actions")
    _need(isinstance(actions_in, dict) and len(actions_in) <= 100, "actions must be an object (max 100)")
    actions = {}
    for aid, a in actions_in.items():
        _need(isinstance(aid, str) and _ID.match(aid), f"bad action id {aid!r}")
        _need(isinstance(a, dict) and a.get("kind") in ACTION_KINDS, f"action {aid}: unknown kind")
        actions[aid] = {"label": _str(a.get("label", ""), 40, "label"), "icon": _str(a.get("icon", ""), 16, "icon"),
                        "kind": a["kind"], "value": _str(a.get("value", ""), 1000, "value"),
                        "match": _str(a.get("match", ""), 100, "match")}
        if a["kind"] == "browser":
            actions[aid]["value"] = (actions[aid]["value"] or "default").strip().lower()
            _need(actions[aid]["value"] == "default" or actions[aid]["value"] in browsers.BROWSERS, f"action {aid}: unknown browser")

    return {"port": port, "admin_port": admin_port, "lan_enabled": lan, "grid": grid, "theme": theme,
            "shortcuts": validate_shortcuts(body.get("shortcuts", {})),
            "ui": ui, "claude": claude, "pages": pages, "actions": actions}


def validate_user_templates(body) -> dict:
    """Your own versions of the templates: {template key: {pages, actions}}. Their pages and actions end up in the layout,
    so they get the same checks as settings. Template widgets carry no id (one is added when the template is applied)."""
    _need(isinstance(body, dict) and len(body) <= 50, "templates must be an object (max 50)")
    out = {}
    for key, tpl in body.items():
        _need(isinstance(key, str) and _ID.match(key), f"bad template key {key!r}")
        _need(isinstance(tpl, dict) and isinstance(tpl.get("pages"), list), f"template {key}: expected {{pages, actions}}")
        pages = [{**p, "widgets": [{**w, "id": "t"} if isinstance(w, dict) else w for w in p["widgets"]]}
                 if isinstance(p, dict) and isinstance(p.get("widgets"), list) else p for p in tpl["pages"]]
        clean = validate_settings({**DEFAULT_CONFIG, "pages": pages, "actions": tpl.get("actions", {})})
        for page in clean["pages"]:
            for widget in page["widgets"]:
                del widget["id"]
        out[key] = {"pages": clean["pages"], "actions": clean["actions"]}
    return out


class Config:
    def __init__(self):
        self._lock = threading.Lock()
        self.data = self._load()
        self.version = time.time_ns() // 1_000_000  # changes on every save; phones compare it to know when to re-fetch the layout

    def _load(self):
        data = copy.deepcopy(DEFAULT_CONFIG)
        if CONFIG_PATH.exists():
            try:
                data.update(json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError):
                # Never overwrite a damaged file with defaults: keep it next to the new one so nothing is lost.
                backup = CONFIG_PATH.with_name(f"config.broken-{time.strftime('%Y%m%d-%H%M%S')}.json")
                try:
                    os.replace(CONFIG_PATH, backup)
                    print(f"[dockly] config.json is damaged. Kept a copy as {backup.name} and started with defaults.", flush=True)
                except OSError:
                    print("[dockly] config.json is damaged and could not be backed up; using defaults (file left as it is).", flush=True)
                    data["token"] = secrets.token_urlsafe(24)
                    return data
        if not data.get("token"):
            data["token"] = secrets.token_urlsafe(24)
            self._write(data)          # only write on first run: reading must never touch the file
        elif not CONFIG_PATH.exists():
            self._write(data)
        return data

    def _write(self, data):
        # atomic: a crash mid-write must never leave a half-written config.json
        tmp = CONFIG_PATH.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
        for attempt in range(6):  # Windows: antivirus / an editor can hold the file for a moment
            try:
                os.replace(tmp, CONFIG_PATH)
                return
            except PermissionError:
                if attempt == 5:
                    raise
                time.sleep(0.1 * (attempt + 1))

    def save(self, new_data: dict):
        clean = validate_settings(new_data)  # raises ValueError on anything unexpected
        with self._lock:
            # these can't be changed from the editor
            clean["token"], clean["devices"], clean["legacy_phone_token"] = self.data["token"], self.data.get("devices", []), self.data.get("legacy_phone_token", True)
            self.data = clean
            self._write(self.data)
            self.version = time.time_ns() // 1_000_000

    def rotate_token(self):
        """Sign every phone out: new admin token, all paired devices removed, old links dead."""
        with self._lock:
            self.data["token"] = secrets.token_urlsafe(24)
            self.data["devices"] = []
            self.data["legacy_phone_token"] = False
            self._write(self.data)
            return self.data["token"]

    # ---- paired phones (one-time pairing -> long-lived device token) ----
    def add_device(self, name: str, token_hash: str) -> dict:
        with self._lock:
            dev = {"id": secrets.token_hex(4), "name": name[:60], "hash": token_hash, "created": time.time(), "last_seen": time.time()}
            self.data.setdefault("devices", []).append(dev)
            self.data["legacy_phone_token"] = False   # a real pairing retires the old reusable link
            self._write(self.data)
            return dev

    def remove_device(self, device_id: str) -> bool:
        with self._lock:
            if device_id == "legacy":
                changed = self.data.get("legacy_phone_token", True)
                self.data["legacy_phone_token"] = False
            else:
                before = len(self.data.get("devices", []))
                self.data["devices"] = [d for d in self.data.get("devices", []) if d["id"] != device_id]
                changed = len(self.data["devices"]) != before
            if changed:
                self._write(self.data)
            return changed

    def flush(self):
        """Persist last_seen times (called occasionally; not on every request)."""
        with self._lock:
            self._write(self.data)

    def public_layout(self):
        """What the phone is allowed to see: layout + action labels, never commands."""
        d = self.data
        actions = d["actions"]
        if platform.system() == "Darwin":
            from .macos import adapt_action

            actions = {k: adapt_action(k, action) for k, action in actions.items()}
        return {
            "grid": d["grid"],
            "theme": d["theme"],
            "ui": d.get("ui", DEFAULT_CONFIG["ui"]),
            "pages": d["pages"],
            # `repeat` tells the phone "holding this button should keep firing" (volume up/down).
            "actions": {k: {**self._public_action(k, a), **shortcuts.menu_for(a, d.get("shortcuts", {}))}
                        for k, a in actions.items()},
        }

    @staticmethod
    def _public_action(key: str, a: dict) -> dict:
        label, icon = a.get("label", key), a.get("icon", "")
        if a.get("kind") == "browser":
            # a Browser button always wears its browser's own logo; an empty name means "the browser's name"
            b = browsers.describe(a.get("value", "default"))
            label, icon = label or b["label"], b["icon"]
        return {"label": label, "icon": icon, "repeat": is_repeatable(a),
                "multi": a.get("kind") in ("app", "url", "command", "browser")}  # long-press = open a new window/tab
