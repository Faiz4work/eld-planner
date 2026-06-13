function fmtDate(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function SummaryStats({ data }) {
  const s = data.summary;
  const stats = [
    { label: "Total distance", value: s.total_miles.toLocaleString(), unit: "mi" },
    { label: "Driving time", value: s.driving_hours.toFixed(1), unit: "hrs" },
    { label: "Log sheets", value: s.total_days, unit: "days" },
    { label: "Fuel stops", value: s.fuel_stops, unit: "" },
    { label: "Rests & breaks", value: s.rest_stops, unit: "" },
    { label: "Cycle after trip", value: s.cycle_used_after.toFixed(1), unit: "/ 70 hrs" },
  ];

  return (
    <section className="summary no-print">
      <div className="summary-route">
        <span className="route-point">{data.locations.current.name}</span>
        <span className="route-arrow">⟶</span>
        <span className="route-point pickup">{data.locations.pickup.name}</span>
        <span className="route-arrow">⟶</span>
        <span className="route-point drop">{data.locations.dropoff.name}</span>
      </div>
      <div className="summary-window">
        <span>{fmtDate(s.start)}</span> — <span>{fmtDate(s.end)}</span>
      </div>
      <div className="stat-grid">
        {stats.map((st) => (
          <div className="stat" key={st.label}>
            <span className="stat-value">
              {st.value} <small>{st.unit}</small>
            </span>
            <span className="stat-label">{st.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
