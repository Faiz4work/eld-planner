"""Driving routes via the free OSRM public server."""

import math

import requests

OSRM_URL = "https://router.project-osrm.org/route/v1/driving"
HEADERS = {"User-Agent": "ELD-Trip-Planner/1.0 (full-stack assessment)"}

METERS_PER_MILE = 1609.344

# OSRM's car profile is tuned for passenger cars. A loaded tractor-trailer
# averages noticeably slower, so durations are scaled to a realistic
# truck pace before the HOS simulation runs.
TRUCK_DURATION_FACTOR = 1.15


class RoutingError(Exception):
    pass


def get_route(points: list[dict]) -> dict:
    """Route through [current, pickup, dropoff].

    Returns total distance/duration, per-leg breakdowns, and the full
    geometry as a list of [lat, lng] pairs.
    """
    coords = ";".join(f"{p['lng']},{p['lat']}" for p in points)
    try:
        resp = requests.get(
            f"{OSRM_URL}/{coords}",
            params={"overview": "full", "geometries": "geojson", "steps": "false"},
            headers=HEADERS,
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
    except requests.RequestException as exc:
        raise RoutingError("Routing service unavailable, please try again") from exc

    if data.get("code") != "Ok" or not data.get("routes"):
        raise RoutingError(
            "No drivable route found between these locations. "
            "Make sure all locations are road-accessible (and on the same landmass)."
        )

    route = data["routes"][0]
    geometry = [[lat, lng] for lng, lat in route["geometry"]["coordinates"]]

    legs = []
    for leg in route["legs"]:
        legs.append(
            {
                "distance_m": leg["distance"],
                "duration_s": leg["duration"] * TRUCK_DURATION_FACTOR,
            }
        )

    return {
        "distance_m": route["distance"],
        "duration_s": route["duration"] * TRUCK_DURATION_FACTOR,
        "geometry": geometry,
        "legs": legs,
    }


def _haversine_m(a: list, b: list) -> float:
    lat1, lng1, lat2, lng2 = map(math.radians, [a[0], a[1], b[0], b[1]])
    dlat = lat2 - lat1
    dlng = lng2 - lng1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlng / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def build_distance_index(geometry: list) -> list[float]:
    """Cumulative meters at each geometry vertex, for interpolating stops."""
    cumulative = [0.0]
    for i in range(1, len(geometry)):
        cumulative.append(cumulative[-1] + _haversine_m(geometry[i - 1], geometry[i]))
    return cumulative


def point_at_distance(geometry: list, cumulative: list[float], meters: float) -> list:
    """[lat, lng] at a given distance along the route polyline."""
    if meters <= 0:
        return geometry[0]
    if meters >= cumulative[-1]:
        return geometry[-1]

    # binary search for the segment containing `meters`
    lo, hi = 0, len(cumulative) - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if cumulative[mid] < meters:
            lo = mid + 1
        else:
            hi = mid
    i = max(1, lo)
    seg_len = cumulative[i] - cumulative[i - 1]
    t = 0.0 if seg_len == 0 else (meters - cumulative[i - 1]) / seg_len
    lat = geometry[i - 1][0] + t * (geometry[i][0] - geometry[i - 1][0])
    lng = geometry[i - 1][1] + t * (geometry[i][1] - geometry[i - 1][1])
    return [lat, lng]
