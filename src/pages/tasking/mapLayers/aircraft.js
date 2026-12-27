import L from "leaflet";
import BeaconClient from "../../../shared/BeaconClient.js";
import { escapeHtml } from "../../../shared/feedHtml.js";

// Tracked firefighting and emergency aircraft from Beacon's Api/v1/Aircraft
// feed (planes and helicopters, in and around NSW). Aircraft that are parked
// stay in the feed with their last fix, so a fix older than STALE_MINUTES is
// drawn greyed out. Altitude is in metres (parked aircraft report their
// airfield's elevation) and speed in km/h.

const REFRESH_MS = 60 * 1000;
const STALE_MINUTES = 30;

const fixTime = new Intl.DateTimeFormat("en-AU", {
  timeZone: "Australia/Sydney",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function ageText(minutes) {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h} hr${h === 1 ? "" : "s"}${m ? ` ${m} min` : ""} ago`;
  }
  return `${Math.floor(minutes / 1440)} days ago`;
}

const EVENT_LABELS = {
  EVT_STANDARD: null, // a routine position report, not an event
  EVT_TAKEOFF: "Take-off",
  EVT_LANDING: "Landing",
  EVT_STARTUP: "Startup",
  EVT_SHUTDOWN: "Shutdown",
  EVT_ENGINEON: "Engine on",
  EVT_ENGINEOFF: "Engine off",
};

/** Readable name for a tracker event code, e.g. EVT_PUMP_OFF -> "Pump off"; null for none. */
export function aircraftEventLabel(code) {
  if (!code) return null;
  if (code in EVENT_LABELS) return EVENT_LABELS[code];
  const words = String(code).replace(/^EVT_/, "").replace(/_/g, " ").toLowerCase().trim();
  return words ? words[0].toUpperCase() + words.slice(1) : null;
}

/** Minutes since an epoch-seconds time, or null if it's missing. */
function minutesSince(epochSeconds, nowMs) {
  const t = Number(epochSeconds);
  if (!Number.isFinite(t) || t <= 0) return null;
  return Math.max(0, Math.floor((nowMs - t * 1000) / 60000));
}

function whenText(epochSeconds, nowMs) {
  const mins = minutesSince(epochSeconds, nowMs);
  if (mins == null) return null;
  return `${fixTime.format(new Date(Number(epochSeconds) * 1000))} (${ageText(mins)})`;
}

export function isHelicopter(p) {
  return String(p?.assetType || "").toLowerCase() === "helicopter";
}

// Parked aircraft still report a track (usually 0) and a few km/h of GPS
// drift, so heading is only drawn above this speed, with a fresh fix.
const MOVING_KMH = 5;

/** Heading in degrees to draw, or null when the aircraft isn't moving. */
export function aircraftHeading(p, stale) {
  const track = Number(p?.track);
  if (stale || !(Number(p?.speed) > MOVING_KMH) || !Number.isFinite(track)) return null;
  return track;
}

/**
 * The aircraft's registration: `registration`, else one in the label
 * (some entries only have it there, e.g. "FB 295 VH FHS ..." -> "VH-FHS").
 */
export function aircraftRego(p) {
  const rego = String(p?.registration || "").trim();
  if (rego) return rego;
  const m = /\bVH[- ]+([A-Z0-9]{3})\b/.exec(String(p?.label || ""));
  return m ? `VH-${m[1]}` : "";
}

// Top-down glyphs, nose up, in a 24px box centred on 0,0.
const PLANE_GLYPH =
  '<path d="M0,-11 C1.2,-11 1.7,-9.5 1.7,-8 L1.7,-3 L10.5,2.2 L10.5,4.4 L1.7,2 L1.7,7 L4.4,9.2 L4.4,10.8 L0,9.8 L-4.4,10.8 L-4.4,9.2 L-1.7,7 L-1.7,2 L-10.5,4.4 L-10.5,2.2 L-1.7,-3 L-1.7,-8 C-1.7,-9.5 -1.2,-11 0,-11 Z"/>';
const HELI_GLYPH =
  '<path class="lh-aircraft-rotor-edge" d="M-10,-10 L10,10 M10,-10 L-10,10 M0,3 L0,11 M-3,11 L3,11"/>' +
  '<path class="lh-aircraft-rotor" d="M-10,-10 L10,10 M10,-10 L-10,10 M0,3 L0,11 M-3,11 L3,11"/>' +
  '<ellipse cx="0" cy="-1" rx="3.8" ry="5.4"/>';

/** Speed leader length in px from the centre: longer the faster it goes. */
export function leaderLength(speedKmh) {
  return Math.min(40, 12 + Math.round(Math.max(0, Number(speedKmh) || 0) / 15));
}

// A small outlined aircraft with no background shape, so it can't be read as
// an asset pin. While moving it turns to its heading and a speed leader
// points the way it's going. The registration sits beside it as halo text.
function aircraftIcon(p, stale) {
  const heading = aircraftHeading(p, stale);
  const rego = aircraftRego(p);
  const classes = ["lh-aircraft"];
  if (stale) classes.push("lh-aircraft-stale");
  if (p.distress === true) classes.push("lh-aircraft-distress");
  const line = `d="M0,-12 L0,-${leaderLength(p.speed)}" transform="rotate(${heading})"`;
  const leader = heading == null ? "" : `<path class="lh-aircraft-leader-edge" ${line}/><path class="lh-aircraft-leader" ${line}/>`;
  return L.divIcon({
    className: "lh-aircraft-marker",
    html: `<svg class="${classes.join(" ")}" viewBox="-12 -12 24 24" width="24" height="24">
      ${leader}
      <g class="lh-aircraft-glyph" transform="rotate(${heading ?? 0})">${isHelicopter(p) ? HELI_GLYPH : PLANE_GLYPH}</g>
      ${rego ? `<text class="lh-aircraft-rego" x="15" y="4">${escapeHtml(rego)}</text>` : ""}
    </svg>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -10],
  });
}

