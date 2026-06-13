# LONGHAUL · HOS — Trip Planner & ELD Daily Logs

Full-stack app (Django + React) that takes trip details and produces:

1. **A route map** (current location → pickup → drop-off) with every required
   stop pinned on the route: fuel stops, 30-minute breaks, 10-hour daily rests,
   34-hour restarts, pickup and drop-off.
2. **FMCSA Driver's Daily Log sheets**, drawn automatically — one per calendar
   day, with the duty-status line, per-row totals, remarks, and mileage.

## Inputs

| Field | Meaning |
|---|---|
| Current location | Where the driver is now |
| Pickup location | Where the load is picked up (1 hr on duty) |
| Drop-off location | Where the load is delivered (1 hr on duty) |
| Current cycle used (hrs) | Hours already used in the 70 hr / 8 day cycle |
| Trip starts | Optional start date/time (home-terminal time) |

## HOS rules implemented (49 CFR Part 395, property carrier)

- 11-hour driving limit per shift
- 14-hour driving window (on-duty work past it allowed, driving is not)
- 30-minute break after 8 cumulative hours of driving
  (an on-duty 30-min fuel stop also satisfies it)
- 10 consecutive hours off duty (sleeper berth) resets the 11/14 clocks
- 70-hour/8-day cycle; 34-hour restart taken when exhausted
- Fueling at least once every 1,000 miles (30 min, on duty)
- No adverse driving conditions assumed

## Architecture

```
api/index.py          Vercel serverless entrypoint (Django WSGI)
backend/
  config/             Django project (stateless: no DB, no sessions)
  planner/
    views.py          POST /api/plan-trip
    services/
      geocode.py      Nominatim (OpenStreetMap) geocoding — free, no key
      routing.py      OSRM public server routing — free, no key
      hos.py          HOS simulator -> duty events -> daily log sheets
frontend/             React (Vite) + Leaflet
  src/components/
    TripForm.jsx      Inputs
    RouteMap.jsx      Leaflet map, route polyline, stop markers
    StopsTimeline.jsx Chronological stop schedule
    LogSheet.jsx      SVG-drawn FMCSA daily log grid
```

The trip is simulated minute-by-minute: OSRM gives distance/duration per leg
(scaled ×1.15 for truck speeds), then the simulator drives in chunks bounded by
whichever limit binds first (11-hr driving, 14-hr window, 8-hr break clock,
70-hr cycle, or next 1,000-mile fuel point), inserting the required stop each
time. Duty events are then sliced at midnight into per-day log sheets, so every
sheet totals exactly 24 hours.

## Run locally

```bash
# backend (Python 3.11+)
pip install -r requirements.txt
cd backend && python manage.py runserver 8000

# frontend (Node 18+) — second terminal
cd frontend && npm install && npm run dev
# open http://localhost:5173  (vite proxies /api -> :8000)
```

Sanity-test the HOS engine: `cd backend && python test_hos.py`

## Deploy to Vercel

The repo is preconfigured (`vercel.json`): one project serves both the React
build (static) and Django (Python serverless function).

1. Push to GitHub.
2. Vercel → **Add New Project** → import the repo.
3. Leave framework as **Other**, no env vars needed, deploy.

`@vercel/python` reads `requirements.txt` at the repo root;
`@vercel/static-build` runs `npm run build` in `frontend/`.

## Notes & assumptions

- Free APIs (Nominatim / OSRM public servers) have fair-use rate limits — fine
  for demo traffic, swap in hosted instances for production.
- "Current cycle used" is treated as a single aggregate (the rolling 8-day
  per-day recap isn't reconstructable from one number); a 34-hour restart is
  scheduled when the 70-hr limit is reached.
- Stops are pinned to the route by interpolating the OSRM polyline at the
  simulated mile marker.
