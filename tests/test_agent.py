"""Smoke + security tests for the Dockly agent.  Run:  pip install -r requirements-dev.txt  then  pytest"""
import json

import pytest
from fastapi.testclient import TestClient

from dockly import config as config_mod
from dockly import main

PHONE_HOST = "http://127.0.0.1:8765"
ADMIN_HOST = "http://127.0.0.1:8766"
NAV = {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"}


@pytest.fixture
def phone():
    return TestClient(main.phone, base_url=PHONE_HOST)


@pytest.fixture
def admin():
    return TestClient(main.admin, base_url=ADMIN_HOST, client=("127.0.0.1", 50000))


@pytest.fixture(autouse=True)
def reset_limits():
    main.claim_limiter.hits.clear()
    main.pair_codes.clear()
    yield


def pair(phone, admin):
    code = admin.post("/api/pair/new").json()["code"]
    r = phone.get(f"/pair?code={code}", follow_redirects=False)
    assert r.status_code == 200 and main.COOKIE in phone.cookies
    return code


# ---------- the panel and the phone port ----------
def test_panel_and_pwa_files_are_served(phone):
    assert phone.get("/panel/").status_code == 200
    for f in ("panel.js", "widgets.js", "panel.css", "manifest.webmanifest"):
        assert phone.get(f"/panel/{f}").status_code == 200, f


def test_phone_port_has_no_settings_routes(phone):
    for path in ("/settings/", "/api/settings", "/api/pair", "/api/devices", "/api/status"):
        assert phone.get(path).status_code == 404, path


def test_api_needs_a_token(phone):
    for path in ("/api/layout", "/api/metrics", "/api/weather", "/api/github"):
        assert phone.get(path).status_code == 401, path
    assert phone.post("/api/action/sys-lock").status_code == 401
    assert phone.post("/api/volume?level=10").status_code == 401


def test_new_install_has_no_reusable_phone_link(phone):
    assert main.cfg.data["legacy_phone_token"] is False
    assert phone.get("/api/layout", headers={"x-dockly-token": main.cfg.data["token"]}).status_code == 401


# ---------- pairing ----------
def test_pairing_code_works_once_and_gives_a_device_cookie(phone, admin):
    code = admin.post("/api/pair/new").json()["code"]
    r = phone.get(f"/pair?code={code}", follow_redirects=False)
    assert r.status_code == 200
    assert "httponly" in r.headers["set-cookie"].lower()
    assert phone.get("/api/layout").status_code == 200                      # the cookie now authenticates
    other = TestClient(main.phone, base_url=PHONE_HOST)
    again = other.get(f"/pair?code={code}", follow_redirects=False)
    assert again.status_code in (302, 307) and "pair=expired" in again.headers["location"]


def test_a_stale_stored_token_does_not_lock_out_a_valid_cookie(phone, admin):
    pair(phone, admin)
    assert phone.get("/api/layout", headers={"x-dockly-token": "an-old-revoked-token"}).status_code == 200
    stranger = TestClient(main.phone, base_url=PHONE_HOST)
    assert stranger.get("/api/layout", headers={"x-dockly-token": "an-old-revoked-token"}).status_code == 401


def test_only_the_hash_of_a_device_token_is_stored(phone, admin):
    pair(phone, admin)
    token = phone.cookies.get(main.COOKIE)
    assert token and token not in json.dumps(main.cfg.data)
    assert any(d["hash"] == main._hash(token) for d in main.cfg.data["devices"])


def test_wrong_codes_are_rate_limited(phone):
    codes = [phone.get("/pair?code=AAAAAAAA", follow_redirects=False).status_code for _ in range(14)]
    assert 429 in codes


def test_typed_code_claim(phone, admin):
    code = admin.post("/api/pair/new").json()["code"]
    r = phone.post("/api/pair/claim", json={"code": f"{code[:4]}-{code[4:]}"})
    assert r.status_code == 200 and r.json()["ok"]
    assert phone.post("/api/pair/claim", json={"code": code}).status_code == 410


def test_signing_out_all_phones_revokes_access(phone, admin):
    pair(phone, admin)
    assert phone.get("/api/layout").status_code == 200
    assert admin.post("/api/token/rotate").json()["ok"]
    assert phone.get("/api/layout").status_code == 401


def test_cookie_writes_from_another_origin_are_refused(phone, admin):
    pair(phone, admin)
    assert phone.post("/api/action/nope", headers={"Origin": "http://evil.example"}).status_code == 403
    assert phone.post("/api/action/nope").status_code == 404                  # same-origin: reaches the action lookup


def test_layout_never_contains_commands(phone, admin):
    s = admin.get("/api/settings").json()
    s["actions"]["x1"] = {"label": "X", "icon": "", "kind": "command", "value": "python secret_script.py"}
    assert admin.put("/api/settings", json=s).status_code == 200
    pair(phone, admin)
    body = json.dumps(phone.get("/api/layout").json())
    assert "secret_script" not in body and main.cfg.data["token"] not in body


# ---------- the admin port ----------
def test_admin_only_answers_this_computer():
    outsider = TestClient(main.admin, base_url=ADMIN_HOST, client=("192.168.1.50", 50000))
    assert outsider.get("/api/pair").status_code == 403


def test_admin_blocks_dns_rebinding_and_cross_site_requests(admin):
    assert admin.get("/api/pair", headers={"Host": "evil.example:8766"}).status_code == 403
    assert admin.get("/api/pair", headers={"Origin": "http://evil.example"}).status_code == 403
    assert admin.get("/api/pair", headers={"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "cors"}).status_code == 403
    assert admin.get("/api/pair", headers=NAV).status_code == 403             # an API is never a page to navigate to
    assert admin.get("/settings/", headers={**NAV, "Sec-Fetch-Dest": "iframe"}).status_code == 403


def test_a_link_to_settings_from_another_page_still_opens(admin):
    assert admin.get("/settings/", headers=NAV).status_code == 200


def test_settings_roundtrip_and_secrets_stay_home(admin):
    s = admin.get("/api/settings").json()
    for k in ("token", "devices", "legacy_phone_token"):
        assert k not in s
    s["pages"][0]["name"] = "Renamed"
    assert admin.put("/api/settings", json=s).status_code == 200
    assert admin.get("/api/settings").json()["pages"][0]["name"] == "Renamed"


def test_settings_write_needs_json_and_a_fresh_revision(admin):
    s = admin.get("/api/settings").json()
    assert admin.put("/api/settings", content=json.dumps(s), headers={"Content-Type": "text/plain"}).status_code == 403
    assert admin.put("/api/settings", json=dict(s, _rev=1)).status_code == 409


@pytest.mark.parametrize("patch", [
    {"theme": {"accent": "red", "background": "#000000"}},
    {"port": 80},
    {"port": 9000, "admin_port": 9000},
    {"pages": []},
    {"actions": {"bad id!": {"kind": "url", "value": "https://x.com"}}},
    {"actions": {"a1": {"kind": "rm -rf", "value": ""}}},
    {"grid": {"cols": 0, "rows": 6}},
])
def test_settings_validation_rejects_bad_values(admin, patch):
    s = admin.get("/api/settings").json()
    s.update(patch)
    assert admin.put("/api/settings", json=s).status_code == 400


def test_url_and_system_actions_reject_unsafe_values():
    from dockly.actions import run_action
    with pytest.raises(ValueError):
        run_action({"kind": "url", "value": "file:///c:/windows/system32/calc.exe"}, new=True)
    with pytest.raises(ValueError):
        run_action({"kind": "system", "value": "format"})


def test_restart_starts_a_new_copy_that_waits_for_the_ports(admin, monkeypatch):
    calls = []
    monkeypatch.setattr(main.subprocess, "Popen", lambda args, **kw: calls.append(args))
    monkeypatch.setattr(main.threading, "Timer", lambda *a, **k: type("T", (), {"start": lambda self: None})())
    assert admin.post("/api/restart").json()["ok"]
    assert calls and "--restart" in calls[0] and calls[0][1].endswith("run.py")
    st = admin.get("/api/status").json()
    assert {"started", "running_lan", "running_port"} <= set(st)


# ---------- config file safety ----------
def test_damaged_config_is_kept_not_overwritten(tmp_path, monkeypatch):
    path = tmp_path / "config.json"
    path.write_text('{"port": 9001, "actions": {"mine": {"kind": "url"', encoding="utf-8")   # cut off mid-write
    monkeypatch.setattr(config_mod, "CONFIG_PATH", path)
    cfg = config_mod.Config()
    backups = list(tmp_path.glob("config.broken-*.json"))
    assert len(backups) == 1 and '"mine"' in backups[0].read_text(encoding="utf-8")
    assert cfg.data["port"] == 8765 and cfg.data["token"]


def test_fresh_config_is_created_with_a_token(tmp_path, monkeypatch):
    monkeypatch.setattr(config_mod, "CONFIG_PATH", tmp_path / "config.json")
    cfg = config_mod.Config()
    assert len(cfg.data["token"]) >= 24 and (tmp_path / "config.json").exists()
