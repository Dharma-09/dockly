"""Weather + "where am I" for the Weather widget, fetched by the PC (not the phone).

The phone may have no internet of its own (USB mode) or block requests from a plain-http page, so the agent asks
Open-Meteo and returns the result. Location can come from Settings (city -> lat/lon) or, with "Use this PC's location",
from the PC's public IP (city-level accuracy, no GPS). Results are cached so the phone can poll freely.
"""
import json
import time
import urllib.parse
import urllib.request

_UA = "Dockly/1 (+https://github.com/Dharma-09/dockly)"
_cache: dict = {}


def _get(url: str, timeout: float = 8.0):
    req = urllib.request.Request(url, headers={"User-Agent": _UA, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:   # noqa: S310 - fixed https hosts only
        return json.loads(r.read().decode("utf-8", "replace"))


def _cached(key, ttl, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < ttl:
        return hit[1]
    try:
        val = fn()
    except Exception:
        return hit[1] if hit else None      # network blip: keep showing the last good value
    _cache[key] = (time.time(), val)
    return val


def locate():
    """{city, lat, lon} from this PC's public IP, or None."""
    def go():
        for url, parse in (
            ("https://ipwho.is/", lambda j: j if j.get("success") else None),
            ("https://ipapi.co/json/", lambda j: {"city": j.get("city"), "latitude": j.get("latitude"), "longitude": j.get("longitude")} if j.get("latitude") is not None else None),
        ):
            try:
                j = parse(_get(url))
            except Exception:
                continue
            if j and j.get("latitude") is not None:
                return {"city": j.get("city") or "", "lat": round(float(j["latitude"]), 3), "lon": round(float(j["longitude"]), 3)}
        raise RuntimeError("no location service reachable")
    return _cached("geo", 6 * 3600, go)


def geocode(query: str):
    """City name -> {city, country, lat, lon}, or None."""
    q = query.strip()[:80]
    if not q:
        return None
    def go():
        j = _get("https://geocoding-api.open-meteo.com/v1/search?count=1&name=" + urllib.parse.quote(q))
        hit = (j.get("results") or [None])[0]
        if not hit:
            return {}
        return {"city": hit["name"], "country": hit.get("country", ""), "lat": round(hit["latitude"], 3), "lon": round(hit["longitude"], 3)}
    return _cached("q:" + q.lower(), 24 * 3600, go) or None


def forecast(lat: float, lon: float, fahrenheit: bool = False):
    """{temp, code, high, low, day} for a spot, or None. day: True in daylight, False at night."""
    lat, lon = round(max(-90.0, min(90.0, lat)), 3), round(max(-180.0, min(180.0, lon)), 3)
    unit = "&temperature_unit=fahrenheit" if fahrenheit else ""
    def go():
        j = _get("https://api.open-meteo.com/v1/forecast?latitude=%s&longitude=%s&current=temperature_2m,weather_code,is_day"
                 "&daily=temperature_2m_max,temperature_2m_min&timezone=auto%s" % (lat, lon, unit))
        return {"temp": j["current"]["temperature_2m"], "code": j["current"]["weather_code"],
                "high": j["daily"]["temperature_2m_max"][0], "low": j["daily"]["temperature_2m_min"][0],
                "day": bool(j["current"].get("is_day", 1))}
    return _cached(("wx", lat, lon, fahrenheit), 600, go)
