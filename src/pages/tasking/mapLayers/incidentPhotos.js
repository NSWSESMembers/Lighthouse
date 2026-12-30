import L from "leaflet";
import ko from "knockout";
import { escapeHtml } from "../../../shared/feedHtml.js";

// "Incident Photos" overlay (Layers menu -> Markers):
// each incident shown in LAD that has photos gets a photo pin above its
// marker: its first photo as a small framed print, with the rest stacked
// behind it and a count. Hovering a pin fans the stack out; clicking it opens
// the incident's photos (the same viewer as the register's camera button).
//
// The pins follow the incident clusters: incidents gathered into a cluster
// share one pin above it, stacking a photo from each of up to three of them,
// with the cluster's total photo count; clicking that zooms into the cluster
// (or spreads it out, at the deepest zoom). A spread-out incident's pin
// follows its marker out.
//
// Photos are only looked up for what's in (or near) the view, a few at a
// time, and kept for the session, so panning back costs nothing. An
// incident's list is looked up again when its photo count changes.

export const INCIDENT_PHOTOS_KEY = "incidentPhotos";

const MAX_PINS = 60; // the most pins looked up and drawn at once
const STACK = 3; // photos shown in a pin's stack
const CONCURRENCY = 4;
const SMALL_BELOW_ZOOM = 13;

const num = (v) => {
  const u = ko.unwrap(v);
  if (u == null || u === "") return null;
  const n = +u;
  return Number.isFinite(n) ? n : null;
};

function toUrl(data, ext = "jpeg") {
  if (!data) return "";
  if (data instanceof Blob) return URL.createObjectURL(data);
  if (typeof data === "object" && typeof (data.Data ?? data.data) === "string") data = data.Data ?? data.data;
  if (typeof data === "string") {
    if (data.startsWith("data:")) return data;
    const mime = ext === "png" ? "image/png" : ext === "gif" ? "image/gif" : "image/jpeg";
    return `data:${mime};base64,${data}`;
  }
  return "";
}

