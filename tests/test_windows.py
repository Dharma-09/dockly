"""Smoke tests for the Windows-only code (window focus, media session, volume, fast process list, system actions).
They only check that each piece loads and returns well-formed data on a real Windows machine (CI has no audio device and
nothing playing, so "nothing" is a fine answer); they never click, press keys or change the volume."""
import asyncio
import platform

import pytest

pytestmark = pytest.mark.skipif(platform.system() != "Windows", reason="Windows only")


def test_window_focus_lists_windows_without_crashing():
    from dockly import winfocus
    assert winfocus.AVAILABLE
    assert isinstance(winfocus.find_windows("proc:explorer"), list)
    assert winfocus.find_windows("title:zzz-no-such-window-zzz") == []


def test_fast_process_list_is_well_formed():
    from dockly import procs_fast, metrics
    import psutil
    procs = procs_fast.snapshot(psutil.cpu_count() or 1, psutil.virtual_memory().total)
    assert procs and all({"name", "cpu", "mem"} <= set(p) for p in procs[:5])
    names = {p["name"].lower() for p in procs}
    assert "system" in names or "explorer.exe" in names or any(n.endswith(".exe") for n in names)      # real names, not garbage / "?"
    snap = metrics.Metrics().snapshot()
    assert 0 <= snap["cpu"]["percent"] <= 100 and snap["ram"]["total_gb"] > 0


def test_volume_returns_a_level_or_nothing():
    from dockly import volume
    v = volume.get()
    assert v is None or (0 <= v["level"] <= 100 and isinstance(v["muted"], bool))


def test_media_players_is_a_list(monkeypatch):
    monkeypatch.delenv("DOCKLY_NO_MEDIA", raising=False)
    from dockly import nowplaying
    out = asyncio.run(asyncio.wait_for(nowplaying.players(), 10))
    assert isinstance(out, list)
    assert all({"sid", "title", "playing", "current"} <= set(p) for p in out)


def test_system_actions_are_known_to_the_dispatcher():
    from dockly import actions
    assert actions.OS == "Windows"
    assert callable(actions._launch_app) and callable(actions.playlist_target)
    assert actions._split_command('"C:/Program Files/x.exe" --a')[0] == "C:/Program Files/x.exe"     # a path with spaces stays one piece
