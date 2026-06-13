import { useEffect, useRef } from "react";
import L from "leaflet";

const STOP_STYLE = {
  start: { color: "#34d399", letter: "S", title: "Start" },
  pickup: { color: "#ffb000", letter: "P", title: "Pickup" },
  dropoff: { color: "#f87171", letter: "D", title: "Drop-off" },
  fuel: { color: "#60a5fa", letter: "F", title: "Fuel stop" },
  rest: { color: "#c084fc", letter: "R", title: "10-hr rest" },
  break: { color: "#facc15", letter: "B", title: "30-min break" },
  restart: { color: "#fb923c", letter: "34", title: "34-hr restart" },
};

function markerIcon(kind) {
  const s = STOP_STYLE[kind] || STOP_STYLE.rest;
  return L.divIcon({
    className: "stop-marker-wrap",
    html: `<div class="stop-marker" style="--c:${s.color}">${s.letter}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -14],
  });
}

function fmtTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default function RouteMap({ data }) {
  const mapRef = useRef(null);
  const mapObj = useRef(null);
  const layerRef = useRef(null);

  useEffect(() => {
    if (!mapObj.current) {
      mapObj.current = L.map(mapRef.current, {
        zoomControl: true,
        attributionControl: true,
        scrollWheelZoom: false,
      });
      L.tileLayer(
        "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
          maxZoom: 19,
        }
      ).addTo(mapObj.current);
    }
    return () => {
      if (mapObj.current) {
        mapObj.current.remove();
        mapObj.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapObj.current;
    if (!map || !data) return;

    if (layerRef.current) {
      layerRef.current.remove();
    }
    const group = L.layerGroup().addTo(map);
    layerRef.current = group;

    const casing = L.polyline(data.route.geometry, {
      color: "#0d0f13",
      weight: 8,
      opacity: 0.9,
    });
    const line = L.polyline(data.route.geometry, {
      color: "#ffb000",
      weight: 4,
      opacity: 0.95,
    });
    group.addLayer(casing);
    group.addLayer(line);

    const start = data.locations.current;
    L.marker([start.lat, start.lng], { icon: markerIcon("start") })
      .bindPopup(`<b>Start</b><br/>${start.name}`)
      .addTo(group);

    data.stops.forEach((stop) => {
      const meta = STOP_STYLE[stop.type] || STOP_STYLE.rest;
      L.marker([stop.lat, stop.lng], { icon: markerIcon(stop.type) })
        .bindPopup(
          `<b>${meta.title}</b><br/>${stop.label}<br/>` +
            `<span class="popup-meta">${fmtTime(stop.start)} · mile ${Math.round(
              stop.mile
            ).toLocaleString()} · ${stop.duration_hours} hr</span>`
        )
        .addTo(group);
    });

    map.fitBounds(line.getBounds(), { padding: [40, 40] });
  }, [data]);

  return (
    <section className="map-card no-print">
      <div className="card-head">
        <h2>Route &amp; required stops</h2>
        <div className="legend">
          {Object.entries(STOP_STYLE).map(([k, v]) => (
            <span className="legend-item" key={k}>
              <i style={{ background: v.color }} />
              {v.title}
            </span>
          ))}
        </div>
      </div>
      <div ref={mapRef} className="map" />
    </section>
  );
}
