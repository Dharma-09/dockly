"""Volume targets exposed by macOS and the current Apple Music session."""

import hashlib
import json
import re
import subprocess
import threading
import time

from . import volume

MAC = "mac"
MUSIC = "music"
_lock = threading.Lock()
_snapshot = {"at": 0.0, "data": {"devices": []}}
_restore: dict[str, int] = {}
_group_restore: dict | None = None

if volume.OS == "Darwin":
    from .macos import javascript


def _speaker_id(identity: str) -> str:
    return "speaker-" + hashlib.sha256(identity.encode()).hexdigest()[:24]


def _music(operation="read", identity="", value=""):
    try:
        response = javascript("music_outputs.js", operation, identity, str(value), timeout=2.5 if operation == "read" else 5)
        return json.loads(response)
    except subprocess.TimeoutExpired as error:
        raise RuntimeError("Apple Music took too long to respond. Check the speaker connection.") from error
    except RuntimeError as error:
        if re.search(r"(?<!\d)-174[34](?!\d)", str(error)):
            raise RuntimeError("Allow Dockly’s launcher to control Music in macOS Privacy & Security → Automation.") from error
        raise RuntimeError("Apple Music rejected the volume change. Check that its speaker is still connected.") from error
    except (OSError, ValueError) as error:
        raise RuntimeError("Dockly could not read the Apple Music speaker controls.") from error


def _remember(data):
    global _group_restore
    if data.get("level", 0) > 0:
        _group_restore = None
    _snapshot.update(at=time.monotonic(), data=data)
    return data


def _read(force=False):
    if force or time.monotonic() - _snapshot["at"] > 2:
        try:
            return _remember(_music())
        except RuntimeError:
            _remember({"devices": []})
            if force:
                raise
            return _snapshot["data"]
    return _snapshot["data"]


def _group_muted(data):
    return data["muted"] or data["level"] == 0


def _group_blocks_speaker(data):
    return data["muted"] or (data["level"] == 0 and _group_restore is not None)


def _group(data):
    return {"id": MUSIC, "label": "All Music speakers", "level": data["level"], "muted": _group_muted(data)}


def _speaker(device, group_muted):
    return {"id": _speaker_id(device["identity"]), "label": device["name"], "level": device["level"],
            "muted": group_muted or device["level"] == 0, "group_muted": group_muted}


def _find_speaker(data, target):
    return next((device for device in data["devices"] if _speaker_id(device["identity"]) == target), None)


def targets():
    if volume.OS != "Darwin":
        return []
    with _lock:
        data = _read()
        if not data["devices"]:
            return []
        return [_group(data), *(_speaker(device, _group_blocks_speaker(data)) for device in data["devices"]
                               if isinstance(device["level"], int))]


def _write(operation, identity, value):
    data = _remember(_music(operation, identity, value))
    if data.get("unavailable") or not data.get("devices"):
        _remember({"devices": []})
        raise LookupError("That speaker is no longer selected in Apple Music.")
    return data


def _set_group_level(data, level):
    global _group_restore
    result = _write("group-level", "", level)
    if result["level"] == 0 and data["level"] > 0:
        _group_restore = {
            "level": data["level"],
            "speakers": {device["identity"]: device["level"] for device in data["devices"]
                         if isinstance(device["level"], int)},
        }
    return result


def _restore_group_level():
    global _group_restore
    if _group_restore is None:
        raise LookupError("Raise the All Music speakers slider to unmute.")
    result = _write("group-restore", "", json.dumps(_group_restore))
    _group_restore = None
    return result


def change(target: str, level: int | None, mute: str | None):
    if target != MUSIC and not re.fullmatch(r"speaker-[0-9a-f]{24}", target):
        raise ValueError("Unknown volume target.")
    if volume.OS != "Darwin":
        raise LookupError("Apple Music speakers are unavailable on this computer.")
    with _lock:
        if target == MUSIC:
            data = _read(force=mute is not None)
            if not data["devices"]:
                raise LookupError("Apple Music has no selected cast speakers.")
            if level is not None:
                data = _set_group_level(data, level)
            if mute is None:
                return _group(data)
            muted = _group_muted(data)
            on = mute == "on" or (mute == "toggle" and not muted)
            # Music rejects the mute Apple event while casting. Its master volume still controls the group.
            if on and not muted:
                data = _set_group_level(data, 0)
            elif not on and muted:
                if data["level"] == 0:
                    data = _restore_group_level()
                else:
                    data = _write("group-mute", "", "off")
            return _group(data)

        # Reuse discovery for the identity. The native call revalidates the current selection and reads its level.
        device = _find_speaker(_snapshot["data"], target) or _find_speaker(_read(), target)
        if device is None or not isinstance(device["level"], int):
            raise LookupError("That speaker is no longer available in Apple Music.")
        if mute is not None:
            request = {"mute": mute, "level": level, "restore": _restore.get(target, 20),
                       "groupMute": _group_restore is not None}
            data = _write("speaker-mute", device["identity"], json.dumps(request))
            if data.get("blocked_by_group"):
                raise LookupError("Unmute All Music speakers first.")
        else:
            data = _write("speaker-level", device["identity"], level)
        previous = data.get("previous_level")
        updated = next((entry for entry in data["devices"] if entry["identity"] == device["identity"]), None)
        if updated is None:
            raise LookupError("That speaker is no longer selected in Apple Music.")
        if not isinstance(updated["level"], int):
            raise RuntimeError("Apple Music could not confirm the new speaker volume.")
        if updated["level"] == 0 and isinstance(previous, int) and previous > 0:
            _restore[target] = previous
        elif updated["level"] > 0:
            _restore.pop(target, None)
        return _speaker(updated, _group_blocks_speaker(data))
