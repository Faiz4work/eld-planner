"""FMCSA Hours-of-Service trip simulator.

Simulates a property-carrying driver (70 hr / 8 day cycle, no adverse
driving conditions) executing: current location -> pickup -> dropoff.

Rules implemented (49 CFR Part 395):
  * 11-hour driving limit per shift
  * 14-hour driving window per shift (driving prohibited after, on-duty OK)
  * 30-minute break after 8 cumulative hours of driving
    (a 30-min on-duty fuel stop also satisfies it -- breaks may be on duty)
  * 10 consecutive hours off duty resets the 11/14 clocks
  * 70-hour/8-day on-duty cycle; a 34-hour restart resets it
  * Fuel stop at least every 1,000 miles (30 min, on duty)
  * 1 hour on duty for pickup, 1 hour for dropoff

The output is a flat list of duty-status events which the view slices
into per-day ELD log sheets.
"""

from datetime import datetime, timedelta

METERS_PER_MILE = 1609.344

# Duty statuses (match the 4 rows on the paper log grid)
OFF_DUTY = "off_duty"
SLEEPER = "sleeper"
DRIVING = "driving"
ON_DUTY = "on_duty"

# Rule constants, in hours unless noted
MAX_DRIVING_PER_SHIFT = 11.0
MAX_WINDOW = 14.0
DRIVING_BEFORE_BREAK = 8.0
BREAK_DURATION = 0.5
DAILY_RESET = 10.0
CYCLE_LIMIT = 70.0
CYCLE_RESTART = 34.0
FUEL_INTERVAL_MILES = 1000.0
FUEL_STOP_HOURS = 0.5
SERVICE_HOURS = 1.0  # pickup / dropoff duration

EPS = 1e-6


class HosSimulator:
    def __init__(self, start_time: datetime, cycle_used_hours: float):
        self.t = start_time
        self.events = []
        self.stops = []

        # shift state
        self.shift_start = None        # None = between shifts (resting)
        self.shift_driving = 0.0       # hours driven this shift
        self.driving_since_break = 0.0

        # cycle + fuel state
        self.cycle_used = cycle_used_hours
        self.miles_since_fuel = 0.0
        self.total_miles = 0.0

    # ------------------------------------------------------------------ #

    def _push(self, status, hours, label, miles_driven=0.0):
        start = self.t
        end = start + timedelta(hours=hours)
        self.events.append(
            {
                "status": status,
                "start": start,
                "end": end,
                "label": label,
                "mile": round(self.total_miles, 1),
                "_miles": miles_driven,
            }
        )
        self.t = end

    def _window_used(self) -> float:
        if self.shift_start is None:
            return 0.0
        return (self.t - self.shift_start).total_seconds() / 3600.0

    def _ensure_shift(self):
        if self.shift_start is None:
            self.shift_start = self.t

    def _rest(self, hours, status, label):
        self._push(status, hours, label)
        self.shift_start = None
        self.shift_driving = 0.0
        self.driving_since_break = 0.0
        if hours >= CYCLE_RESTART:
            self.cycle_used = 0.0

    def _add_stop(self, kind, label, duration_hours):
        self.stops.append(
            {
                "type": kind,
                "label": label,
                "mile": round(self.total_miles, 1),
                "start": self.t,
                "duration_hours": duration_hours,
            }
        )

    # ------------------------------------------------------------------ #

    def on_duty_task(self, hours, label, stop_kind=None, stop_label=None):
        """Pickup, dropoff, fueling: on-duty (not driving) work.

        On-duty work past the 70-hr cycle limit is legal (only driving is
        prohibited), so no restart is forced here -- drive() handles that.
        """
        self._ensure_shift()
        if stop_kind:
            self._add_stop(stop_kind, stop_label or label, hours)
        self._push(ON_DUTY, hours, label)
        self.cycle_used += hours
        # 30+ min of consecutive non-driving time counts as the break
        if hours >= BREAK_DURATION:
            self.driving_since_break = 0.0

    def _take_daily_rest(self):
        self._add_stop("rest", "10-hr rest (daily reset)", DAILY_RESET)
        self._rest(DAILY_RESET, SLEEPER, "10-hr rest -- sleeper berth")

    def _take_cycle_restart(self):
        self._add_stop("restart", "34-hr restart (70-hr cycle reached)", CYCLE_RESTART)
        self._rest(CYCLE_RESTART, OFF_DUTY, "34-hr restart -- off duty")

    def _take_break(self):
        self._add_stop("break", "30-min rest break", BREAK_DURATION)
        self._push(OFF_DUTY, BREAK_DURATION, "30-min break -- off duty")
        self.driving_since_break = 0.0

    def drive(self, distance_miles: float, duration_hours: float, leg_label: str):
        """Drive a leg, inserting breaks/rests/fuel stops as rules require."""
        if duration_hours <= 0:
            return
        speed = distance_miles / duration_hours  # mph, from OSRM
        remaining = duration_hours

        while remaining > EPS:
            # 70-hr cycle: must have room to drive at all
            if self.cycle_used >= CYCLE_LIMIT - EPS:
                self._take_cycle_restart()
                continue

            self._ensure_shift()

            window_left = MAX_WINDOW - self._window_used()
            drive_left = MAX_DRIVING_PER_SHIFT - self.shift_driving
            if window_left <= EPS or drive_left <= EPS:
                self._take_daily_rest()
                continue

            break_left = DRIVING_BEFORE_BREAK - self.driving_since_break
            if break_left <= EPS:
                self._take_break()
                continue

            cycle_left = CYCLE_LIMIT - self.cycle_used
            to_fuel = (FUEL_INTERVAL_MILES - self.miles_since_fuel) / speed

            chunk = min(remaining, window_left, drive_left, break_left, cycle_left, to_fuel)
            if chunk <= EPS:
                # only fuel can produce a 0 here (others handled above)
                self._fuel_stop()
                continue

            miles = chunk * speed
            self._push(DRIVING, chunk, leg_label, miles_driven=miles)
            self.shift_driving += chunk
            self.driving_since_break += chunk
            self.cycle_used += chunk
            self.miles_since_fuel += miles
            self.total_miles += miles
            remaining -= chunk

            if self.miles_since_fuel >= FUEL_INTERVAL_MILES - EPS and remaining > EPS:
                self._fuel_stop()

    def _fuel_stop(self):
        self._add_stop("fuel", "Fuel stop", FUEL_STOP_HOURS)
        self.on_duty_task(FUEL_STOP_HOURS, "Fueling -- on duty")
        self.miles_since_fuel = 0.0


