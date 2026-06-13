/**
 * One FMCSA Driver's Daily Log sheet, drawn as SVG.
 *
 * Faithful to the paper form: 24-hour grid with quarter-hour ticks, four
 * duty-status rows (Off Duty / Sleeper Berth / Driving / On Duty), the
 * duty line drawn in ink with vertical transitions, per-row hour totals,
 * and a remarks rail flagging each change of duty status.
 */

const ROWS = [
  { key: "off_duty", label: "1. OFF DUTY" },
  { key: "sleeper", label: "2. SLEEPER BERTH" },
  { key: "driving", label: "3. DRIVING" },
  { key: "on_duty", label: "4. ON DUTY (not driving)" },
];

// grid geometry (SVG units)
const GRID_X = 148;
const GRID_W = 816; // 34 units per hour
const ROW_H = 38;
const GRID_Y = 34;
const GRID_H = ROW_H * 4;
const TOTAL_X = GRID_X + GRID_W + 10;
const REMARKS_H = 100;
const SVG_W = 1054;
const SVG_H = GRID_Y + GRID_H + REMARKS_H + 8;

const HOUR_LABELS = [
  "Mid",
  "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11",
  "Noon",
  "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11",
  "Mid",
];

const x = (minutes) => GRID_X + (minutes / 1440) * GRID_W;
const rowY = (key) => GRID_Y + ROWS.findIndex((r) => r.key === key) * ROW_H + ROW_H / 2;

function fmtHours(h) {
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  if (mins === 0) return `${whole}`;
  return `${whole}:${String(mins).padStart(2, "0")}`;
}

function dutyPath(segments) {
  if (!segments.length) return "";
  let d = "";
  segments.forEach((seg, i) => {
    const y = rowY(seg.status);
    const x1 = x(seg.start_min);
    const x2 = x(seg.end_min);
    if (i === 0) d += `M ${x1.toFixed(1)} ${y.toFixed(1)} `;
    else d += `L ${x1.toFixed(1)} ${y.toFixed(1)} `;
    d += `L ${x2.toFixed(1)} ${y.toFixed(1)} `;
  });
  return d;
}

/** Remarks: one entry per duty change worth annotating (skip plain padding). */
function remarkEntries(segments) {
  const entries = [];
  segments.forEach((seg, i) => {
    if (i === 0 && seg.label === "Off duty") return;
    if (seg.label === "Off duty") return;
    const prev = entries[entries.length - 1];
    const text = seg.label.replace(/ -- /g, " – ");
    if (prev && prev.text === text) return;
    entries.push({ min: seg.start_min, text });
  });
  return entries;
}

