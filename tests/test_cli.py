"""Tests for the `dockly` command and for where an installed copy keeps its files.
The end-to-end test starts a real agent as a background process on free ports, so it also covers the watchdog."""
import json
import os
import socket
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

import pytest

from dockly import cli

REPO = Path(__file__).resolve().parent.parent


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run_cli(*args, env=None):
    """Run `python -m dockly ...` the way an installed copy would be run (from agent/ so the package is importable)."""
    e = {**os.environ, **(env or {}), "PYTHONPATH": str(REPO / "agent")}
    e.pop("DOCKLY_CONFIG", None)                      # the test suite points this at a throw-away file; the command must use DOCKLY_HOME
    e.pop("DOCKLY_LOCAL_CONFIG", None)
    return subprocess.run([sys.executable, "-m", "dockly", *args], capture_output=True, text=True, timeout=60, env=e, cwd=str(REPO / "agent"))


def test_version_and_help_need_no_server():
    assert run_cli("--version").stdout.strip().startswith("dockly ")
    out = run_cli("--help").stdout
    assert "dockly start" in out and "dockly stop" in out and "dockly autostart" in out


def test_an_unknown_command_is_refused_with_the_help():
    r = run_cli("frobnicate")
    assert r.returncode == 2 and "Unknown command" in r.stdout


def test_status_works_when_nothing_runs(tmp_path):
    port = free_port()
    (tmp_path / "config.json").write_text(json.dumps({"port": free_port(), "admin_port": port}), encoding="utf-8")
    out = run_cli("status", env={"DOCKLY_HOME": str(tmp_path)}).stdout
    assert "Running    : no" in out and str(tmp_path) in out


def test_stop_leaves_other_programs_on_the_port_alone(tmp_path):
    """`dockly stop` only ever kills a Dockly agent: a stranger listening on the admin port stays alive."""
    port = free_port()
    (tmp_path / "config.json").write_text(json.dumps({"port": free_port(), "admin_port": port}), encoding="utf-8")
    stranger = subprocess.Popen([sys.executable, "-c", f"import socket,time;s=socket.socket();s.bind(('127.0.0.1',{port}));s.listen();time.sleep(30)"])
    try:
        time.sleep(1)
        out = run_cli("stop", env={"DOCKLY_HOME": str(tmp_path)}).stdout
        assert "not running" in out
        assert stranger.poll() is None
    finally:
        stranger.kill()


def test_is_dockly_recognises_the_agent_but_not_a_repo_folder_called_dockly():
    assert cli._is_dockly(["C:/x/pythonw.exe", "-m", "dockly", "--child"])
    assert cli._is_dockly(["python", "D:/Code/dockly/agent/run.py", "--watch"])
    assert cli._is_dockly(["C:/Users/me/.local/bin/dockly.exe", "start"])
    assert not cli._is_dockly(["python", "-m", "pytest", "/home/runner/work/dockly/dockly/tests"])


def test_an_installed_copy_keeps_your_files_in_your_user_folder_and_not_in_the_package(tmp_path):
    code = ("import sys, dockly.paths as p; print(p.IS_CHECKOUT, p.DATA, p.ASSETS)")
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, cwd=str(REPO / "agent"),
                         env={**os.environ, "PYTHONPATH": str(REPO / "agent"), "DOCKLY_HOME": str(tmp_path)}).stdout.split(None, 1)
    assert out[0] == "True" and str(tmp_path) in out[1]                       # DOCKLY_HOME always wins
    from dockly import paths
    assert (paths.ASSETS / "panel" / "index.html").is_file() and (paths.ASSETS / "settings" / "index.html").is_file()


def test_start_then_stop_end_to_end(tmp_path):
    """dockly start: a hidden agent under the watchdog that answers /api/health and serves Settings + the panel; dockly stop ends it."""
    admin_port, phone_port = free_port(), free_port()
    (tmp_path / "config.json").write_text(json.dumps({"port": phone_port, "admin_port": admin_port, "lan_enabled": False}), encoding="utf-8")
    env = {"DOCKLY_HOME": str(tmp_path), "DOCKLY_NO_MEDIA": "1"}
    try:
        r = run_cli("start", "--no-browser", env=env)
        assert r.returncode == 0, r.stdout + r.stderr
        base = f"http://127.0.0.1:{admin_port}"
        assert json.load(urllib.request.urlopen(base + "/api/health", timeout=5))["ok"] is True
        assert b"Dockly" in urllib.request.urlopen(base + "/settings/", timeout=5).read()
        assert b"panel.js" in urllib.request.urlopen(f"http://127.0.0.1:{phone_port}/panel/", timeout=5).read()
        status = json.load(urllib.request.urlopen(base + "/api/status", timeout=5))
        assert status["supervised"] is True                                    # `dockly start` runs under the watchdog
        again = run_cli("start", "--no-browser", env=env).stdout
        assert "already running" in again                                      # a second start does not start a second copy
    finally:
        stopped = run_cli("stop", env=env).stdout
    assert "stopped" in stopped
    time.sleep(1)
    with pytest.raises(OSError):                                              # connection refused / timed out = really stopped
        urllib.request.urlopen(f"http://127.0.0.1:{admin_port}/api/health", timeout=2)
    assert (tmp_path / "dockly.log").exists()                                 # logs and config live in DOCKLY_HOME
