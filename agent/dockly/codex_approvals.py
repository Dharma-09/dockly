"""One-time human decisions for Codex PermissionRequest hooks."""
import asyncio
import json
import os
import secrets
import socket
import stat
import tempfile
import time
from dataclasses import dataclass
from hashlib import sha256
from html import escape
from ipaddress import IPv4Address, IPv4Network
from pathlib import Path
from urllib.parse import urlsplit

import psutil
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response

from .paths import ASSETS

PAIR_SECONDS = 600
REVIEW_SECONDS = 90
MAX_EVENT = 128 * 1024
_ASSETS = Path(__file__).with_name("approval_ui")
PRIVATE_NETWORKS = tuple(map(IPv4Network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))
HOOK_CHOICES = (
    {"id": "deny", "label": "Deny"},
    {"id": "allow", "label": "Approve once"},
    {"id": "defer", "label": "Review in Codex"},
)


def _request_payload(event):
    tool = event["tool_name"]
    raw = event["tool_input"]
    fields = raw if isinstance(raw, dict) else {}
    reason = fields.get("description")
    reason = reason if isinstance(reason, str) and reason.strip() else None
    command = fields.get("command")
    if tool in ("Bash", "apply_patch") and isinstance(command, str):
        kind = "command" if tool == "Bash" else "patch"
        arguments = {key: value for key, value in fields.items()
                     if key != "command" and (key != "description" or reason is None)}
        content = command
    else:
        kind = "input"
        arguments = None
        content = json.dumps(raw, ensure_ascii=False, indent=2, allow_nan=False)
    extra = json.dumps(arguments, ensure_ascii=False, indent=2, allow_nan=False) if arguments else None
    return {
        **{key: event.get(key) for key in ("tool_name", "tool_input", "cwd", "session_id", "turn_id")},
        "review": {"kind": kind, "reason": reason, "content": content, "extra": extra},
        "choices": HOOK_CHOICES,
    }


def _local_network(hostname):
    if hostname == "localhost":
        return "127.0.0.1", IPv4Network("127.0.0.0/8")
    try:
        address = IPv4Address(hostname)
    except ValueError:
        raise ValueError("Local HTTP approvals need the Mac's private IPv4 address") from None
    if address.is_loopback:
        return str(address), IPv4Network("127.0.0.0/8")
    if not any(address in network for network in PRIVATE_NETWORKS):
        raise ValueError("Local HTTP approvals require a private IP address")
    for addresses in psutil.net_if_addrs().values():
        for interface in addresses:
            if interface.family == socket.AF_INET and interface.address == hostname and interface.netmask:
                return hostname, IPv4Network(f"{hostname}/{interface.netmask}", strict=False)
    raise ValueError("The configured approval IP is no longer assigned to this Mac")


@dataclass
class Pending:
    data: dict
    expires: float
    decision: asyncio.Future


