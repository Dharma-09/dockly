"""Dockly agent.

Two separate web apps, on two ports:

  phone  (cfg.port,       0.0.0.0 if lan_enabled else 127.0.0.1)
         panel + token API only. This is the ONLY port the phone ever sees (adb reverse / Wi-Fi).
  admin  (cfg.admin_port, always 127.0.0.1)
         settings editor + pairing + everything in `phone`, so the live preview works.
         Hardened against drive-by web pages: Host/Origin/Sec-Fetch-Site checks, JSON-only writes.

Because the phone port has no settings routes at all, a paired (or stolen) phone cannot edit actions.
"""
import asyncio
import hmac
import io
import json
import socket
import time
from collections import deque

import qrcode
import qrcode.image.svg
from fastapi import APIRouter, FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

from . import __version__
from . import nowplaying, volume
from .actions import press_media_key, run_action
from .config import ROOT, Config, is_repeatable
from .metrics import Metrics

cfg = Config()
metrics = Metrics()
LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost"}
MAX_SETTINGS_BYTES = 256 * 1024


# ---------- security helpers ----------
def _token_ok(token: str | None) -> bool:
    return bool(token) and hmac.compare_digest(token, cfg.data["token"])


def require_token(request: Request):
    token = request.headers.get("x-dockly-token") or request.query_params.get("token")
    if not _token_ok(token):
        raise HTTPException(401, "bad or missing token")


def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no packet is sent; just picks the LAN interface
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


class RateLimiter:
    """Sliding window: at most `limit` hits per `window` seconds (per process, all phones together)."""

    def __init__(self, limit: int, window: float):
        self.limit, self.window, self.hits = limit, window, deque()

    def allow(self) -> bool:
        now = time.monotonic()
        while self.hits and now - self.hits[0] > self.window:
            self.hits.popleft()
        if len(self.hits) >= self.limit:
            return False
        self.hits.append(now)
        return True


action_limiter = RateLimiter(limit=20, window=10)
# Holding a volume button fires ~8 requests/second, so repeatable actions get their own, larger budget.
repeat_limiter = RateLimiter(limit=150, window=10)


# ---------- routes shared by both apps (token required) ----------
router = APIRouter()


@router.get("/api/layout")
def get_layout(request: Request):
    require_token(request)
    return cfg.public_layout()


_snap = {"t": 0.0, "data": None}
_snap_lock = asyncio.Lock()
_media = {"t": 0.0, "media": None, "volume": None}
_media_lock = asyncio.Lock()
_wakers: set[asyncio.Event] = set()   # one per connected WebSocket: set() = "send an update right now"


async def get_media_state():
    """What's playing + master volume, refreshed at most every 0.2 s and shared by all clients.
    A slow or hung OS call must never freeze the stream, so each source has its own short timeout."""
    async with _media_lock:
        if time.monotonic() - _media["t"] > 0.2:
            try:
                _media["media"] = await asyncio.wait_for(nowplaying.current(), 1.5)
            except asyncio.TimeoutError:
                _media["media"] = None
            try:
                _media["volume"] = await asyncio.wait_for(asyncio.to_thread(volume.get), 1.5)
            except asyncio.TimeoutError:
                _media["volume"] = None
            _media["t"] = time.monotonic()
        return _media["media"], _media["volume"]


def after_command(delay: float = 0.3):
    """After a play/skip/seek/volume command: let the player update, then push fresh state to every phone at once
    (instead of waiting for the next 1 s tick)."""
    async def _go():
        await asyncio.sleep(delay)
        _media["t"] = 0.0
        for ev in list(_wakers):
            ev.set()
    asyncio.get_running_loop().create_task(_go())


async def get_snapshot():
    """One shared sample per second, whoever asks (phone, preview, /api/metrics).
    Each Metrics.snapshot() call moves the network-rate baseline, so calling it once per client
    gave wrong rates; it also does blocking work (psutil, nvidia-smi), so run it off the event loop."""
    async with _snap_lock:
        if _snap["data"] is None or time.monotonic() - _snap["t"] > 0.9:
            data = await asyncio.to_thread(metrics.snapshot)
            data["media"], data["volume"] = await get_media_state()  # (None, None) when unavailable
            _snap["data"], _snap["t"] = data, time.monotonic()
        return _snap["data"]


@router.get("/api/metrics")
async def get_metrics(request: Request):
    require_token(request)
    return await get_snapshot()


TRANSPORT = {"next", "prev", "playpause"}
media_limiter = RateLimiter(limit=60, window=10)


async def _transport(cmd: str, arg: float | None = None) -> bool:
    """Ask the active player directly (SMTC); if it can't (no session / player says no), press the media key."""
    if await nowplaying.control(cmd, arg):
        return True
    if cmd in TRANSPORT:
        await asyncio.to_thread(press_media_key, cmd)
        return True
    return False


