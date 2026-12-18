"""Read the Mac's audio and Bluetooth hardware and control Night Shift."""

import ctypes
import json
import re
import subprocess
import threading
import time
from functools import lru_cache

from .macos import run_native

_profile_lock = threading.Lock()
_profile_cache = {}
_display_lock = threading.Lock()


def _profile(kind, interval):
    with _profile_lock:
        stamp, data = _profile_cache.get(kind, (0, []))
        if time.monotonic() - stamp > interval:
            try:
                data = json.loads(run_native("/usr/sbin/system_profiler", kind, "-json", timeout=4)).get(kind, [])
            except (ValueError, OSError, RuntimeError, subprocess.TimeoutExpired):
                data = []
            _profile_cache[kind] = (time.monotonic(), data)
        return data


def output_name():
    for host in _profile("SPAudioDataType", 6):
        for device in host.get("_items", []):
            if device.get("coreaudio_default_audio_output_device") == "spaudio_yes":
                return device.get("_name")
    return None


def _battery(value):
    match = re.fullmatch(r"\s*(\d{1,3})\s*%?\s*", str(value))
    if match and int(match[1]) <= 100:
        return int(match[1])
    return None


def bluetooth_devices():
    profile = _profile("SPBluetoothDataType", 12)
    if not profile or not any(item.get("controller_properties") for item in profile):
        return None
    accessory_levels = {}
    try:
        levels = run_native("/usr/bin/pmset", "-g", "accps", timeout=2)
        for match in re.finditer(r"^\s+-(.+?)\s+\(id=\d+\)\s+(\d{1,3}%)", levels, re.M):
            accessory_levels[match[1].casefold()] = _battery(match[2])
    except (OSError, RuntimeError, subprocess.TimeoutExpired):
        pass
    devices = []
    for controller in profile:
        for entry in controller.get("device_connected", []):
            for name, info in entry.items():
                batteries = {label: percent for label, key in (
                    ("Left", "device_batteryLevelLeft"), ("Right", "device_batteryLevelRight"),
                    ("Case", "device_batteryLevelCase"), ("Battery", "device_batteryLevelMain"),
                ) if (percent := _battery(info.get(key))) is not None}
                if not batteries:
                    percent = _battery(info.get("device_batteryLevel"))
                    if percent is None:
                        percent = accessory_levels.get(name.casefold())
                    if percent is not None:
                        batteries["Battery"] = percent
                devices.append({"name": name, "batteries": batteries})
    return sorted(devices, key=lambda device: device["name"].casefold())


class _NightShiftStatus(ctypes.Structure):
    _fields_ = [("active", ctypes.c_bool), ("enabled", ctypes.c_bool), ("sun_schedule", ctypes.c_bool),
                ("mode", ctypes.c_int), ("schedule", ctypes.c_int * 4), ("disabled_flags", ctypes.c_uint64),
                ("available", ctypes.c_bool)]


@lru_cache(maxsize=1)
def _night_shift_bridge():
    import objc

    ctypes.CDLL("/System/Library/PrivateFrameworks/CoreBrightness.framework/CoreBrightness")
    runtime = ctypes.CDLL("/usr/lib/libobjc.A.dylib")
    runtime.sel_registerName.argtypes = [ctypes.c_char_p]
    runtime.sel_registerName.restype = ctypes.c_void_p
    selector = runtime.sel_registerName(b"getBlueLightStatus:")
    read_status = ctypes.CFUNCTYPE(ctypes.c_bool, ctypes.c_void_p, ctypes.c_void_p, ctypes.POINTER(_NightShiftStatus))(
        ("objc_msgSend", runtime))
    return objc, objc.lookUpClass("CBBlueLightClient"), selector, read_status


def _night_shift(enabled=None):
    objc, controller, selector, read_status = _night_shift_bridge()
    with objc.autorelease_pool():
        client = controller.alloc().init()
        # CoreBrightness is private. Verify the struct ABI before passing it a pointer.
        if client.getBlueLightStatus_.signature != b"B@:^{?=BBBi{?={?=ii}{?=ii}}QB}":
            raise RuntimeError("Night Shift controls are unavailable on this version of macOS.")
        status = _NightShiftStatus()
        if not read_status(objc.pyobjc_id(client), selector, ctypes.byref(status)) or not status.available:
            raise RuntimeError("Night Shift is unavailable on these displays.")
        if enabled is not None and bool(status.enabled) != enabled:
            if not client.setEnabled_(enabled):
                raise RuntimeError("macOS could not change Night Shift.")
            if not read_status(objc.pyobjc_id(client), selector, ctypes.byref(status)):
                raise RuntimeError("Could not confirm the Night Shift setting.")
        return bool(status.enabled)


def night_shift(enabled=None):
    with _display_lock:
        try:
            return _night_shift(enabled)
        except Exception as error:
            if enabled is not None:
                raise RuntimeError("Use Displays in System Settings to change Night Shift.") from error
            return None