export default function LogSheet({ log, index, total, trip }) {
  const date = new Date(log.date + "T00:00:00");
  const entries = remarkEntries(log.segments);
  const totalHours = ROWS.reduce((acc, r) => acc + (log.totals[r.key] || 0), 0);

  return (
    <article className="log-sheet">
      <header className="ls-head">
        <div className="ls-title">
          <h3>Driver&rsquo;s Daily Log</h3>
          <span className="ls-sub">(24 hours · one calendar day)</span>
        </div>
        <div className="ls-date">
          <span className="ls-field">
            <b>{String(date.getMonth() + 1).padStart(2, "0")}</b>
            <i>month</i>
          </span>
          <span className="ls-slash">/</span>
          <span className="ls-field">
            <b>{String(date.getDate()).padStart(2, "0")}</b>
            <i>day</i>
          </span>
          <span className="ls-slash">/</span>
          <span className="ls-field">
            <b>{date.getFullYear()}</b>
            <i>year</i>
          </span>
        </div>
        <div className="ls-sheetno">
          Sheet {index + 1} / {total}
        </div>
      </header>

      <div className="ls-meta">
        <div className="ls-meta-item">
          <span>From</span>
          <b>{trip.from}</b>
        </div>
        <div className="ls-meta-item">
          <span>To</span>
          <b>{trip.to}</b>
        </div>
        <div className="ls-meta-item">
          <span>Total miles driving today</span>
          <b className="mono">{Math.round(log.miles).toLocaleString()}</b>
        </div>
        <div className="ls-meta-item">
          <span>Carrier</span>
          <b>LONGHAUL FREIGHT CO. (demo)</b>
        </div>
        <div className="ls-meta-item">
          <span>Main office</span>
          <b>Chicago, IL</b>
        </div>
        <div className="ls-meta-item">
          <span>Vehicle no.</span>
          <b className="mono">TRK-101</b>
        </div>
      </div>

      <div className="ls-grid-wrap">
        <svg
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="ls-svg"
          role="img"
          aria-label={`Duty status graph for ${log.date}`}
        >
          {/* hour labels */}
          {HOUR_LABELS.map((lbl, i) => (
            <text
              key={i}
              x={x(i * 60)}
              y={GRID_Y - 8}
              textAnchor="middle"
              className="svg-hour"
            >
              {lbl}
            </text>
          ))}
          <text x={TOTAL_X + 38} y={GRID_Y - 8} textAnchor="middle" className="svg-hour">
            Total
          </text>

          {/* row bands + labels */}
          {ROWS.map((r, i) => (
            <g key={r.key}>
              {i % 2 === 1 && (
                <rect
                  x={GRID_X}
                  y={GRID_Y + i * ROW_H}
                  width={GRID_W}
                  height={ROW_H}
                  className="svg-band"
                />
              )}
              <text
                x={GRID_X - 10}
                y={GRID_Y + i * ROW_H + ROW_H / 2 + 4}
                textAnchor="end"
                className="svg-rowlabel"
              >
                {r.label}
              </text>
              <text
                x={TOTAL_X + 38}
                y={GRID_Y + i * ROW_H + ROW_H / 2 + 5}
                textAnchor="middle"
                className="svg-total mono"
              >
                {fmtHours(log.totals[r.key] || 0)}
              </text>
            </g>
          ))}

          {/* grid frame + hour/quarter ticks */}
          <rect x={GRID_X} y={GRID_Y} width={GRID_W} height={GRID_H} className="svg-frame" />
          <rect
            x={TOTAL_X}
            y={GRID_Y}
            width={76}
            height={GRID_H}
            className="svg-frame"
          />
          {ROWS.map((_, i) => (
            <line
              key={i}
              x1={GRID_X}
              y1={GRID_Y + i * ROW_H}
              x2={GRID_X + GRID_W}
              y2={GRID_Y + i * ROW_H}
              className="svg-gridline"
            />
          ))}
          <line
            x1={TOTAL_X}
            y1={GRID_Y + 2 * ROW_H}
            x2={TOTAL_X + 76}
            y2={GRID_Y + 2 * ROW_H}
            className="svg-gridline"
          />
          {ROWS.map((_, i) =>
            i > 0 ? (
              <line
                key={`t${i}`}
                x1={TOTAL_X}
                y1={GRID_Y + i * ROW_H}
                x2={TOTAL_X + 76}
                y2={GRID_Y + i * ROW_H}
                className="svg-gridline"
              />
            ) : null
          )}

          {Array.from({ length: 25 }).map((_, h) => (
            <g key={h}>
              <line
                x1={x(h * 60)}
                y1={GRID_Y}
                x2={x(h * 60)}
                y2={GRID_Y + GRID_H}
                className={h === 0 || h === 24 ? "svg-frame-line" : "svg-hourline"}
              />
              {h < 24 &&
                [15, 30, 45].map((q) => {
                  const len = q === 30 ? 12 : 7;
                  return ROWS.map((_, ri) => (
                    <line
                      key={`${h}-${q}-${ri}`}
                      x1={x(h * 60 + q)}
                      y1={GRID_Y + ri * ROW_H}
                      x2={x(h * 60 + q)}
                      y2={GRID_Y + ri * ROW_H + len}
                      className="svg-tick"
                    />
                  ));
                })}
            </g>
          ))}

          {/* the duty line */}
          <path d={dutyPath(log.segments)} className="svg-dutyline" />

          {/* remarks rail */}
          <text
            x={GRID_X - 10}
            y={GRID_Y + GRID_H + 24}
            textAnchor="end"
            className="svg-rowlabel"
          >
            REMARKS
          </text>
          <line
            x1={GRID_X}
            y1={GRID_Y + GRID_H + 30}
            x2={GRID_X + GRID_W}
            y2={GRID_Y + GRID_H + 30}
            className="svg-gridline"
          />
          {entries.map((en, i) => (
            <g key={i} transform={`translate(${x(en.min)}, ${GRID_Y + GRID_H + 30})`}>
              <line x1="0" y1="-8" x2="0" y2="0" className="svg-remark-tick" />
              <text transform="rotate(38)" x="6" y="4" className="svg-remark">
                {en.text}
              </text>
            </g>
          ))}

          {/* grand total */}
          <text
            x={TOTAL_X + 38}
            y={GRID_Y + GRID_H + 24}
            textAnchor="middle"
            className="svg-total mono"
          >
            = {fmtHours(totalHours)} hrs
          </text>
        </svg>
      </div>

      <footer className="ls-foot">
        <span className="ls-cert">
          I certify that these entries are true and correct:{" "}
          <i className="ls-signature">J. Driver</i>
        </span>
        <span className="ls-recap mono">
          70-hr/8-day recap — cycle hours remain on file with carrier
        </span>
      </footer>
    </article>
  );
}
