// Builds SESUnit_JSON.geojson from the Beacon boundary dumps.
// Usage: node buildFromBeacon.js beaconDir previousUnits.geojson out.geojson
const fs = require('fs');
const [dir, oldPath, out] = process.argv.slice(2);
const hqs = JSON.parse(fs.readFileSync(`${dir}/hqs.json`));
const oldFeats = JSON.parse(fs.readFileSync(oldPath)).features;
const old = Object.fromEntries(oldFeats.map(f => [f.properties.UNITCODE, f.properties]));
// GeoServices has no boundary for these (404) though the HQ still exists: keep the previous polygon
const KEEP_OLD_GEOMETRY = ['BIN'];
// Beacon HQ code -> GeoServices boundary code, where they differ
const BOUNDARY_CODE = { LPP: 'LPS' };
// New HQ codes -> old record to inherit zone/cluster from
const INHERIT = { BME: 'BLU', BMW: 'BLU', PMH: 'PTM', LPP: 'LPS' };
const feats = [];
for (const h of hqs) {
  const code = h.Entity.Code;
  const bcode = BOUNDARY_CODE[code] || code;
  const file = `${dir}/bnd/${bcode}.json`;
  if (KEEP_OLD_GEOMETRY.includes(code)) {
    const f = oldFeats.find(o => o.properties.UNITCODE === code);
    const o = f.properties;
    feats.push({ type: 'Feature', geometry: f.geometry, properties: {
      UNITNAME: h.Entity.Name, UNITCODE: code, CLUSTERNAME: o.CLUSTERNAME, CLUSTERCODE: o.CLUSTERCODE, ZONENAME: o.ZONENAME, ZONECODE: o.ZONECODE,
    } });
    console.log('kept previous geometry for', code);
    continue;
  }
  if (!fs.existsSync(file)) continue;
  const rings = JSON.parse(fs.readFileSync(file)).filter(r => r.points.length);
  if (!rings.length) continue;
  const toRing = r => {
    const c = [...r.points].sort((a, b) => a.sequence - b.sequence).map(p => [p.longitude, p.latitude]);
    const [f, l] = [c[0], c[c.length - 1]];
    if (f[0] !== l[0] || f[1] !== l[1]) c.push(f);
    return c;
  };
  const outer = rings.filter(r => !r.inner_boundary).map(toRing);
  const inner = rings.filter(r => r.inner_boundary).map(toRing);
  if (inner.length) throw new Error(`${code} has holes; handle them`);
  const geometry = outer.length === 1 ? { type: 'Polygon', coordinates: [outer[0]] } : { type: 'MultiPolygon', coordinates: outer.map(r => [r]) };
  const o = old[code] || old[INHERIT[code]];
  if (!o) { console.warn('no zone/cluster for', code); }
  feats.push({ type: 'Feature', geometry, properties: {
    UNITNAME: h.Entity.Name, UNITCODE: code,
    CLUSTERNAME: o?.CLUSTERNAME ?? null, CLUSTERCODE: o?.CLUSTERCODE ?? null,
    ZONENAME: o?.ZONENAME ?? null, ZONECODE: o?.ZONECODE ?? null,
  } });
}
fs.writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features: feats }));
console.log('units:', feats.length);
