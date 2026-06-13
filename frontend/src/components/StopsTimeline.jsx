const KIND_LABEL = {
  pickup: "PICKUP",
  dropoff: "DROP-OFF",
  fuel: "FUEL",
  rest: "10-HR REST",
  break: "BREAK",
  restart: "34-HR RESTART",
};

function fmtTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function fmtDuration(hrs) {
  if (hrs >= 1) return `${hrs} hr`;
  return `${Math.round(hrs * 60)} min`;
}

export default function StopsTimeline({ data }) {
  return (
    <section className="timeline-card no-print">
      <div className="card-head">
        <h2>Schedule of stops</h2>
        <span className="card-sub">{data.stops.length} stops en route</span>
      </div>
      <ol className="timeline">
        <li className="tl-item" data-kind="start">
          <span className="tl-time">{fmtTime(data.summary.start)}</span>
          <span className="tl-badge" data-kind="start">
            START
          </span>
          <span className="tl-label">Depart {data.locations.current.name}</span>
          <span className="tl-mile">mile 0</span>
        </li>
        {data.stops.map((stop, i) => (
          <li className="tl-item" key={i} data-kind={stop.type}>
            <span className="tl-time">{fmtTime(stop.start)}</span>
            <span className="tl-badge" data-kind={stop.type}>
              {KIND_LABEL[stop.type] || stop.type}
            </span>
            <span className="tl-label">
              {stop.label}
              <small> · {fmtDuration(stop.duration_hours)}</small>
            </span>
            <span className="tl-mile">mile {Math.round(stop.mile).toLocaleString()}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
