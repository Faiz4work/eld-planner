import { useState } from "react";
import { planTrip } from "./api.js";
import TripForm from "./components/TripForm.jsx";
import RouteMap from "./components/RouteMap.jsx";
import SummaryStats from "./components/SummaryStats.jsx";
import StopsTimeline from "./components/StopsTimeline.jsx";
import LogBook from "./components/LogBook.jsx";

export default function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  async function handlePlan(form) {
    setLoading(true);
    setError(null);
    try {
      const result = await planTrip(form);
      setData(result);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="shell">
      <header className="topbar no-print">
        <div className="brand">
          <span className="brand-mark">LH</span>
          <div className="brand-text">
            <h1>
              LONGHAUL<span className="brand-dot">·</span>HOS
            </h1>
            <p>Trip planner &amp; ELD daily logs — FMCSA Part 395</p>
          </div>
        </div>
        <div className="topbar-meta">
          <span className="meta-chip">Property carrier</span>
          <span className="meta-chip">70 hr / 8 day</span>
        </div>
      </header>

      <main className="layout">
        <aside className="sidebar no-print">
          <TripForm onSubmit={handlePlan} loading={loading} />
          {error && (
            <div className="error-box" role="alert">
              <strong>Couldn&rsquo;t plan this trip.</strong>
              <span>{error}</span>
            </div>
          )}
          <div className="rules-card">
            <h3>Rules applied</h3>
            <ul>
              <li>11-hr driving limit / 14-hr duty window</li>
              <li>30-min break after 8 hrs driving</li>
              <li>10-hr daily reset (sleeper berth)</li>
              <li>70-hr/8-day cycle · 34-hr restart</li>
              <li>Fuel at least every 1,000 mi (30 min)</li>
              <li>1 hr each for pickup &amp; drop-off</li>
            </ul>
          </div>
        </aside>

        <section className="content">
          {!data && !loading && (
            <div className="empty-state no-print">
              <div className="empty-grid" aria-hidden="true">
                {Array.from({ length: 24 }).map((_, i) => (
                  <span key={i} />
                ))}
              </div>
              <h2>Plan a haul to see the route &amp; logs</h2>
              <p>
                Enter your current position, pickup and drop-off. The planner routes the
                trip, schedules every break, fuel stop and rest the FMCSA rules require,
                then draws each day&rsquo;s log sheet for you.
              </p>
            </div>
          )}

          {loading && (
            <div className="loading-state no-print" aria-live="polite">
              <div className="road">
                <div className="truck">🚛</div>
              </div>
              <p>Routing &amp; building your duty schedule…</p>
            </div>
          )}

          {data && !loading && (
            <>
              <SummaryStats data={data} />
              <RouteMap data={data} />
              <StopsTimeline data={data} />
              <LogBook data={data} />
            </>
          )}
        </section>
      </main>

      <footer className="footer no-print">
        Routing © OSRM &amp; OpenStreetMap contributors · Built with Django + React.
      </footer>
    </div>
  );
}
