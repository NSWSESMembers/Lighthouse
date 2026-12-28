// Tags units with their cluster from Lighthouse's unitClusters.json, then dissolves them into clusters.
// Usage: node buildClusters.js SESUnit_JSON.geojson unitClusters.json outDir
const fs = require('fs');
const turf = require('@turf/turf');
const [unitsPath, clustersPath, outDir] = process.argv.slice(2);
const SIMPLIFY_DEG = 0.002; // ~200 m: clusters only show at zoom 7-8
const MIN_PART_KM2 = 0.5;   // drop union slivers, keep small islands (Lord Howe)
const MIN_HOLE_KM2 = 50;    // drop gaps between units, keep real holes (the ACT)

const units = JSON.parse(fs.readFileSync(unitsPath));
const uc = JSON.parse(fs.readFileSync(clustersPath));
const groups = new Map();
for (const f of units.features) {
  const c = uc[f.properties.UNITNAME.replace(' - ', '-')];
  if (!c) throw new Error(`no cluster for ${f.properties.UNITNAME}`);
  f.properties.CLUSTERCODE = c.clusterCode;
  f.properties.CLUSTERNAME = c.clusterName;
  if (!groups.has(c.clusterCode)) groups.set(c.clusterCode, { name: c.clusterName, zone: f.properties.ZONECODE, feats: [] });
  groups.get(c.clusterCode).feats.push(f);
}
fs.writeFileSync(unitsPath, JSON.stringify(units));
console.log('tagged', units.features.length, 'units');

// polyclip can trip on near-coincident vertices; snapping to a coarser grid fixes it
function dissolve(feats) {
  for (const precision of [6, 5]) {
    try {
      return turf.union(turf.featureCollection(feats.map((f) => turf.truncate(f, { precision }))));
    } catch (e) {
      console.warn(`  union at ${precision} dp failed: ${e.message.slice(0, 60)}`);
    }
  }
  throw new Error(`could not dissolve ${feats[0].properties.CLUSTERCODE}`);
}

const km2 = (coords) => turf.area(turf.polygon(coords)) / 1e6;
const full = [], simple = [], labels = [];
for (const [code, g] of groups) {
  const u = g.feats.length === 1 ? g.feats[0] : dissolve(g.feats);
  const polys = (u.geometry.type === 'Polygon' ? [u.geometry.coordinates] : u.geometry.coordinates)
    .filter((p) => km2([p[0]]) >= MIN_PART_KM2)
    .map((p) => [p[0], ...p.slice(1).filter((h) => km2([h]) >= MIN_HOLE_KM2)]);
  const props = { CLUSTERCODE: code, CLUSTERNAME: g.name, ZONECODE: g.zone, UNITS: g.feats.length };
  const f = polys.length === 1 ? turf.polygon(polys[0], props) : turf.multiPolygon(polys, props);
  full.push(f);
  simple.push(turf.simplify(f, { tolerance: SIMPLIFY_DEG, highQuality: true }));
  let pt = turf.centerOfMass(f);
  if (!turf.booleanPointInPolygon(pt, f)) pt = turf.pointOnFeature(f);
  labels.push(turf.point(pt.geometry.coordinates, { CLUSTERCODE: code, CLUSTERNAME: g.name }));
  console.log(code, g.name, `${g.feats.length} units`, `${polys.length} part(s)`);
}
const round = (fc) => JSON.stringify(fc, (k, v) => (typeof v === 'number' && k !== 'UNITS' ? Math.round(v * 1e5) / 1e5 : v));
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(`${outDir}/clusters_full.geojson`, JSON.stringify(turf.featureCollection(full)));
fs.writeFileSync(`${outDir}/clusters.geojson`, round(turf.featureCollection(simple)));
fs.writeFileSync(`${outDir}/labels.geojson`, round(turf.featureCollection(labels)));