/** Run `fn` over `items`, at most `n` at a time. */
async function eachLimited(items, n, fn) {
  let i = 0;
  const worker = async () => {
    while (i < items.length) await fn(items[i++]);
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
}

// How far above its point a pin's tail sits: clear of the incident marker,
// or of the cluster hexagon (sized by child count as in viewmodels/Map.js).
function liftPx(pin, small) {
  if (pin.cluster) {
    const n = pin.cluster.getChildCount();
    return (n >= 20 ? 24 : n >= 6 ? 21 : 18) + 3;
  }
  return small ? 10 : 16;
}

function pinIcon(pin, zoom) {
  const small = zoom < SMALL_BELOW_ZOOM;
  const thumbs = pin.thumbs.slice(0, STACK);
  // Back to front: the first photo is on top.
  const cards = thumbs
    .map((src, i) => `<span class="lh-photo-pin__card lh-photo-pin__card--${i}"><img src="${escapeHtml(src)}" alt=""></span>`)
    .reverse()
    .join("");
  const count = pin.photoCount > 1 ? `<span class="lh-photo-pin__count">${pin.photoCount}</span>` : "";
  const w = small ? 34 : 56;
  const h = small ? 28 : 46;
  const lift = liftPx(pin, small);
  const cls = ["lh-photo-pin", small && "lh-photo-pin--small", thumbs.length > 1 && "lh-photo-pin--stack", pin.cluster && "lh-photo-pin--cluster"]
    .filter(Boolean).join(" ");
  return L.divIcon({
    className: "lh-photo-pin-marker",
    html: `<div class="${cls}" style="--w:${w}px;--h:${h}px">
      <div class="lh-photo-pin__stack">${cards}</div>${count}
      <span class="lh-photo-pin__tail"></span>
    </div>`,
    // The tail's tip sits just above the incident marker or cluster.
    iconSize: [w, h + 10],
    iconAnchor: [w / 2, h + 10 + lift],
    // Above the pin, clear of the photos it fans out on hover.
    tooltipAnchor: [0, -(h + 16 + lift)],
  });
}

function tooltipHtml(pin) {
  const photos = `${pin.photoCount} photo${pin.photoCount === 1 ? "" : "s"}`;
  if (pin.cluster) {
    const n = pin.jobs.length;
    return `${photos} from <b>${n} incident${n === 1 ? "" : "s"}</b> in this cluster<br><small>Click to zoom in</small>`;
  }
  const job = pin.jobs[0];
  const id = escapeHtml(job.identifier?.() || "Incident");
  const type = escapeHtml(job.typeName?.() || "");
  const addr = escapeHtml(job.address?.prettyAddress?.() || "");
  return `<b>${id}</b>${type ? ` ${type}` : ""}<br>${photos}` +
    `${addr ? `<br><span class="text-muted">${addr}</span>` : ""}<br><small>Click to view</small>`;
}

export function registerIncidentPhotosLayer(vm, map, { getToken, apiHost, userId, BeaconClient }) {
  // Incident id -> { count, list, thumbs: [url], loading?: Promise }
  const cache = new Map();
  let drawn = [];
  let group = null;

  const ctx = async () => ({ host: apiHost, userId, token: await getToken() });

  async function load(job) {
    const id = job.id();
    const count = job.imageCount();
    const hit = cache.get(id);
    if (hit && hit.count === count) return hit.loading || hit;
    if (hit) hit.thumbs.forEach((u) => u.startsWith("blob:") && URL.revokeObjectURL(u));
    const entry = { count, list: [], thumbs: [] };
    cache.set(id, entry);
    entry.loading = (async () => {
      try {
        const c = await ctx();
        entry.list = (await BeaconClient.images.getIncidentImages(id, c)) || [];
        for (const dto of entry.list.slice(0, STACK)) {
          const name = dto?.Thumbnail || dto?.Image;
          if (!name) continue;
          try {
            const url = toUrl(await BeaconClient.images.getImageData(id, name, c));
            if (url) entry.thumbs.push(url);
          } catch (_e) { /* one missing thumbnail leaves the rest */ }
        }
      } catch (e) {
        console.warn("Incident photos: lookup failed for", id, e);
        cache.delete(id); // try again next time
      }
      entry.loading = null;
      return entry;
    })();
    return entry.loading;
  }

  const withPhotos = () => (vm.filteredJobs() || []).filter((j) => j.imageCount?.() > 0);

  /**
   * One pin per thing on the map that has photos: a lone incident marker
   * (where it's drawn, so a spread-out one counts where it's spread to), or
   * a cluster gathering several. In or near the view, nearest the centre
   * first. [{ latlng, jobs, cluster? }]
   */
  function pinsInView() {
    const view = map.getBounds().pad(0.25);
    const centre = map.getCenter();
    const cg = vm.mapVM.jobClusterGroup;
    const clustering = vm.mapVM.clusteringEnabled && map.hasLayer(cg);
    const byKey = new Map();
    for (const job of withPhotos()) {
      const marker = vm.mapVM.jobMarkerIndex.get(job.id());
      let latlng = marker?.getLatLng();
      let cluster = null;
      if (marker && clustering && cg.hasLayer(marker)) {
        const parent = cg.getVisibleParent(marker);
        if (!parent) continue; // in a cluster out of the view
        if (parent !== marker) {
          cluster = parent;
          latlng = parent.getLatLng();
        }
      }
      if (!latlng) {
        // Incident markers hidden: the incident's own position
        const lat = num(job.address?.latitude);
        const lng = num(job.address?.longitude);
        if (lat == null || lng == null) continue;
        latlng = L.latLng(lat, lng);
      }
      if (!view.contains(latlng)) continue;
      const key = cluster ? `c${L.stamp(cluster)}` : `j${job.id()}`;
      const pin = byKey.get(key) || byKey.set(key, { latlng, cluster, jobs: [] }).get(key);
      pin.jobs.push(job);
    }
    return [...byKey.values()]
      .sort((a, b) => centre.distanceTo(a.latlng) - centre.distanceTo(b.latlng))
      .slice(0, MAX_PINS);
  }

  vm.mapVM.registerPollingLayer(INCIDENT_PHOTOS_KEY, {
    label: "Incident Photos",
    menuGroup: "Markers",
    menuSubgroup: "Incidents",
    refreshMs: 0, // follows the incidents, the clusters and the view (below)
    // Over the incident markers and clusters the pins point at (movable in
    // the Map layers tab like any overlay).
    stackAbove: "pane-tippy-top",
    visibleByDefault: false, // the Layers drawer restores the saved toggle
    countFn: (bounds) => drawn.filter((m) => !bounds || bounds.contains(m.getLatLng())).length,
    fetchFn: async () => {
      const pins = pinsInView();
      // A cluster's stack shows one photo from each of its first few
      // incidents with photos (most photos first), so only those are looked up.
      for (const p of pins) p.jobs.sort((a, b) => b.imageCount() - a.imageCount());
      const toLoad = pins.flatMap((p) => p.jobs.slice(0, p.cluster ? STACK : 1));
      await eachLimited(toLoad, CONCURRENCY, load);
      return pins
        .map((p) => {
          const entries = p.jobs.slice(0, p.cluster ? STACK : 1).map((j) => cache.get(j.id())).filter(Boolean);
          return {
            ...p,
            thumbs: p.cluster ? entries.map((e) => e.thumbs[0]).filter(Boolean) : entries[0]?.thumbs || [],
            photoCount: p.jobs.reduce((n, j) => n + j.imageCount(), 0),
          };
        })
        .filter((p) => p.thumbs.length);
    },
    drawFn: (layerGroup, pins) => {
      group = layerGroup;
      drawn = [];
      const zoom = map.getZoom();
      // Furthest south drawn last, so nearer pins overlap further ones.
      for (const p of [...(pins || [])].sort((a, b) => b.latlng.lat - a.latlng.lat)) {
        const marker = L.marker(p.latlng, { icon: pinIcon(p, zoom), title: "", riseOnHover: true, keyboard: true })
          .bindTooltip(() => tooltipHtml(p), { direction: "top", pane: "pane-popup-top", className: "lh-photo-pin-tooltip" })
          .on("click", () => {
            if (!p.cluster) return vm.openIncidentImages(p.jobs[0]);
            if (map.getZoom() >= map.getMaxZoom()) p.cluster.spiderfy();
            else p.cluster.zoomToBounds({ padding: [40, 40] });
          });
        layerGroup.addLayer(marker);
        drawn.push(marker);
      }
    },
  });

  const refresh = () => vm.mapVM.refreshPollingLayer(INCIDENT_PHOTOS_KEY);
  let timer = null;
  const refreshSoon = (ms = 250) => {
    clearTimeout(timer);
    timer = setTimeout(refresh, ms);
  };
  map.on("moveend", () => refreshSoon());
  // Pins would hang over where clusters were while the zoom animates.
  map.on("zoomstart", () => {
    clearTimeout(timer);
    group?.clearLayers();
    drawn = [];
  });
  // The clusters regroup, or one spreads out or closes up.
  vm.mapVM.jobClusterGroup.on("animationend spiderfied unspiderfied", () => refreshSoon(50));

  // Redraw when the incidents with photos change (filtering, new photos,
  // an incident moving), only while the layer is on.
  const overlay = vm.mapVM.stackOverlays().find((o) => o.key === INCIDENT_PHOTOS_KEY);
  ko.computed(() => {
    if (!overlay?.visible()) return null;
    return withPhotos()
      .map((j) => `${j.id()}:${j.imageCount()}:${j.address?.latitude?.()}:${j.address?.longitude?.()}`)
      .join("|");
  }).subscribe(() => refreshSoon(100));
}
