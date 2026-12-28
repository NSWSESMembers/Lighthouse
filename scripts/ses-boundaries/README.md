# SES boundary layers

Build-time tools for the unit, cluster and zone boundary layers hosted at
`map.lighthouse-extension.com`, including the four-colour solver that stops
neighbouring units (or clusters) sharing a colour. Run them when Beacon's units
or clusters change.

None of this ships in the extension. Webpack only picks up the generated
`unitColorMap.js` and `clusterColorMap.js` in `src/pages/tasking/utils/`.

## Credentials and data

- `fetchBeacon.mjs` reads the Beacon token from `$BEACON_TOKEN`, or prompts for
  it with the input hidden. Never put a token in a file or on the command line.
- Everything downloaded or built goes in `build/ses-boundaries/`, which is
  gitignored. Don't commit it.
- Uploading uses your own AWS login. No keys, bucket or distribution details
  belong in this folder.

## Setup

```sh
npm install --prefix scripts/ses-boundaries    # turf, kept out of the extension's packages
brew install tippecanoe                        # vector tiles
```

## Build

Run from the repo root. `previous.geojson` is the last `SESUnit_JSON.geojson`:
units inherit their zone from it, and Bingara (`BIN`) keeps its old outline
because Beacon has no boundary for it.

```sh
T=scripts/ses-boundaries; B=build/ses-boundaries; U=src/pages/tasking/utils

node $T/fetchBeacon.mjs
node $T/buildFromBeacon.js $B/beacon previous.geojson $B/SESUnit_JSON.geojson
node $T/buildClusters.js $B/SESUnit_JSON.geojson static/resources/unitClusters.json $B/sesclusters

# Colours: exact four-colouring, checked before it is written
node $T/colourUnits.js $B/SESUnit_JSON.geojson $U/unitColorMap.js 4
node $T/colourUnits.js $B/sesclusters/clusters_full.geojson $U/clusterColorMap.js 4 CLUSTERCODE clusterColorMap

# Labels and tiles. The tile layer is named after the input file, so keep the name.
node $T/labels.js units $B/SESUnit_JSON.geojson $B/labels.geojson
tippecanoe $B/SESUnit_JSON.geojson --no-tile-compression -e $B/tiles
```

`static/resources/unitClusters.json` is the maintained list of which cluster
each unit is in. If only that changed, start from `buildClusters.js` with a copy
of the last `SESUnit_JSON.geojson`.

A new HQ code needs an entry in `INHERIT` in `buildFromBeacon.js` so it gets a
zone; the script warns when one is missing.

## Zones

The seven zone outlines are an older ArcGIS export (`SESZone_JSON.geojson`), not
built from Beacon, and their colours are set by hand in `zoneFillColor()` in
`src/pages/tasking/mapLayers/geoservices.js`. Only the labels are generated:

```sh
node $T/labels.js zones SESZone_JSON.geojson $B/zones_labels.geojson
```
