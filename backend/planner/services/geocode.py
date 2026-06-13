"""Geocoding via the free Nominatim (OpenStreetMap) API."""

import requests

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"
HEADERS = {"User-Agent": "ELD-Trip-Planner/1.0 (full-stack assessment)"}


class GeocodeError(Exception):
    pass


def geocode(query: str) -> dict:
    """Resolve a free-text place name to {name, lat, lng}."""
    try:
        resp = requests.get(
            NOMINATIM_URL,
            params={"q": query, "format": "json", "limit": 1, "addressdetails": 1},
            headers=HEADERS,
            timeout=8,
        )
        resp.raise_for_status()
        results = resp.json()
    except requests.RequestException as exc:
        raise GeocodeError(f"Geocoding service unavailable for '{query}'") from exc

    if not results:
        raise GeocodeError(f"Could not find location: '{query}'")

    top = results[0]
    address = top.get("address", {})
    city = (
        address.get("city")
        or address.get("town")
        or address.get("village")
        or address.get("county")
        or top["display_name"].split(",")[0]
    )
    state = address.get("state", "")
    short_name = f"{city}, {state}" if state else city

    return {
        "name": short_name,
        "full_name": top["display_name"],
        "lat": float(top["lat"]),
        "lng": float(top["lon"]),
    }
