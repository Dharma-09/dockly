"""Read projects, recent chats, and live activity from the local Codex App Server."""
import asyncio
import hashlib
import itertools
import json
import math
import os
import re
import shutil
import time
from pathlib import Path
from urllib.parse import urlsplit

from websockets import unix_connect
from websockets.exceptions import WebSocketException

from . import __version__

_CHAT_ID = re.compile(r"[A-Za-z0-9_-]{1,100}")
_BUNDLED_CLI = Path("/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex")
_ACTIVITY_ORDER = {"approval": 0, "input": 1, "systemError": 2, "active": 3}
_cache_lock = asyncio.Lock()
_cache = {"until": 0.0, "data": {"status": "offline", "chats": []}}
_limits_lock = asyncio.Lock()
_limits_cache = {"until": 0.0, "data": {"status": "offline", "windows": []}}
_retry_proxy_at = 0.0


class _RequestRejected(RuntimeError):
    pass


async def _rpc(send, receive, method, params=None, request_id=None):
    message = {"method": method}
    if params is not None:
        message["params"] = params
    if request_id is not None:
        message["id"] = request_id
    await send(json.dumps(message))
    if request_id is None:
        return None
    while line := await receive():
        result = json.loads(line)
        if result.get("id") != request_id or "method" in result:
            continue
        if "result" in result:
            return result["result"]
        raise _RequestRejected(f"Codex app-server rejected {method}")
    raise RuntimeError("Codex app-server disconnected")


async def _query(cli, mode, reader):
    process = await asyncio.create_subprocess_exec(cli, "app-server", mode, limit=2_000_000,
                                                   stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
                                                   stderr=asyncio.subprocess.DEVNULL)
    async def send(message):
        process.stdin.write((message + "\n").encode())
        await process.stdin.drain()

    try:
        return await asyncio.wait_for(_read(send, process.stdout.readline, reader), timeout=8)
    finally:
        process.stdin.close()
        try:
            await asyncio.wait_for(process.wait(), timeout=1)
        except asyncio.TimeoutError:
            try:
                process.kill()
            except ProcessLookupError:
                pass
            await process.wait()


async def _read(send, receive, reader):
    ids = itertools.count(1)

    async def request(method, params=None):
        return await _rpc(send, receive, method, params, next(ids))

    await request("initialize", {"clientInfo": {"name": "dockly", "title": "Dockly", "version": __version__}})
    await _rpc(send, receive, "initialized")
    return await reader(request)


async def _live_query(path):
    async with unix_connect(str(path), open_timeout=2, close_timeout=1, max_size=2_000_000) as session:
        return await asyncio.wait_for(_read(session.send, session.recv, lambda request: _index(request, live=True)), timeout=8)


def _cli_path():
    return shutil.which("codex") or (str(_BUNDLED_CLI) if _BUNDLED_CLI.is_file() else None)


def _chat_id(value):
    return value if isinstance(value, str) and _CHAT_ID.fullmatch(value) else None


def _thread_state(chat):
    status = chat.get("status") or {}
    flags = status.get("activeFlags") or []
    return "approval" if "waitingOnApproval" in flags else "input" if "waitingOnUserInput" in flags else status.get("type")


def _path(value):
    return value.replace("\\", "/").rstrip("/") if isinstance(value, str) else ""


def _repository(value):
    if not isinstance(value, str):
        return ""
    try:
        if "://" in value:
            url = urlsplit(value)
            if url.scheme not in ("https", "http", "ssh", "git") or not url.hostname:
                return ""
            host, path = url.hostname, url.path
        else:
            match = re.fullmatch(r"(?:[^@/]+@)?([\w.-]+):([^?#]+)", value)
            if not match:
                return ""
            host, path = match.groups()
        path = path.strip("/").removesuffix(".git")
        return f"{host.lower()}/{path}" if "/" in path else ""
    except ValueError:
        return ""


async def _optional(request, method, params=None):
    try:
        return await request(method, params)
    except _RequestRejected:
        return None


async def _index(request, live):
    listing = await request("thread/list", {
        "limit": 48, "sortKey": "updated_at", "useStateDbOnly": True,
        "sourceKinds": ["appServer", "cli", "vscode"], "currentAccountOnly": True,
    })
    recent = listing.get("data", [])
    projects = (await _optional(request, "project/list", {"limit": 48}) or {}).get("data", [])
    activity = []
    more_activity = False
    if live:
        loaded = await _optional(request, "thread/loaded/list", {"limit": 48})
        if loaded is None:
            activity = [chat for chat in recent if _thread_state(chat) in _ACTIVITY_ORDER]
            more_activity = True
        else:
            more_activity = bool(loaded.get("nextCursor"))
            summaries = {chat.get("id"): chat for chat in recent}
            for thread_id in loaded.get("data", []):
                if not _chat_id(thread_id):
                    continue
                chat = summaries.get(thread_id)
                if chat is None:
                    reply = await _optional(request, "thread/read", {"threadId": thread_id, "includeTurns": False})
                    chat = (reply or {}).get("thread")
                    more_activity = more_activity or chat is None
                if chat and _thread_state(chat) in _ACTIVITY_ORDER:
                    activity.append(chat)
    return _deck(recent, projects, activity, live, more_activity)


