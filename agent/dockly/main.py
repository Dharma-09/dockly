"""Dockly agent: serves the phone panel, live stats over WebSocket, and the settings editor."""
import asyncio
import hmac
import io
import socket

import qrcode
import qrcode.image.svg
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import RedirectResponse, Response
from fastapi.staticfiles import StaticFiles

from . import __version__
from .actions import run_action
from .config import ROOT, Config
from .metrics import Metrics

app = FastAPI(title="Dockly Agent", version=__version__)
cfg = Config()
metrics = Metrics()
LOCAL_HOSTS = {"127.0.0.1", "::1", "localhost"}


# ---------- security helpers ----------
def _token_ok(token: str | None) -> bool:
    return bool(token) and hmac.compare_digest(token, cfg.data["token"])


def require_token(request: Request):
    token = request.headers.get("x-dockly-token") or request.query_params.get("token")
    if not _token_ok(token):
        raise HTTPException(401, "bad or missing token")


def require_local(request: Request):
    if request.client is None or request.client.host not in LOCAL_HOSTS:
        raise HTTPException(403, "settings are only available on this computer")


def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no packet is sent; just picks the LAN interface
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


# ---------- phone (panel) API: needs token ----------
@app.get("/api/layout")
def get_layout(request: Request):
    require_token(request)
    return cfg.public_layout()


@app.get("/api/metrics")
def get_metrics(request: Request):
    require_token(request)
    return metrics.snapshot()


@app.post("/api/action/{action_id}")
def post_action(action_id: str, request: Request):
    require_token(request)
    action = cfg.data["actions"].get(action_id)
    if not action:
        raise HTTPException(404, "unknown action")
    try:
        run_action(action)
    except Exception as e:
        raise HTTPException(500, str(e))
    return {"ok": True}


@app.websocket("/ws")
async def ws_metrics(ws: WebSocket):
    if not _token_ok(ws.query_params.get("token")):
        await ws.close(code=4401)
        return
    await ws.accept()
    try:
        while True:
            await ws.send_json({"type": "metrics", "data": metrics.snapshot()})
            await asyncio.sleep(1)
    except (WebSocketDisconnect, RuntimeError):
        pass


# ---------- settings API: localhost only ----------
@app.get("/api/settings")
def get_settings(request: Request):
    require_local(request)
    data = dict(cfg.data)
    data.pop("token")
    return data


@app.put("/api/settings")
async def put_settings(request: Request):
    require_local(request)
    body = await request.json()
    for key in ("grid", "pages", "actions"):
        if key not in body:
            raise HTTPException(400, f"missing '{key}'")
    cfg.save(body)
    return {"ok": True, "note": "restart the agent if you changed port or lan_enabled"}


@app.get("/api/pair")
def pair_info(request: Request):
    require_local(request)
    port = cfg.data["port"]
    usb_url = f"http://127.0.0.1:{port}/panel/?token={cfg.data['token']}"
    wifi_url = f"http://{lan_ip()}:{port}/panel/?token={cfg.data['token']}" if cfg.data["lan_enabled"] else None
    return {"usb_url": usb_url, "wifi_url": wifi_url, "lan_enabled": cfg.data["lan_enabled"]}


@app.get("/api/pair/qr.svg")
def pair_qr(request: Request):
    require_local(request)
    info = pair_info(request)
    url = info["wifi_url"] or info["usb_url"]
    img = qrcode.make(url, image_factory=qrcode.image.svg.SvgPathImage, box_size=12)
    buf = io.BytesIO()
    img.save(buf)
    return Response(buf.getvalue(), media_type="image/svg+xml")


@app.post("/api/token/rotate")
def rotate(request: Request):
    require_local(request)
    cfg.rotate_token()
    return {"ok": True}


# ---------- static files ----------
app.mount("/panel", StaticFiles(directory=ROOT / "panel", html=True), name="panel")
app.mount("/settings", StaticFiles(directory=ROOT / "settings", html=True), name="settings")


@app.get("/")
def root():
    return RedirectResponse("/settings/")
