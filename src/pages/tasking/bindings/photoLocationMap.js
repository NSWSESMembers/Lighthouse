/**
 * photoLocationMap – Knockout custom binding
 *
 * A tiny map for the photo viewer: where a photo was taken (from its EXIF
 * GPS tags), a cone the way the camera faced, and the incident, joined by a
 * dashed line. On NSW aerial imagery, so what's in the photo can be matched
 * to what's on the ground.
 *
 * Usage:
 *   <div data-bind="photoLocationMap: data"></div>
 *   data: { photo: { lat, lng, facing?, accuracyM? }, incident?: { lat, lng } } or null
 *
 * @module bindings/photoLocationMap
 */

import ko from "knockout";
import L from "leaflet";

const IMAGERY = "https://maps.six.nsw.gov.au/arcgis/rest/services/public/NSW_Imagery/MapServer/tile/{z}/{y}/{x}";
const CONE_PX = 46;
const FOV = 60;

// The camera: a dot with its view as a wedge, pointing north before rotation.
function cameraIcon(facing) {
  const half = CONE_PX + 4;
  const a = (FOV / 2) * (Math.PI / 180);
  const x = (Math.sin(a) * CONE_PX).toFixed(1);
  const y = (-Math.cos(a) * CONE_PX).toFixed(1);
  const cone = facing == null ? "" :
    `<path class="photo-map-cone" transform="rotate(${facing})" d="M0,0 L-${x},${y} A${CONE_PX},${CONE_PX} 0 0 1 ${x},${y} Z"/>`;
  return L.divIcon({
    className: "photo-map-camera",
    html: `<svg viewBox="${-half} ${-half} ${2 * half} ${2 * half}" width="${2 * half}" height="${2 * half}">
      ${cone}<circle class="photo-map-camera-dot" r="6"/></svg>`,
    iconSize: [2 * half, 2 * half],
    iconAnchor: [half, half],
  });
}

// Frame the camera and the incident.
function fit(state) {
  const { map, cam, inc } = state;
  if (!cam) return;
  map.invalidateSize();
  if (!map.getSize().x) return; // still hidden: the resize observer frames it once shown
  if (inc && !inc.equals(cam)) map.fitBounds(L.latLngBounds([cam, inc]), { padding: [CONE_PX, CONE_PX], maxZoom: 18, animate: false });
  else map.setView(cam, 18, { animate: false });
}

function draw(state, data) {
  const { group } = state;
  group.clearLayers();
  state.cam = state.inc = null;
  if (!data?.photo) return;
  const cam = L.latLng(data.photo.lat, data.photo.lng);
  const inc = data.incident ? L.latLng(data.incident.lat, data.incident.lng) : null;

  if (data.photo.accuracyM > 8) {
    group.addLayer(L.circle(cam, { radius: data.photo.accuracyM, className: "photo-map-accuracy", interactive: false }));
  }
  if (inc) {
    group.addLayer(L.polyline([cam, inc], { className: "photo-map-line", interactive: false }));
    group.addLayer(L.circleMarker(inc, { radius: 7, className: "photo-map-incident" }).bindTooltip("Incident"));
  }
  group.addLayer(L.marker(cam, { icon: cameraIcon(data.photo.facing), keyboard: false })
    .bindTooltip("Where the photo was taken"));

  state.cam = cam;
  state.inc = inc;
  fit(state);
}

ko.bindingHandlers.photoLocationMap = {
  init(element) {
    const map = L.map(element, {
      zoomControl: false,
      attributionControl: true,
      scrollWheelZoom: "center",
      fadeAnimation: false,
      // A starting view, so Leaflet counts it loaded: until then it ignores
      // invalidateSize, and a map made before it had a size never framed.
      center: [-33.8, 151],
      zoom: 10,
    });
    map.attributionControl.setPrefix(false);
    L.tileLayer(IMAGERY, { maxNativeZoom: 20, maxZoom: 20, attribution: "© NSW Spatial Services" }).addTo(map);
    L.control.zoom({ position: "topright" }).addTo(map);
    const state = { map, group: L.featureGroup().addTo(map), cam: null, inc: null };
    // Made while the viewer may still be hidden or animating in: frame it
    // again whenever it gets (or changes) its size.
    let lastWidth = 0;
    const ro = new ResizeObserver(() => {
      const w = element.clientWidth;
      if (!w || w === lastWidth) return;
      lastWidth = w;
      fit(state);
    });
    ro.observe(element);
    ko.utils.domData.set(element, "photoLocationMap", state);
    ko.utils.domNodeDisposal.addDisposeCallback(element, () => {
      ro.disconnect();
      map.remove();
    });
  },
  update(element, valueAccessor) {
    const state = ko.utils.domData.get(element, "photoLocationMap");
    const data = ko.unwrap(valueAccessor());
    draw(state, data);
  },
};
