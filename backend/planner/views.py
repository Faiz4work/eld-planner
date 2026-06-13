import json
from datetime import datetime

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .services import hos, routing
from .services.geocode import GeocodeError, geocode
from .services.routing import RoutingError

METERS_PER_MILE = 1609.344


def health(request):
    return JsonResponse({"status": "ok"})


def _bad_request(message, status=400):
    return JsonResponse({"error": message}, status=status)


@csrf_exempt
@require_POST
def plan_trip(request):
    try:
        body = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return _bad_request("Invalid JSON body")

    current = (body.get("current_location") or "").strip()
    pickup = (body.get("pickup_location") or "").strip()
    dropoff = (body.get("dropoff_location") or "").strip()
    if not (current and pickup and dropoff):
        return _bad_request("current_location, pickup_location and dropoff_location are required")

    try:
        cycle_used = float(body.get("cycle_used_hours", 0))
    except (TypeError, ValueError):
        return _bad_request("cycle_used_hours must be a number")
    if not 0 <= cycle_used <= 70:
        return _bad_request("cycle_used_hours must be between 0 and 70")

    start_raw = body.get("start_time")
    if start_raw:
        try:
            start_time = datetime.fromisoformat(start_raw)
        except ValueError:
            return _bad_request("start_time must be ISO format, e.g. 2026-06-12T08:00")
    else:
        today = datetime.now().date()
        start_time = datetime.combine(today, datetime.min.time()).replace(hour=8)

    # 1. Geocode the three locations
    try:
        loc_current = geocode(current)
        loc_pickup = geocode(pickup)
        loc_dropoff = geocode(dropoff)
    except GeocodeError as exc:
        return _bad_request(str(exc))

    # 2. Route current -> pickup -> dropoff
    try:
        route = routing.get_route([loc_current, loc_pickup, loc_dropoff])
    except RoutingError as exc:
        return _bad_request(str(exc), status=502)

    # 3. Simulate the trip under HOS rules
    names = {"pickup": loc_pickup["name"], "dropoff": loc_dropoff["name"]}
    events, stops, total_miles = hos.simulate_trip(
        route["legs"], start_time, cycle_used, names
    )
    logs = hos.events_to_daily_logs(events, total_miles)

    # 4. Pin each stop onto the route geometry by its mile marker
    cumulative = routing.build_distance_index(route["geometry"])
    for stop in stops:
        point = routing.point_at_distance(
            route["geometry"], cumulative, stop["mile"] * METERS_PER_MILE
        )
        stop["lat"], stop["lng"] = point[0], point[1]
        stop["start"] = stop["start"].isoformat()

    driving_hours = sum(
        (e["end"] - e["start"]).total_seconds() / 3600.0
        for e in events
        if e["status"] == hos.DRIVING
    )
    trip_start = events[0]["start"]
    trip_end = events[-1]["end"]

    return JsonResponse(
        {
            "locations": {
                "current": loc_current,
                "pickup": loc_pickup,
                "dropoff": loc_dropoff,
            },
            "route": {
                "geometry": route["geometry"],
                "distance_miles": round(route["distance_m"] / METERS_PER_MILE, 1),
                "duration_hours": round(route["duration_s"] / 3600.0, 2),
            },
            "stops": stops,
            "logs": logs,
            "summary": {
                "total_miles": round(total_miles, 1),
                "driving_hours": round(driving_hours, 2),
                "total_days": len(logs),
                "start": trip_start.isoformat(),
                "end": trip_end.isoformat(),
                "fuel_stops": sum(1 for s in stops if s["type"] == "fuel"),
                "rest_stops": sum(1 for s in stops if s["type"] in ("rest", "restart", "break")),
                "cycle_used_after": round(
                    min(70.0, cycle_used)
                    if not events
                    else _final_cycle(events, cycle_used),
                    2,
                ),
            },
        }
    )


def _final_cycle(events, cycle_used):
    """Recompute final cycle hours: on-duty + driving since last 34h restart."""
    cycle = cycle_used
    for e in events:
        hours = (e["end"] - e["start"]).total_seconds() / 3600.0
        if e["status"] in (hos.DRIVING, hos.ON_DUTY):
            cycle += hours
        elif hours >= hos.CYCLE_RESTART:
            cycle = 0.0
    return cycle
