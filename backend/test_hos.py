"""Quick sanity test of the HOS simulator (run: python test_hos.py)."""

from datetime import datetime

from planner.services import hos

# Synthetic: 200 mi to pickup (4h), 2200 mi to dropoff (44h @ 50 mph)
# -> multi-day trip with fuel stops, daily rests, and a 70-hr cycle hit
legs = [
    {"distance_m": 200 * 1609.344, "duration_s": 4 * 3600},
    {"distance_m": 2200 * 1609.344, "duration_s": 44 * 3600},
]
start = datetime(2026, 6, 12, 8, 0)
events, stops, total_miles = hos.simulate_trip(
    legs, start, 20.0, {"pickup": "Chicago, IL", "dropoff": "Los Angeles, CA"}
)

print(f"total miles: {total_miles:.0f}")
print("--- EVENTS ---")
for e in events:
    h = (e["end"] - e["start"]).total_seconds() / 3600
    print(
        f"{e['start']:%a %m-%d %H:%M} -> {e['end']:%a %m-%d %H:%M}  "
        f"{e['status']:<9} {h:5.2f}h  mile {e['mile']:7.1f}  {e['label']}"
    )

print("--- STOPS ---")
for s in stops:
    print(f"{s['start']:%a %m-%d %H:%M}  {s['type']:<8} mile {s['mile']:7.1f}  {s['label']}")

logs = hos.events_to_daily_logs(events, total_miles)
print("--- DAILY LOGS ---")
for lg in logs:
    t = lg["totals"]
    print(
        f"{lg['date']}  miles={lg['miles']:6.1f}  off={t['off_duty']:5.2f} "
        f"slp={t['sleeper']:5.2f} drv={t['driving']:5.2f} on={t['on_duty']:5.2f}  "
        f"sum={sum(t.values()):.2f}"
    )

# --- assertions: every day must sum to 24h; no shift may exceed limits ---
for lg in logs:
    assert abs(sum(lg["totals"].values()) - 24.0) < 0.01, f"day {lg['date']} != 24h"

shift_drive = 0.0
since_break = 0.0
window_start = None
for e in events:
    h = (e["end"] - e["start"]).total_seconds() / 3600
    if e["status"] in (hos.OFF_DUTY, hos.SLEEPER) and h >= 10:
        shift_drive = 0.0
        since_break = 0.0
        window_start = None
        continue
    if e["status"] in (hos.OFF_DUTY, hos.SLEEPER) and h >= 0.5:
        since_break = 0.0
        continue
    if window_start is None and e["status"] in (hos.DRIVING, hos.ON_DUTY):
        window_start = e["start"]
    if e["status"] == hos.ON_DUTY and h >= 0.5:
        since_break = 0.0
    if e["status"] == hos.DRIVING:
        shift_drive += h
        since_break += h
        window_h = (e["end"] - window_start).total_seconds() / 3600
        assert shift_drive <= 11.001, f"11h driving violated: {shift_drive}"
        assert since_break <= 8.001, f"8h break rule violated: {since_break}"
        assert window_h <= 14.001, f"14h window violated: {window_h}"

print("ALL ASSERTIONS PASSED")
