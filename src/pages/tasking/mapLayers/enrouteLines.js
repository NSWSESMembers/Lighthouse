import L from "leaflet";
import ko from "knockout";
import { escapeHtml } from "../../../shared/feedHtml.js";
import { haversineMeters } from "../utils/onsiteGeofence.js";
import { overlayPaneName } from "../utils/layerStack.js";

// "Enroute Team Lines (Varley Lines)" overlay (Layers menu -> Markers): a dashed line from
// each Enroute team's asset to the incident it's heading to. Only teams and
// incidents shown in LAD are drawn, and only teams with a matched asset that
// has a position (the team's default asset). A line from a fix older than
// STALE_MINUTES is drawn faded, as the team has likely moved on since.
// Chevrons along each line point from the asset to the incident.

export const ENROUTE_LINES_KEY = "enrouteLines";
export const STALE_MINUTES = 15;

const LINE_COLOR = "#0891b2";
// On-screen spacing of the direction chevrons, and the shortest line that
// gets one (shorter, the asset and incident markers cover it anyway).
const ARROW_SPACING_PX = 90;
const ARROW_MIN_PX = 36;

/**
 * Fractions (0-1) along a line `lengthPx` long on screen at which to put
 * direction chevrons: one every ARROW_SPACING_PX, centred along the line;
 * just the midpoint when only one fits, none when it's under ARROW_MIN_PX.
 */
export function arrowFractions(lengthPx) {
  if (!(lengthPx >= ARROW_MIN_PX)) return [];
  const n = Math.max(1, Math.floor(lengthPx / ARROW_SPACING_PX));
  return Array.from({ length: n }, (_, i) => (i + 0.5) / n);
}

// Chevron pointing `angle` degrees clockwise from east, with a pale casing
// so it reads on imagery and dark basemaps (as markers/assetTrails.js).
function arrowIcon(angle, opacity) {
  const d = "M-4.5,-5 L3,0 L-4.5,5";
  return L.divIcon({
    className: "enroute-line-arrow",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<svg viewBox="-9 -9 18 18" width="18" height="18" style="display:block;transform:rotate(${angle.toFixed(1)}deg);opacity:${opacity}">` +
      `<path d="${d}" fill="none" stroke="#fff" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.7"/>` +
      `<path d="${d}" fill="none" stroke="${LINE_COLOR}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>` +
      "</svg>",
  });
}

const num = (v) => {
  const u = ko.unwrap(v);
  if (u == null || u === "") return null;
  const n = +u;
  return Number.isFinite(n) ? n : null;
};

/**
 * One entry per Enroute tasking that can be drawn:
 * [{ team, tasking, asset, from: [lat, lng], to: [lat, lng], metres, seenMs, fixAgeMin }].
 * seenMs and fixAgeMin are null when the asset has no usable lastSeen.
 */
export function enrouteLinks(teams, nowMs = Date.now()) {
  const out = [];
  for (const team of teams || []) {
    if (team.isFilteredIn?.() === false) continue;
    const taskings = (team.taskings?.() || []).filter(
      (t) => String(t.currentStatus?.() || "").toLowerCase() === "enroute" && t.job?.isFilteredIn?.() !== false,
    );
    if (!taskings.length) continue;
    const asset = team.defaultAsset?.() || (team.trackableAssets?.() || [])[0];
    if (!asset) continue;
    const aLat = num(asset.latitude);
    const aLng = num(asset.longitude);
    if (aLat == null || aLng == null) continue;
    const seen = Date.parse(ko.unwrap(asset.lastSeen) || "");
    const seenMs = Number.isFinite(seen) ? seen : null;
    const fixAgeMin = fixAgeMinutes(seenMs, nowMs);
    for (const tasking of taskings) {
      const jLat = num(tasking.job.address?.latitude);
      const jLng = num(tasking.job.address?.longitude);
      if (jLat == null || jLng == null) continue;
      out.push({
        team,
        tasking,
        asset,
        from: [aLat, aLng],
        to: [jLat, jLng],
        metres: haversineMeters(aLat, aLng, jLat, jLng),
        seenMs,
        fixAgeMin,
      });
    }
  }
  return out;
}

function fixAgeMinutes(seenMs, nowMs) {
  return seenMs == null ? null : Math.max(0, Math.floor((nowMs - seenMs) / 60000));
}

const isStale = (fixAgeMin) => fixAgeMin == null || fixAgeMin > STALE_MINUTES;

/**
 * Milliseconds until the next drawn line goes stale (its fix age passes
 * STALE_MINUTES), or null when none will: lines without a fix time are
 * already stale.
 */
export function msUntilNextStale(links, nowMs = Date.now()) {
  let next = null;
  for (const l of links || []) {
    if (l.seenMs == null || isStale(fixAgeMinutes(l.seenMs, nowMs))) continue;
    const ms = l.seenMs + (STALE_MINUTES + 1) * 60000 - nowMs;
    if (next == null || ms < next) next = ms;
  }
  return next == null ? null : Math.max(0, next);
}