class Approvals:
    def __init__(self, origin: str, directory: Path):
        address = urlsplit(origin)
        if (address.scheme not in ("https", "http") or not address.hostname or address.username is not None
                or address.path not in ("", "/") or address.query or address.fragment):
            raise ValueError("DOCKLY_APPROVALS_URL must be an HTTPS or local HTTP origin")
        self.scheme = address.scheme
        self.secure = self.scheme == "https"
        default_port = 443 if self.secure else 80
        self.port = address.port or default_port
        self.host = address.netloc.lower().removesuffix(f":{default_port}")
        self.origin = f"{self.scheme}://{self.host}"
        self.bind = "127.0.0.1" if address.hostname in ("localhost", "127.0.0.1") else "0.0.0.0"
        self.network = None
        if not self.secure:
            self.bind, self.network = _local_network(address.hostname)
        self.cookie = "__Host-dockly-approver" if self.secure else "dockly_local_approver"
        self.frame_origin = None
        self.directory = directory
        self.socket_path = directory / "approvals.sock"
        self.pending: dict[str, Pending] = {}
        self.latest_arrival: str | None = None
        self.device_path = directory / ("approvers.json" if self.secure else "approvers-http.json")
        self.pair_directory = directory / "approval-pairs"
        self.origin_path = directory / "approval-origin"
        self.devices: set[str] = set()
        self.app = self._make_app()

    async def start(self):
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        st = self.directory.lstat()
        if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
            raise RuntimeError("Dockly's approval state directory must be private and owned by this user")
        if self.device_path.exists():
            self.devices = set(json.loads(self.device_path.read_text(encoding="utf-8")))
        if self.socket_path.exists():
            if not self.socket_path.is_socket():
                raise RuntimeError("Dockly's approval socket path is already in use")
            try:
                _, connection = await asyncio.open_unix_connection(self.socket_path)
            except ConnectionRefusedError:
                self.socket_path.unlink()
            else:
                connection.close()
                await connection.wait_closed()
                raise RuntimeError("A Dockly approval broker is already running")
        server = await asyncio.start_unix_server(self._receive, self.socket_path, limit=MAX_EVENT + 1)
        self.socket_path.chmod(0o600)
        try:
            self._write_private(self.origin_path, self.origin)
        except OSError:
            await self.stop(server)
            raise
        return server

    async def stop(self, server):
        for pending in self.pending.values():
            if not pending.decision.done():
                pending.decision.set_result(None)
        server.close()
        await server.wait_closed()
        self.socket_path.unlink(missing_ok=True)
        self.origin_path.unlink(missing_ok=True)

    def count(self):
        now = time.monotonic()
        return sum(item.expires > now and not item.decision.done() for item in self.pending.values())

    def _write_private(self, destination, text):
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=self.directory, delete=False) as tmp:
            path = Path(tmp.name)
            try:
                tmp.write(text)
                tmp.close()
                path.replace(destination)
            finally:
                path.unlink(missing_ok=True)

    def _save_devices(self, devices):
        self._write_private(self.device_path, json.dumps(sorted(devices)))
        self.devices = devices

    def forget_devices(self):
        self._save_devices(set())
        for link in self.pair_directory.iterdir() if self.pair_directory.is_dir() else ():
            if link.is_file():
                link.unlink(missing_ok=True)
        for pending in self.pending.values():
            if not pending.decision.done():
                pending.decision.set_result(None)

    async def _receive(self, reader, writer):
        request_id = None
        disconnected = None
        try:
            raw = await asyncio.wait_for(reader.readline(), 2)
            if not raw or len(raw) > MAX_EVENT or not self.devices or len(self.pending) >= 20:
                return
            event = json.loads(raw)
            if not isinstance(event, dict) or event.get("hook_event_name") != "PermissionRequest":
                return
            if not isinstance(event.get("tool_name"), str) or "tool_input" not in event:
                return
            request_id = secrets.token_urlsafe(18)
            decision = asyncio.get_running_loop().create_future()
            data = _request_payload(event)
            # Reject malformed input, such as lone surrogates, before clients try to display it.
            json.dumps(data, ensure_ascii=False, allow_nan=False).encode()
            self.pending[request_id] = Pending(data, time.monotonic() + REVIEW_SECONDS, decision)
            self.latest_arrival = str(time.monotonic_ns())
            disconnected = asyncio.create_task(reader.read(1))
            done, _ = await asyncio.wait((decision, disconnected), timeout=REVIEW_SECONDS,
                                         return_when=asyncio.FIRST_COMPLETED)
            if decision in done and disconnected not in done:
                writer.write((json.dumps({"decision": decision.result()}) + "\n").encode())
                await writer.drain()
        except (OSError, ValueError, asyncio.TimeoutError, RecursionError):
            pass
        finally:
            item = self.pending.pop(request_id, None)
            if item and not item.decision.done():
                item.decision.cancel()
            if disconnected:
                disconnected.cancel()
            writer.close()
            try:
                await writer.wait_closed()
            except OSError:
                pass

    def _check_device(self, request):
        token = request.cookies.get(self.cookie)
        if not token or sha256(token.encode()).hexdigest() not in self.devices:
            raise HTTPException(401, "Pair this phone in Dockly Settings.")

    def _make_app(self):
        app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
        page, script, style = ((_ASSETS / name).read_bytes() for name in ("index.html", "review.js", "review.css"))
        icons = (ASSETS / "panel" / "vendor" / "lucide" / "sprite.svg").read_bytes()
        island_page = page.replace(b"<body>", b'<body class="island-view">', 1)

        @app.middleware("http")
        async def protect(request, call_next):
            if request.url.scheme != self.scheme or request.headers.get("host", "").lower() != self.host:
                return Response(status_code=403)
            if self.network is not None:
                try:
                    if not request.client or IPv4Address(request.client.host) not in self.network:
                        return Response(status_code=403)
                except ValueError:
                    return Response(status_code=403)
            if request.method == "POST":
                if (request.headers.get("origin") != self.origin
                        or request.headers.get("content-type", "").partition(";")[0].lower() != "application/json"):
                    return Response(status_code=403)
                size = request.headers.get("content-length", "")
                if not size.isascii() or not size.isdecimal() or len(size) > 4 or int(size) > 512:
                    return Response(status_code=413)
            response = await call_next(request)
            parent = self.frame_origin if request.url.path == "/island" and self.frame_origin else "'none'"
            response.headers.update({
                "Cache-Control": "no-store",
                "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; "
                                           f"frame-ancestors {parent}; base-uri 'none'; form-action 'none'",
                "Referrer-Policy": "no-referrer",
                "X-Content-Type-Options": "nosniff",
            })
            return response

        @app.get("/")
        async def inbox():
            return Response(page, media_type="text/html")

        @app.get("/island")
        async def island():
            if not self.frame_origin:
                raise HTTPException(404)
            tag = f'<main data-panel-origin="{escape(self.frame_origin, quote=True)}">'.encode()
            return Response(island_page.replace(b"<main>", tag, 1), media_type="text/html")

        @app.get("/review.js")
        async def review_js():
            return Response(script, media_type="text/javascript")

        @app.get("/review.css")
        async def review_css():
            return Response(style, media_type="text/css")

        @app.get("/icons.svg")
        async def review_icons():
            return Response(icons, media_type="image/svg+xml")

        @app.post("/api/pair")
        async def pair(body: dict[str, str]):
            code = body.get("code", "")
            ticket = self.pair_directory / sha256(code.encode()).hexdigest()
            try:
                created = ticket.stat().st_mtime
                ticket.unlink()
            except FileNotFoundError:
                created = 0
            if time.time() - created >= PAIR_SECONDS:
                raise HTTPException(410, "This pairing link has expired or has already been used.")
            token = secrets.token_urlsafe(32)
            self._save_devices(self.devices | {sha256(token.encode()).hexdigest()})
            response = JSONResponse({"ok": True})
            response.set_cookie(self.cookie, token, httponly=True, secure=self.secure, samesite="strict",
                                max_age=365 * 24 * 3600, path="/")
            return response

        @app.get("/api/requests")
        async def list_requests(request: Request):
            self._check_device(request)
            now = time.monotonic()
            return {"requests": [{"id": key, **item.data, "seconds_left": round(item.expires - now)}
                                 for key, item in self.pending.items()
                                 if item.expires > now and not item.decision.done()]}

        @app.post("/api/requests/{key}")
        async def resolve(key: str, body: dict[str, str], request: Request):
            self._check_device(request)
            item = self.pending.get(key)
            if not item or item.expires <= time.monotonic() or item.decision.done():
                raise HTTPException(409, "This request is no longer waiting for a decision.")
            decision = body.get("decision")
            if not any(choice["id"] == decision for choice in item.data["choices"]):
                raise HTTPException(422, "Choose one of the actions shown on this request.")
            item.decision.set_result(None if decision == "defer" else decision)
            return {"ok": True}

        return app


def from_environment():
    directory = Path(os.environ.get("DOCKLY_APPROVALS_STATE", str(Path.home() / ".dockly"))).expanduser()
    origin = os.environ.get("DOCKLY_APPROVALS_URL")
    if origin:
        return Approvals(origin, directory)
    try:
        origin = (directory / "local-approval-origin").read_text().strip()
        if urlsplit(origin).scheme != "http":
            raise ValueError("The saved local approval origin must use HTTP")
        return Approvals(origin, directory)
    except FileNotFoundError:
        return None
    except (OSError, ValueError) as error:
        print(f"[dockly] local Codex approvals disabled: {error}", flush=True)
        return None
