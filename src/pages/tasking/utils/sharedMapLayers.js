// Map layers in a shared config. The Layers drawer keeps which overlays are
// on, the basemap and the incidents toggle in their own localStorage keys
// (ov.*, map.base, map.incidentsVisible), so they are not in the saved
// tasking config. A share carries them as config.mapLayers:
//
//   { overlays: { [overlayKey]: boolean }, basemap: string, incidentsVisible: boolean }
//
// Pure so it can be unit tested without Leaflet.

/**
 * Snapshot the map layers for a share.
 * @param {{ overlayKeys: Iterable<string>, isOn: (key: string) => boolean,
 *           basemap?: string|null, incidentsVisible?: boolean }} state
 */
export function captureMapLayers({ overlayKeys, isOn, basemap, incidentsVisible }) {
  const overlays = {};
  for (const key of overlayKeys || []) overlays[key] = !!isOn(key);
  const out = { overlays };
  if (typeof basemap === 'string' && basemap) out.basemap = basemap;
  if (typeof incidentsVisible === 'boolean') out.incidentsVisible = incidentsVisible;
  return out;
}

/**
 * Apply shared map layers. Overlays and basemaps this browser doesn't have
 * are skipped, as is anything missing from an older share, so those keep
 * their current state.
 * @param {*} shared config.mapLayers from a share (may be absent or malformed)
 * @param {{ hasOverlay: (key: string) => boolean, setOverlay: (key: string, on: boolean) => void,
 *           hasBasemap: (key: string) => boolean, setBasemap: (key: string) => void,
 *           setIncidentsVisible: (on: boolean) => void }} ops
 */
export function applyMapLayers(shared, ops) {
  if (!shared || typeof shared !== 'object') return;
  const overlays = shared.overlays;
  if (overlays && typeof overlays === 'object' && !Array.isArray(overlays)) {
    Object.entries(overlays).forEach(([key, on]) => {
      if (typeof on === 'boolean' && ops.hasOverlay(key)) ops.setOverlay(key, on);
    });
  }
  if (typeof shared.basemap === 'string' && ops.hasBasemap(shared.basemap)) {
    ops.setBasemap(shared.basemap);
  }
  if (typeof shared.incidentsVisible === 'boolean') {
    ops.setIncidentsVisible(shared.incidentsVisible);
  }
}