@router.post("/api/action/{action_id}")
async def post_action(action_id: str, request: Request):
    require_token(request)
    action = cfg.data["actions"].get(action_id)
    if not action:
        raise HTTPException(404, "unknown action")
    if not (repeat_limiter if is_repeatable(action) else action_limiter).allow():
        raise HTTPException(429, "too many actions, slow down")
    try:
        if action.get("kind") == "media" and action.get("value") in TRANSPORT:
            await _transport(action["value"])
            after_command()
        else:
            await asyncio.to_thread(run_action, action)
    except Exception as e:
        raise HTTPException(500, str(e))
    return {"ok": True}


@router.post("/api/media/{cmd}")
async def post_media(cmd: str, request: Request, pos: float | None = None):
    """Built-in transport controls for the Now Playing widget / island: prev | next | playpause | seek?pos=seconds."""
    require_token(request)
    if cmd not in TRANSPORT | {"seek", "shuffle", "repeat"} or (cmd == "seek" and pos is None):
        raise HTTPException(400, "unknown media command")
    if not media_limiter.allow():
        raise HTTPException(429, "too many requests")
    ok = await _transport(cmd, pos)
    after_command()
    return {"ok": ok}


@router.post("/api/volume")
async def post_volume(request: Request, level: float | None = None, mute: str | None = None):
    """Master volume: ?level=0-100 sets it, ?mute=on|off|toggle mutes. Uses the repeat budget (slider drags)."""
    require_token(request)
    if not repeat_limiter.allow():
        raise HTTPException(429, "too many requests")
    if level is None and mute is None:
        raise HTTPException(400, "need level or mute")
    ok = True
    if level is not None:
        ok = await asyncio.to_thread(volume.set_level, max(0.0, min(100.0, level)))
    if mute is not None:
        ok = await asyncio.to_thread(volume.set_mute, {"on": True, "off": False}.get(mute)) and ok
    _snap["t"] = 0.0  # next sample reflects the change immediately
    after_command(0.05)
    return {"ok": ok}


@router.get("/api/nowplaying/art")
def now_playing_art(request: Request, id: int = 0):
    require_token(request)  # token via ?token= so an <img> tag can load it
    data, mime = nowplaying.art()
    if not data:
        raise HTTPException(404, "no cover")
    return Response(data, media_type=mime, headers={"Cache-Control": "private, max-age=3600"})


def _media_sig(m, vol):
    """What a phone needs to redraw: ignores the position (phones extrapolate it themselves)."""
    if not m:
        return ("none", (vol or {}).get("level"), (vol or {}).get("muted"))
    return (m["title"], m["artist"], m["playing"], m["duration"], m["art"], m["can_next"], m["can_prev"], m["can_seek"],
            m.get("shuffle"), m.get("repeat"), (vol or {}).get("level"), (vol or {}).get("muted"))


phones: list[dict] = []                      # phones currently connected over WebSocket
presence = {"ever": False, "last": None}     # has any phone connected since the agent started / when did one last leave

_build = {"t": 0.0, "id": ""}


def build_id() -> str:
    """Changes whenever a panel file changes on disk. Phones reload themselves when it changes,
    so updating Dockly never needs a manual refresh on the phone. Checked at most once a second."""
    if time.monotonic() - _build["t"] > 1:
        try:
            _build["id"] = str(max(p.stat().st_mtime_ns for p in (ROOT / "panel").iterdir() if p.is_file()))
        except (OSError, ValueError):
            pass
        _build["t"] = time.monotonic()
    return _build["id"]


@router.websocket("/ws")
async def ws_metrics(ws: WebSocket):
    token = ws.query_params.get("token")
    if not _token_ok(token):
        await ws.close(code=4401)
        return
    await ws.accept()
    # Track real phones (connected to the phone app, not the editor's preview iframe) for the Settings status chip
    me = None
    if ws.scope.get("app") is phone:
        me = {"ip": ws.client.host if ws.client else "?", "since": time.time()}
        phones.append(me)
        presence["ever"] = True
    wake = asyncio.Event()
    _wakers.add(wake)
    last_full, last_sig, last_pos, last_pos_at = 0.0, None, 0.0, 0.0
    try:
        while True:
            # Re-check every tick so "Rotate token" really disconnects phones that are already connected.
            if not _token_ok(token):
                await ws.close(code=4401)
                return
            now = time.monotonic()
            if now - last_full >= 1.0:
                # v = layout version (phone re-fetches layout when it changes), build = panel code version (phone reloads)
                data = await get_snapshot()
                await ws.send_json({"type": "metrics", "data": data, "v": cfg.version, "build": build_id()})
                m = data.get("media")
                last_full, last_sig, last_pos, last_pos_at = now, _media_sig(m, data.get("volume")), (m or {}).get("position", 0.0), now
            else:
                # quick path (4 Hz): push only when the track, play state, volume... changed, or the position jumped
                m, vol = await get_media_state()
                sig = _media_sig(m, vol)
                expected = last_pos + ((now - last_pos_at) if m and m.get("playing") else 0.0)
                if sig != last_sig or (m and abs(m["position"] - expected) > 1.8):
                    await ws.send_json({"type": "media", "media": m, "volume": vol})
                    last_sig, last_pos, last_pos_at = sig, (m or {}).get("position", 0.0), now
            try:
                await asyncio.wait_for(wake.wait(), 0.25)
            except asyncio.TimeoutError:
                pass
            wake.clear()
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        _wakers.discard(wake)
        if me in phones:
            phones.remove(me)
            presence["last"] = time.time()