function popupHtml(p, nowMs, stale) {
  const rows = [];
  const row = (label, text) => {
    if (text) rows.push(`<strong>${escapeHtml(label)}:</strong> ${escapeHtml(text)}`);
  };
  const makeModel = [p.make, p.model].filter(Boolean).join(" ");
  row("Type", `${isHelicopter(p) ? "Helicopter" : "Aircraft"}${makeModel ? `, ${makeModel}` : ""}`);
  row("Registration", aircraftRego(p));
  const reading = (v, unit) => {
    const n = v == null ? NaN : Number(v);
    return Number.isFinite(n) ? `${Math.round(n).toLocaleString("en-AU")} ${unit}` : null;
  };
  row("Altitude", reading(p.altitude, "m"));
  row("Speed", reading(p.speed, "km/h"));
  row("Last position", whenText(p.fixAt, nowMs));
  const event = aircraftEventLabel(p.lastEvent);
  if (event) row("Last event", [event, whenText(p.lastEventAt, nowMs)].filter(Boolean).join(", "));

  return `<div class="lh-aircraft-popup">
    <strong>${escapeHtml(p.label || p.registration || "Aircraft")}</strong>
    ${p.distress === true ? `<div class="lh-aircraft-popup-distress"><i class="fas fa-exclamation-triangle"></i> Distress signal</div>` : ""}
    ${stale ? `<div class="lh-aircraft-popup-stale">No position for over ${STALE_MINUTES} minutes</div>` : ""}
    <div>${rows.join("<br>")}</div>
  </div>`;
}

export function registerAircraftLayer(vm, map, getToken, apiHost, params) {
  vm.mapVM.registerPollingLayer("aircraft", {
    label: "Aircraft",
    menuGroup: "Markers",
    menuSubgroup: "Teams and Assets",
    refreshMs: REFRESH_MS,
    visibleByDefault: localStorage.getItem("ov.aircraft") || false,
    fetchFn: async () => {
      const t = await getToken(); // blocks until token is ready
      return BeaconClient.aircraft.list({ host: apiHost, userId: params.userId, token: t });
    },
    drawFn: (layerGroup, geojson) => {
      if (!geojson || !Array.isArray(geojson.features)) return;
      const nowMs = Date.now();

      geojson.features.forEach((f) => {
        if (!f?.properties || f.geometry?.type !== "Point") return;
        const [lng, lat] = f.geometry.coordinates || [];
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

        const p = f.properties;
        const age = minutesSince(p.fixAt, nowMs);
        const stale = age == null || age > STALE_MINUTES;

        const marker = L.marker([lat, lng], {
          icon: aircraftIcon(p, stale),
          // a distress signal draws over everything else in the layer
          zIndexOffset: p.distress === true ? 1000 : stale ? -100 : 0,
        })
          .bindTooltip(escapeHtml(p.label || p.registration || "Aircraft"), {
            direction: "top",
            offset: [0, -10],
            // above every marker pane, as for incident tooltips: Leaflet's own tooltip pane sits under some of them
            pane: "pane-popup-top",
          })
          .bindPopup(popupHtml(p, nowMs, stale), { pane: "pane-popup-top" });

        layerGroup.addLayer(marker);
      });
    },
  });
}