export function distanceText(metres) {
  return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

function fixAgeText(minutes) {
  if (minutes == null) return "position time unknown";
  if (minutes < 1) return "position just now";
  if (minutes < 60) return `position ${minutes} min old`;
  const h = Math.floor(minutes / 60);
  return `position ${h} hr${h === 1 ? "" : "s"}${minutes % 60 ? ` ${minutes % 60} min` : ""} old`;
}

function tooltipHtml(link) {
  const fixAgeMin = fixAgeMinutes(link.seenMs, Date.now());
  const callsign = escapeHtml(link.team.callsign?.() || "Team");
  const job = escapeHtml(link.tasking.job.identifier?.() || "?");
  return `<b>${callsign}</b> enroute to <b>${job}</b><br>` +
    `${distanceText(link.metres)} in a straight line, ${fixAgeText(fixAgeMin)}`;
}

// Changes when anything drawn would change, so the layer only redraws then.
function linksSignature(links) {
  return links
    .map((l) => [
      l.tasking.id?.(), l.team.callsign?.(), l.tasking.job.identifier?.(),
      ...l.from, ...l.to, isStale(l.fixAgeMin),
    ].join(","))
    .join("|");
}

export function registerEnrouteLinesLayer(vm, map) {
  const teams = () => vm.filteredTeams();
  let drawnLines = [];
  let staleTimer = null;

  // Leaflet clips SVG lines to the view (plus padding) and only redraws them
  // on moveend, so on a long drag a line breaks off at the old clip edge
  // while its chevrons (markers) carry on. Use our own renderer, in the
  // pane layerStack routes this overlay's lines to, and redraw it while the
  // map moves, once a frame at most.
  const renderer = L.svg({ pane: `${overlayPaneName(ENROUTE_LINES_KEY)}--overlayPane`, padding: 0.5 });
  let moveFrame = null;
  map.on("move", () => {
    if (moveFrame || !drawnLines.length || !renderer._map) return;
    moveFrame = requestAnimationFrame(() => {
      moveFrame = null;
      // Plain pans only. While the zoom differs from the renderer's (a zoom
      // animation, or a flyTo, which zooms every frame) Leaflet scales the
      // renderer itself and the lines are still projected for its zoom, so
      // redrawing here would shift them off their chevrons until zoomend.
      if (renderer._map && !map._animatingZoom && map.getZoom() === renderer._zoom) renderer._update();
    });
  });

  vm.mapVM.registerPollingLayer(ENROUTE_LINES_KEY, {
    label: "Enroute Team Lines (Varley Lines)",
    menuGroup: "Markers",
    menuSubgroup: "Teams and Assets",
    // Local data, so no polling: it redraws when the teams change (below),
    // and once more when a line's position goes stale.
    refreshMs: 0,
    // On unless the user has switched it off (their saved toggle wins)
    visibleByDefault: localStorage.getItem(`ov.${ENROUTE_LINES_KEY}`) !== "0",
    // Line and chevrons share the layer pane, so this fades both alike
    defaultOpacity: 90,
    // Lines, not lines + chevrons
    countFn: (bounds) => drawnLines.filter((l) => !bounds || bounds.intersects(l.getBounds())).length,
    fetchFn: async () => enrouteLinks(teams()),
    drawFn: (layerGroup, links) => {
      drawnLines = [];
      clearTimeout(staleTimer);
      const nextStale = msUntilNextStale(links);
      if (nextStale != null) staleTimer = setTimeout(() => vm.mapVM.refreshPollingLayer(ENROUTE_LINES_KEY), nextStale + 500);
      for (const link of links || []) {
        const stale = isStale(link.fixAgeMin);
        const line = L.polyline([link.from, link.to], {
          color: LINE_COLOR,
          weight: 3,
          opacity: stale ? 0.45 : 1,
          dashArray: "8 6",
          renderer,
        }).bindTooltip(() => tooltipHtml(link), { sticky: true, pane: "pane-popup-top", className: "enroute-line-tooltip" });
        layerGroup.addLayer(line);
        drawnLines.push(line);

        const pa = map.latLngToLayerPoint(link.from);
        const pb = map.latLngToLayerPoint(link.to);
        const angle = Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180 / Math.PI;
        for (const f of arrowFractions(pa.distanceTo(pb))) {
          layerGroup.addLayer(L.marker(map.layerPointToLatLng(pa.add(pb.subtract(pa).multiplyBy(f))), {
            icon: arrowIcon(angle, stale ? 0.45 : 1),
            interactive: false,
            keyboard: false,
          }));
        }
      }
    },
  });

  // Chevron spacing is on screen, so it changes with the zoom
  map.on("zoomend", () => vm.mapVM.refreshPollingLayer(ENROUTE_LINES_KEY));

  const overlay = vm.mapVM.stackOverlays().find((o) => o.key === ENROUTE_LINES_KEY);
  ko.computed(() => {
    // Only follow the teams while the layer is on
    if (!overlay?.visible()) return null;
    return linksSignature(enrouteLinks(teams()));
  }).subscribe(() => vm.mapVM.refreshPollingLayer(ENROUTE_LINES_KEY));
}