def simulate_trip(legs, start_time, cycle_used_hours, names):
    """legs: [leg_to_pickup, leg_to_dropoff] with distance_m / duration_s.

    Returns (events, stops, total_miles).
    """
    sim = HosSimulator(start_time, cycle_used_hours)

    leg1_miles = legs[0]["distance_m"] / METERS_PER_MILE
    leg1_hours = legs[0]["duration_s"] / 3600.0
    leg2_miles = legs[1]["distance_m"] / METERS_PER_MILE
    leg2_hours = legs[1]["duration_s"] / 3600.0

    sim.drive(leg1_miles, leg1_hours, f"Driving to pickup -- {names['pickup']}")
    sim.on_duty_task(
        SERVICE_HOURS,
        f"Pickup / loading at {names['pickup']}",
        stop_kind="pickup",
        stop_label=f"Pickup -- {names['pickup']}",
    )
    sim.drive(leg2_miles, leg2_hours, f"Driving to dropoff -- {names['dropoff']}")
    sim.on_duty_task(
        SERVICE_HOURS,
        f"Dropoff / unloading at {names['dropoff']}",
        stop_kind="dropoff",
        stop_label=f"Dropoff -- {names['dropoff']}",
    )

    return sim.events, sim.stops, sim.total_miles


def events_to_daily_logs(events, total_miles):
    """Slice duty events into per-calendar-day ELD log sheets."""
    if not events:
        return []

    day0 = events[0]["start"].date()
    last_day = events[-1]["end"].date()
    # if the trip ends exactly at midnight, don't add an empty trailing day
    if events[-1]["end"].time() == datetime.min.time() and last_day > day0:
        last_day = last_day - timedelta(days=1)

    logs = []
    day = day0
    while day <= last_day:
        day_start = datetime.combine(day, datetime.min.time())
        day_end = day_start + timedelta(days=1)

        segments = []
        miles_today = 0.0

        for ev in events:
            if ev["end"] <= day_start or ev["start"] >= day_end:
                continue
            seg_start = max(ev["start"], day_start)
            seg_end = min(ev["end"], day_end)
            start_min = (seg_start - day_start).total_seconds() / 60.0
            end_min = (seg_end - day_start).total_seconds() / 60.0
            frac = (seg_end - seg_start).total_seconds() / max(
                (ev["end"] - ev["start"]).total_seconds(), 1
            )
            if ev["status"] == DRIVING:
                # apportion an event's miles to the days it spans
                miles_today += ev.get("_miles", 0.0) * frac
            segments.append(
                {
                    "status": ev["status"],
                    "start_min": round(start_min, 2),
                    "end_min": round(end_min, 2),
                    "label": ev["label"],
                    "mile": ev["mile"],
                }
            )

        # pad the first day before trip start with off duty
        if segments and segments[0]["start_min"] > 0:
            segments.insert(
                0,
                {
                    "status": OFF_DUTY,
                    "start_min": 0,
                    "end_min": segments[0]["start_min"],
                    "label": "Off duty",
                    "mile": segments[0]["mile"],
                },
            )
        # pad the last day to midnight with off duty
        if segments and segments[-1]["end_min"] < 1440:
            segments.append(
                {
                    "status": OFF_DUTY,
                    "start_min": segments[-1]["end_min"],
                    "end_min": 1440,
                    "label": "Off duty",
                    "mile": segments[-1]["mile"],
                }
            )

        # merge adjacent segments with the same status so the drawn line
        # matches how a driver would actually fill the grid
        merged = []
        for seg in segments:
            if merged and merged[-1]["status"] == seg["status"]:
                merged[-1]["end_min"] = seg["end_min"]
            else:
                merged.append(dict(seg))

        totals = {OFF_DUTY: 0.0, SLEEPER: 0.0, DRIVING: 0.0, ON_DUTY: 0.0}
        for seg in merged:
            totals[seg["status"]] += (seg["end_min"] - seg["start_min"]) / 60.0

        logs.append(
            {
                "date": day.isoformat(),
                "segments": merged,
                "totals": {k: round(v, 2) for k, v in totals.items()},
                "miles": round(miles_today, 1),
            }
        )
        day += timedelta(days=1)

    return logs
