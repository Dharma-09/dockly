"""Read devices the user has authorized through TeamViewer's Web API."""
import json
import time
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .shortcuts import teamviewer_id

_API = "https://webapi.teamviewer.com/api/v1/"
_MAX_RESPONSE = 4 * 1024 * 1024
_MAX_PAGES = 10


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _fetch(path, token, deadline):
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise TimeoutError()
    request = Request(_API + path, headers={"Accept": "application/json"})
    request.add_unredirected_header("Authorization", "Bearer " + token)
    with build_opener(_NoRedirect()).open(request, timeout=remaining) as response:
        data = response.read(_MAX_RESPONSE + 1)
    if len(data) > _MAX_RESPONSE:
        raise ValueError("device list too large")
    result = json.loads(data)
    if not isinstance(result, dict):
        raise ValueError("invalid device list")
    return result


def _add_devices(found, entries, *, managed):
    if not isinstance(entries, list):
        raise ValueError("invalid device entries")
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        if managed:
            target = teamviewer_id(entry.get("teamviewerId"))
            label = entry.get("name")
        else:
            remote = entry.get("remotecontrol_id")
            target = teamviewer_id(entry.get("teamviewer_id")) or teamviewer_id(
                remote.removeprefix("r") if isinstance(remote, str) else None)
            label = entry.get("alias")
        if not target:
            continue
        label = label.strip()[:40] if isinstance(label, str) else ""
        if target in found and not label:
            continue
        found[target] = {"target": target, "label": label or f"Device ending in {target[-4:]}"}


def list_devices(token):
    """Fetch bookmarked and directly managed devices, with no account writes."""
    deadline = time.monotonic() + 10
    found = {}
    granted = False
    incomplete = False
    upstream_error = False

    for managed, path, key in (
        (False, "devices", "devices"),
        (True, "managed/devices", "resources"),
    ):
        cursors = set()
        query = ""
        for _ in range(_MAX_PAGES if managed else 1):
            try:
                page = _fetch(path + query, token, deadline)
                _add_devices(found, page.get(key), managed=managed)
                granted = True
            except HTTPError as error:
                if error.code not in (401, 403):
                    upstream_error = True
                incomplete |= bool(query)
                break
            except (OSError, ValueError):
                upstream_error = True
                break
            cursor = page.get("nextPaginationToken") if managed else None
            if not cursor:
                break
            if not isinstance(cursor, str) or len(cursor) > 2048 or cursor in cursors:
                incomplete = True
                break
            cursors.add(cursor)
            query = "?" + urlencode({"paginationToken": cursor})
        else:
            incomplete = True

    if not granted:
        if upstream_error:
            raise ConnectionError("TeamViewer’s device API is unavailable. Try again or open TeamViewer.")
        raise PermissionError("TeamViewer did not grant access. Use a personal script token with device-list read permissions.")
    devices = sorted(found.values(), key=lambda d: (d["label"].casefold(), d["target"]))
    return {"devices": devices, "incomplete": incomplete or upstream_error}
