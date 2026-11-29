"""Loads and saves config.json: layout, actions, token and network settings."""
import copy
import json
import secrets
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent  # repo root
CONFIG_PATH = ROOT / "agent" / "config.json"

DEFAULT_CONFIG = {
    "port": 8765,
    "lan_enabled": False,  # False = only localhost/USB. True = phone can connect over Wi-Fi.
    "token": "",           # generated on first run
    "grid": {"cols": 12, "rows": 6},
    "theme": {"accent": "#4f9dff", "background": "#0b0f17"},
    "pages": [
        {
            "name": "Main",
            "widgets": [
                {"id": "w1", "type": "clock",   "x": 0,  "y": 0, "w": 4, "h": 2, "opts": {}},
                {"id": "w2", "type": "cpu",     "x": 4,  "y": 0, "w": 4, "h": 2, "opts": {}},
                {"id": "w3", "type": "ram",     "x": 8,  "y": 0, "w": 4, "h": 2, "opts": {}},
                {"id": "w4", "type": "net",     "x": 0,  "y": 2, "w": 4, "h": 2, "opts": {}},
                {"id": "w5", "type": "disk",    "x": 4,  "y": 2, "w": 4, "h": 2, "opts": {}},
                {"id": "w6", "type": "weather", "x": 8,  "y": 2, "w": 4, "h": 2,
                 "opts": {"lat": 51.51, "lon": -0.13, "city": "London"}},
                {"id": "w7", "type": "button",  "x": 0,  "y": 4, "w": 2, "h": 2, "opts": {"action": "a1"}},
                {"id": "w8", "type": "button",  "x": 2,  "y": 4, "w": 2, "h": 2, "opts": {"action": "a2"}},
                {"id": "w9", "type": "button",  "x": 4,  "y": 4, "w": 2, "h": 2, "opts": {"action": "a3"}},
                {"id": "w10", "type": "processes", "x": 6, "y": 4, "w": 3, "h": 2, "opts": {}},
                {"id": "w11", "type": "timer",  "x": 9,  "y": 4, "w": 3, "h": 2, "opts": {"minutes": 25}},
            ],
        }
    ],
    # Actions live ONLY on the PC. The phone just sends an action id.
    "actions": {
        "a1": {"label": "GitHub", "icon": "🌐", "kind": "url", "value": "https://github.com"},
        "a2": {"label": "Play/Pause", "icon": "⏯️", "kind": "media", "value": "playpause"},
        "a3": {"label": "Lock PC", "icon": "🔒", "kind": "system", "value": "lock"},
    },
}


class Config:
    def __init__(self):
        self._lock = threading.Lock()
        self.data = self._load()

    def _load(self):
        data = copy.deepcopy(DEFAULT_CONFIG)
        if CONFIG_PATH.exists():
            try:
                data.update(json.loads(CONFIG_PATH.read_text(encoding="utf-8")))
            except json.JSONDecodeError:
                print("[dockly] config.json is broken, using defaults")
        if not data.get("token"):
            data["token"] = secrets.token_urlsafe(24)
        self._write(data)
        return data

    def _write(self, data):
        CONFIG_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")

    def save(self, new_data: dict):
        with self._lock:
            new_data["token"] = self.data["token"]  # token can't be overwritten from the editor
            self.data = new_data
            self._write(self.data)

    def rotate_token(self):
        with self._lock:
            self.data["token"] = secrets.token_urlsafe(24)
            self._write(self.data)
            return self.data["token"]

    def public_layout(self):
        """What the phone is allowed to see: layout + action labels, never commands."""
        d = self.data
        return {
            "grid": d["grid"],
            "theme": d["theme"],
            "pages": d["pages"],
            "actions": {k: {"label": a.get("label", k), "icon": a.get("icon", "")}
                        for k, a in d["actions"].items()},
        }
