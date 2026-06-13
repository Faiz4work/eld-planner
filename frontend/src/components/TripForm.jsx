import { useState } from "react";

function defaultStart() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

const EXAMPLE = {
  current_location: "Chicago, IL",
  pickup_location: "Indianapolis, IN",
  dropoff_location: "Phoenix, AZ",
  cycle_used_hours: "22",
};

export default function TripForm({ onSubmit, loading }) {
  const [form, setForm] = useState({
    current_location: "",
    pickup_location: "",
    dropoff_location: "",
    cycle_used_hours: "0",
    start_time: defaultStart(),
  });

  function set(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSubmit({
      ...form,
      cycle_used_hours: parseFloat(form.cycle_used_hours || "0"),
    });
  }

  return (
    <form className="trip-form" onSubmit={handleSubmit}>
      <div className="form-head">
        <h2>Trip details</h2>
        <button
          type="button"
          className="link-btn"
          onClick={() => setForm((f) => ({ ...f, ...EXAMPLE }))}
        >
          Load example
        </button>
      </div>

      <label className="field">
        <span className="field-label">
          <i className="dot dot-start" /> Current location
        </span>
        <input
          required
          placeholder="e.g. Chicago, IL"
          value={form.current_location}
          onChange={set("current_location")}
        />
      </label>

      <label className="field">
        <span className="field-label">
          <i className="dot dot-pickup" /> Pickup location
        </span>
        <input
          required
          placeholder="e.g. Indianapolis, IN"
          value={form.pickup_location}
          onChange={set("pickup_location")}
        />
      </label>

      <label className="field">
        <span className="field-label">
          <i className="dot dot-drop" /> Drop-off location
        </span>
        <input
          required
          placeholder="e.g. Phoenix, AZ"
          value={form.dropoff_location}
          onChange={set("dropoff_location")}
        />
      </label>

      <div className="field-row">
        <label className="field">
          <span className="field-label">Cycle used (hrs)</span>
          <input
            required
            type="number"
            min="0"
            max="70"
            step="0.5"
            value={form.cycle_used_hours}
            onChange={set("cycle_used_hours")}
          />
          <span className="field-hint">of 70 hrs / 8 days</span>
        </label>

        <label className="field">
          <span className="field-label">Trip starts</span>
          <input
            required
            type="datetime-local"
            value={form.start_time}
            onChange={set("start_time")}
          />
          <span className="field-hint">home-terminal time</span>
        </label>
      </div>

      <button className="plan-btn" type="submit" disabled={loading}>
        {loading ? "Planning…" : "Plan trip & draw logs"}
        <span className="btn-arrow" aria-hidden="true">
          ⟶
        </span>
      </button>
    </form>
  );
}
