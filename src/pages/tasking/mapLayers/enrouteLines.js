import L from "leaflet";
import ko from "knockout";
import { escapeHtml } from "../../../shared/feedHtml.js";
import { haversineMeters } from "../utils/onsiteGeofence.js";

// "Enroute team lines" overlay (Layers menu -> Markers): a dashed line from
// each Enroute team's asset to the incident it's heading to. Only teams and
// incidents shown in LAD are drawn, and only teams with a matched asset that
// has a position (the team's default asset). A line from a fix older than
// STALE_MINUTES is drawn faded, as the team has likely moved on since.

export const ENROUTE_LINES_KEY = "enrouteLines";
export const STALE_MINUTES = 15;

const num = (v) => {
  const u = ko.unwrap(v);
  if (u == null || u === "") return null;
  const n = +u;
  return Number.isFinite(n) ? n : null;
};

/**
 * One entry per Enroute tasking that can be drawn:
 * [{ team, tasking, asset, from: [lat, lng], to: [lat, lng], metres, fixAgeMin }].
 * fixAgeMin is null when the asset has no usable lastSeen.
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
    const fixAgeMin = Number.isFinite(seen) ? Math.max(0, Math.floor((nowMs - seen) / 60000)) : null;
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
        fixAgeMin,
      });
    }
  }
  return out;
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
  const callsign = escapeHtml(link.team.callsign?.() || "Team");
  const job = escapeHtml(link.tasking.job.identifier?.() || "?");
  return `<b>${callsign}</b> enroute to <b>${job}</b><br>` +
    `${distanceText(link.metres)} in a straight line, ${fixAgeText(link.fixAgeMin)}`;
}

// Changes when anything drawn would change, so the layer only redraws then.
function linksSignature(links) {
  return links
    .map((l) => [
      l.tasking.id?.(), l.team.callsign?.(), l.tasking.job.identifier?.(),
      ...l.from, ...l.to, l.fixAgeMin != null && l.fixAgeMin > STALE_MINUTES,
    ].join(","))
    .join("|");
}

export function registerEnrouteLinesLayer(vm) {
  const teams = () => vm.filteredTeams();

  vm.mapVM.registerPollingLayer(ENROUTE_LINES_KEY, {
    label: "Enroute team lines",
    menuGroup: "Markers",
    // Local data: the redraw below follows the teams, plus a slow tick so a
    // line fades once its position goes stale.
    refreshMs: 60 * 1000,
    visibleByDefault: false,
    fetchFn: async () => enrouteLinks(teams()),
    drawFn: (layerGroup, links) => {
      for (const link of links || []) {
        const stale = link.fixAgeMin == null || link.fixAgeMin > STALE_MINUTES;
        const line = L.polyline([link.from, link.to], {
          color: "#0891b2",
          weight: 3,
          opacity: stale ? 0.45 : 0.9,
          dashArray: "8 6",
        }).bindTooltip(tooltipHtml(link), { sticky: true, pane: "pane-popup-top", className: "enroute-line-tooltip" });
        layerGroup.addLayer(line);
      }
    },
  });

  const overlay = vm.mapVM.stackOverlays().find((o) => o.key === ENROUTE_LINES_KEY);
  ko.computed(() => {
    // Only follow the teams while the layer is on
    if (!overlay?.visible()) return null;
    return linksSignature(enrouteLinks(teams()));
  }).extend({ rateLimit: 500 }).subscribe(() => vm.mapVM.refreshPollingLayer(ENROUTE_LINES_KEY));
}