def _deck(recent, registered, activity, live, more_activity):
    projects = {}
    roots = []
    for project in registered:
        ident, name = project.get("id"), project.get("name")
        if not isinstance(ident, str) or not isinstance(name, str) or not name.strip():
            continue
        key = "project:" + ident
        projects[key] = {"id": key, "name": name[:90], "chats": []}
        roots.extend((path, key) for item in project.get("roots", []) if (path := _path(item.get("path"))))
    roots.sort(key=lambda entry: -len(entry[0]))

    by_id = {chat["id"]: chat for chat in [*recent, *activity] if _chat_id(chat.get("id"))}
    entries = {}
    for chat_id, chat in by_id.items():
        source = chat.get("source")
        subagent = source.get("subAgent") if isinstance(source, dict) else None
        spawned = subagent.get("thread_spawn") if isinstance(subagent, dict) else None
        spawned = spawned if isinstance(spawned, dict) else {}
        parent_id = _chat_id(chat.get("parentThreadId")) or _chat_id(spawned.get("parent_thread_id"))
        parent = by_id.get(parent_id, {})
        agent = chat.get("agentNickname") or spawned.get("agent_nickname") or chat.get("agentRole") or spawned.get("agent_role")
        agent = str(agent or "Subagent")[:80] if subagent or parent_id else None
        workspace = _path(chat.get("cwd") or parent.get("cwd"))
        git = chat.get("gitInfo") or parent.get("gitInfo") or {}
        registered_id = chat.get("projectId") or parent.get("projectId")
        key = "project:" + registered_id if isinstance(registered_id, str) else ""
        if not key:
            key = next((ident for root, ident in roots if workspace == root or workspace.startswith(root + "/")), "")
        if key not in projects:
            origin = _repository(git.get("originUrl"))
            group = origin or workspace
            name = group.rsplit("/", 1)[-1] or "Unassigned"
            key = key or "workspace:" + hashlib.sha256(group.encode()).hexdigest()[:24]
            projects.setdefault(key, {"id": key, "name": name[:90], "chats": []})
        project = projects[key]
        title = str(chat.get("name") or agent or "Untitled chat")[:120]
        entry = {"id": chat_id, "title": title, "state": _thread_state(chat) if live else None, "project": project["name"]}
        if isinstance(git.get("branch"), str):
            entry["branch"] = git["branch"][:80]
        if agent:
            entry["agent"] = agent
        if parent.get("name"):
            entry["parent"] = str(parent["name"])[:120]
        entries[chat_id] = entry
        project["chats"].append(entry)

    recent_chats = [entries[chat["id"]] for chat in recent if chat.get("id") in entries]
    active_chats = [entries[chat["id"]] for chat in activity if chat.get("id") in entries]
    active_chats.sort(key=lambda chat: _ACTIVITY_ORDER[chat["state"]])
    return {"status": "ready", "chats": recent_chats[:12], "projects": list(projects.values()),
            "activity": active_chats, "activity_source": "live" if live else "history", "more_activity": more_activity}


async def chats():
    global _retry_proxy_at
    async with _cache_lock:
        if time.monotonic() < _cache["until"]:
            return _cache["data"]
        cli = _cli_path()
        data = {"status": "unavailable" if cli is None else "offline", "chats": [],
                "projects": [], "activity": [], "activity_source": "offline"}
        home = Path(os.environ.get("CODEX_HOME") or Path.home() / ".codex").expanduser()
        socket_path = home / "app-server-control" / "app-server-control.sock"
        if socket_path.is_socket():
            try:
                data = await _live_query(socket_path)
            except (OSError, RuntimeError, ValueError, asyncio.TimeoutError, WebSocketException):
                _retry_proxy_at = time.monotonic() + 24
        if cli and data["status"] != "ready":
            attempts = ("proxy", "--stdio") if time.monotonic() >= _retry_proxy_at else ("--stdio",)
            for mode in attempts:
                try:
                    data = await _query(cli, mode, lambda request, live=mode == "proxy": _index(request, live))
                except (OSError, RuntimeError, ValueError, asyncio.TimeoutError):
                    if mode == "proxy":
                        _retry_proxy_at = time.monotonic() + 24
                    continue
                break
        _cache.update(until=time.monotonic() + 5, data=data)
        return data


def _usage_summary(result):
    buckets = result.get("rateLimitsByLimitId") or {}
    main = buckets.get("codex") or result.get("rateLimits") or {}
    windows = []
    for bucket in [main, *(value for name, value in buckets.items() if name != "codex" and value != main)]:
        for field in ("primary", "secondary"):
            window = bucket.get(field) or {}
            used = window.get("usedPercent")
            if isinstance(used, (int, float)) and math.isfinite(used):
                windows.append({"label": bucket.get("limitName"), "used": max(0, min(100, used)),
                                "minutes": window.get("windowDurationMins"), "resets_at": window.get("resetsAt")})
    credits = (result.get("rateLimitResetCredits") or {}).get("availableCount")
    return {"status": "ready", "windows": windows, "reset_credits": credits}


async def usage_limits():
    async with _limits_lock:
        if time.monotonic() < _limits_cache["until"]:
            return _limits_cache["data"]
        cli = _cli_path()
        data = {"status": "offline" if cli else "unavailable", "windows": []}
        if cli:
            try:
                data = _usage_summary(await _query(cli, "--stdio", lambda request: request("account/rateLimits/read")))
            except (OSError, RuntimeError, ValueError, asyncio.TimeoutError):
                pass
        _limits_cache.update(until=time.monotonic() + 60, data=data)
        return data
