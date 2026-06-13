import LogSheet from "./LogSheet.jsx";

export default function LogBook({ data }) {
  const trip = {
    from: data.locations.current.name,
    to: data.locations.dropoff.name,
  };

  return (
    <section className="logbook">
      <div className="card-head no-print">
        <h2>Daily log sheets</h2>
        <div className="logbook-actions">
          <span className="card-sub">
            {data.logs.length} sheet{data.logs.length > 1 ? "s" : ""} — one per day
          </span>
          <button className="print-btn" type="button" onClick={() => window.print()}>
            Print / save PDF
          </button>
        </div>
      </div>
      <div className="log-stack">
        {data.logs.map((log, i) => (
          <LogSheet
            key={log.date}
            log={log}
            index={i}
            total={data.logs.length}
            trip={trip}
          />
        ))}
      </div>
    </section>
  );
}
