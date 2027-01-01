// Writes one label point per polygon.
// Usage: node labels.js units|zones input.geojson labels.geojson
const fs = require('fs');
const turf = require('@turf/turf');
const LEVELS = {
  units: { point: turf.centerOfMass, props: ['UNITCODE', 'UNITNAME', 'ZONECODE', 'ZONENAME', 'CLUSTERCODE', 'CLUSTERNAME'] },
  zones: { point: turf.centroid, props: ['ZONECODE', 'ZONENAME'] },
};
const [level, input, output] = process.argv.slice(2);
if (!LEVELS[level] || !output) throw new Error('Usage: node labels.js units|zones input.geojson labels.geojson');
const { point, props } = LEVELS[level];
const features = JSON.parse(fs.readFileSync(input, 'utf8')).features.map((f) => ({
  type: 'Feature',
  geometry: point(f).geometry,
  properties: Object.fromEntries(props.map((p) => [p, f.properties[p]])),
}));
fs.writeFileSync(output, JSON.stringify({ type: 'FeatureCollection', features }, null, 2));
console.log('labels:', features.length);