# ---------- phone app: panel + token API, nothing else ----------
phone = FastAPI(title="Dockly Phone API", version=__version__, docs_url=None, redoc_url=None, openapi_url=None)
phone.include_router(router)


def _revalidate(response, path: str):
    """Static panel/settings files must be revalidated on every load. Without this, Chrome/WebView may
    serve a cached old index.html next to a freshly updated .js file and the app breaks after an update."""
    if not path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@phone.middleware("http")
async def phone_cache(request: Request, call_next):
    return _revalidate(await call_next(request), request.url.path)
phone.mount("/panel", StaticFiles(directory=ROOT / "panel", html=True), name="panel")


@phone.get("/")
def phone_root():
    return RedirectResponse("/panel/")


# ---------- admin app: localhost only + anti drive-by guard ----------
admin = FastAPI(title="Dockly Admin", version=__version__, docs_url=None, redoc_url=None, openapi_url=None)


def _allowed_hosts() -> set[str]:
    p = cfg.data["admin_port"]
    return {f"127.0.0.1:{p}", f"localhost:{p}", f"[::1]:{p}"}


@admin.middleware("http")
async def admin_guard(request: Request, call_next):
    def deny(msg):
        return JSONResponse({"detail": msg}, status_code=403)

    if request.client is None or request.client.host not in LOCAL_HOSTS:
        return deny("admin is only available on this computer")
    # DNS rebinding: a hostile domain pointing at 127.0.0.1 still sends its own name in Host.
    if request.headers.get("host", "").lower() not in _allowed_hosts():
        return deny("bad Host header")
    # CSRF: another site's page can fire requests at localhost; browsers label them with Origin / Sec-Fetch-Site.
    origin = request.headers.get("origin")
    if origin is not None and origin.lower() not in {f"http://{h}" for h in _allowed_hosts()}:
        return deny("cross-origin request blocked")
    if request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
        return deny("cross-site request blocked")
    # A plain <form>/text/plain cross-site POST needs no CORS preflight; a JSON content-type does.
    if request.method == "PUT" and "application/json" not in request.headers.get("content-type", ""):
        return deny("JSON body required")
    return _revalidate(await call_next(request), request.url.path)


admin.include_router(router)


@admin.get("/api/settings")
def get_settings():
    data = dict(cfg.data)
    data.pop("token")
    return data


@admin.put("/api/settings")
async def put_settings(request: Request):
    raw = await request.body()
    if len(raw) > MAX_SETTINGS_BYTES:
        raise HTTPException(413, "settings too large")
    try:
        cfg.save(json.loads(raw))
    except (ValueError, UnicodeDecodeError) as e:  # JSONDecodeError is a ValueError
        raise HTTPException(400, f"invalid settings: {e}")
    return {"ok": True, "note": "restart the agent if you changed a port or lan_enabled"}


@admin.get("/api/status")
def status():
    return {"phones": [{"ip": p["ip"], "since": p["since"]} for p in phones], "ever_connected": presence["ever"],
            "last_seen": presence["last"], "version": __version__,
            "media_support": {"now_playing": nowplaying.AVAILABLE, "volume": volume.AVAILABLE, "volume_error": volume.last_error}}


@admin.get("/api/pair")
def pair_info():
    port = cfg.data["port"]
    usb_url = f"http://127.0.0.1:{port}/panel/?token={cfg.data['token']}"
    wifi_url = f"http://{lan_ip()}:{port}/panel/?token={cfg.data['token']}" if cfg.data["lan_enabled"] else None
    return {"usb_url": usb_url, "wifi_url": wifi_url, "lan_enabled": cfg.data["lan_enabled"],
            "port": port, "admin_port": cfg.data["admin_port"]}


@admin.get("/api/pair/qr.svg")
def pair_qr():
    info = pair_info()
    url = info["wifi_url"] or info["usb_url"]
    img = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=12)
    buf = io.BytesIO()
    img.save(buf)
    return Response(buf.getvalue(), media_type="image/svg+xml", headers={"Cache-Control": "no-store"})


@admin.post("/api/token/rotate")
def rotate():
    cfg.rotate_token()
    return {"ok": True}


admin.mount("/panel", StaticFiles(directory=ROOT / "panel", html=True), name="panel")
admin.mount("/settings", StaticFiles(directory=ROOT / "settings", html=True), name="settings")


@admin.get("/")
def admin_root():
    return RedirectResponse("/settings/")
