// Helpers for the NSW RFS "Fires Near Me" feed (majorIncidents.json), a
// GeoJSON FeatureCollection. Each feature is one incident: a Point, or a
// GeometryCollection of the Point plus a nested GeometryCollection of the
// mapped fire area Polygons. Its details arrive as one HTML string of
// "LABEL: value <br />" pairs in properties.description.
// Everything here is pure so it can be unit tested without Leaflet.

/**
 * Alert levels (properties.category), lowest to highest. The three warning
 * levels use the Australian Warning System colours and a triangle marker;
 * incidents with no alert level get a blue diamond.
 */
const LEVELS = {
  'Not Applicable': { rank: 0, colour: '#1565C0', shape: 'diamond' },
  Advice: { rank: 1, colour: '#FBE032', shape: 'triangle' },
  'Watch and Act': { rank: 2, colour: '#FF7900', shape: 'triangle' },
  'Emergency Warning': { rank: 3, colour: '#D6001C', shape: 'triangle' },
};

/** The feature's alert level as { name, rank, colour, shape }; unknown levels are treated as Not Applicable. */
export function rfsAlertLevel(feature) {
  const name = String(feature?.properties?.category ?? '').trim();
  const known = LEVELS[name];
  return known ? { name, ...known } : { name: name || 'Not Applicable', ...LEVELS['Not Applicable'] };
}

/**
 * The feature's shapes for Leaflet: { points: [lat, lng][], areas: [lat, lng][][][] }
 * (each area is a polygon's rings). Walks nested GeometryCollections.
 */
export function rfsIncidentShapes(feature) {
  const points = [];
  const areas = [];
  const latLng = (c) =>
    Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) ? [c[1], c[0]] : null;
  const addPoint = (c) => {
    const p = latLng(c);
    if (p) points.push(p);
  };
  const addPolygon = (rings) => {
    if (!Array.isArray(rings)) return;
    const out = rings
      .map((ring) => (Array.isArray(ring) ? ring.map(latLng).filter(Boolean) : []))
      .filter((ring) => ring.length >= 3);
    if (out.length) areas.push(out);
  };
  const walk = (g) => {
    if (!g || typeof g !== 'object') return;
    switch (String(g.type).toLowerCase()) {
      case 'point': addPoint(g.coordinates); break;
      case 'multipoint': (g.coordinates || []).forEach(addPoint); break;
      case 'polygon': addPolygon(g.coordinates); break;
      case 'multipolygon': (g.coordinates || []).forEach(addPolygon); break;
      case 'geometrycollection': (g.geometries || []).forEach(walk); break;
      default: break;
    }
  };
  walk(feature?.geometry);
  return { points, areas };
}

const sentenceCase = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/**
 * The description's "LABEL: value" pairs as [label, valueHtml] rows, in feed
 * order, with empty values left out. The value is still the feed's HTML (it
 * can hold a link to a major fire update): sanitise it before display.
 * The alert level row is dropped, as the popup shows the level on its own.
 */
export function rfsIncidentRows(feature) {
  const description = String(feature?.properties?.description ?? '');
  return description
    .split(/<br\s*\/?>/i)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      // The first colon followed by a space ends the label, so a time in it ("... AS AT 9 Dec 3:36AM") survives.
      const m = /^([^<]*?):(?:\s+(.*))?$/s.exec(part);
      if (!m) return ['Details', part];
      const value = (m[2] || '').trim();
      const dated = /^(.+?) AS AT (.+)$/.exec(m[1].trim());
      return dated && value
        ? [sentenceCase(dated[1]), `${dated[2]}: ${value}`]
        : [sentenceCase(m[1].trim()), value];
    })
    .filter(([label, value]) => value && label !== 'Alert level');
}
