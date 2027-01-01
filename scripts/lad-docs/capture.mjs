/*
  Capture LAD documentation screenshots headlessly against the fake demo data.

    npm run dev && npm run lad:shots
    npm run lad:shots -- --out docs/lad/images     # write straight into the guide
    npm run lad:shots -- --only main,team-expanded  # just some shots
    npm run lad:shots -- --verbose                  # log mock traffic and page errors

  Each shot starts from a fresh page (fresh config, config modal open on
  load), so shots don't leak state into each other. The clock is pinned so
  times in the lists are stable between runs; map tiles are live, so the
  basemap can change if Esri updates it.

  Add a shot: append to SHOTS below. `run(page)` drives the page into the
  state to capture; `target(page)` (optional) returns a locator to crop to,
  otherwise the whole viewport is captured.
*/

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchLad, closeConfigAndLoad, settle } from './launch.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}

// Pinned "now" for repeatable list timestamps: a Monday afternoon in Sydney.
const NOW = arg('now', '2026-10-05T15:30:00+11:00');

const configTab = (id) => ({
  run: async (page) => {
    await page.locator(`#cfgTab-${id}`).click();
    await settle(page, 600);
  },
  target: (page) => page.locator('#configModal .modal-content'),
});

/** Zoom the Situation Map in `steps` clicks of its + button, waiting for each zoom to land. */
async function zoomMapIn(page, steps) {
  for (let i = 0; i < steps; i++) {
    await page.locator('.leaflet-control-zoom-in').click();
    await page.waitForTimeout(500);
  }
  await settle(page, 800);
}

/** A screenshot target covering the bounding box of every element matching `selector`. */
function unionOf(page, selector, pad = 2) {
  return {
    async screenshot(opts) {
      await page.locator(selector).first().scrollIntoViewIfNeeded();
      const boxes = (await Promise.all((await page.locator(selector).all()).map((l) => l.boundingBox()))).filter(Boolean);
      if (!boxes.length) throw new Error(`nothing matched ${selector}`);
      const x = Math.min(...boxes.map((b) => b.x)) - pad;
      const y = Math.min(...boxes.map((b) => b.y)) - pad;
      const right = Math.max(...boxes.map((b) => b.x + b.width)) + pad;
      const bottom = Math.max(...boxes.map((b) => b.y + b.height)) + pad;
      return page.screenshot({ ...opts, clip: { x, y, width: right - x, height: bottom - y } });
    },
  };
}

/** Open the photo viewer for 2610-1207 and wait for the first photo and thumbnails. */
async function openPhotos(page) {
  await closeConfigAndLoad(page);
  const row = page.locator('tr.job-row[data-job-id="70006"]');
  await row.scrollIntoViewIfNeeded();
  await row.locator('.images-button:visible').click();
  await page.locator('#incidentImagesModal').waitFor({ state: 'visible' });
  await settle(page, 1200);
}

/**
 * Open New Radio Log from the Radio Log button on DEM01's tasking under
 * 2610-1207 (70006), so the incident, team and status change are all filled.
 */
async function openTaskingRadioLog(page) {
  await closeConfigAndLoad(page);
  const row = page.locator('tr.job-row[data-job-id="70006"]');
  await row.scrollIntoViewIfNeeded();
  await row.locator('[data-bind*="toggleAndExpand"]').first().click();
  await settle(page, 800);
  await row.locator('button[title="Radio Log"]:visible').first().click();
  await page.locator('#CreateOpsLogModal').waitFor({ state: 'visible' });
  await page.locator('#OpsLogTextInput').fill('Team arrived on scene, starting roof assessment.');
  await settle(page, 600);
}

/** Open the Trackable Asset Library from the config modal's rail link (saves + loads, then opens it). */
async function openAssetLibrary(page) {
  await page.locator('#configModal button:has-text("Trackable Asset Library")').click();
  await page.locator('#trackableAssetsModal').waitFor({ state: 'visible' });
  await settle(page, 1500);
}

/** Expand DEM01 and open the status menu of its `n`th tasking; returns the open menu. */
async function openTaskingStatusMenu(page, n) {
  await closeConfigAndLoad(page);
  const row = page.locator('tr.team-row').first();
  await row.locator('[data-bind*="toggleAndExpand"]').first().click();
  await settle(page, 900);
  await row.locator('.team-status-button').nth(n).click();
  await settle(page, 500);
  return page.locator('.tasking-dropdown-menu.show');
}

/** A library card by its asset name. */
const libraryCard = (page, name) =>
  page.locator('#trackableAssetsModal .card').filter({ has: page.locator('.fs-4', { hasText: new RegExp(`^${name}$`) }) });

// Spotlight's input only searches on keydown, so type rather than fill().
async function openSpotlight(page, query) {
  await closeConfigAndLoad(page);
  await page.keyboard.press('Control+k');
  await settle(page, 600);
  await page.locator('#spotlightSearchInput').pressSequentially(query);
  await settle(page, 600);
}

const spotlightBox = (page) => unionOf(page,
  '#SpotlightSearchModal .input-group, #SpotlightSearchModal .modal-body > .d-flex.flex-wrap, #spotlightResults button', 6);

// just the search box and the command bar under it
const spotlightBar = (page) => unionOf(page,
  '#SpotlightSearchModal .input-group, #SpotlightSearchModal .modal-body > .d-flex.flex-wrap', 6);

const spotlightShot = (query, target = spotlightBar) => ({ run: (page) => openSpotlight(page, query), target });

/*
  Fake overlay feeds. Transport NSW, HazardWatch and RFS Fires Near Me reach LAD through the
  extension's background page (chrome.runtime.sendMessage), which the
  harness stubs, so these answer those messages with invented features
  around Demo City. Positions are [east, north] metres from OVERLAY_ORIGIN
  (the demo HQ); `label` is the callout drawn on the overlay-markers shot.
*/
const OVERLAY_ORIGIN = { lat: -33.815, lng: 151.001 };

/** Google encoded polyline (as in Live Traffic's encodedPolylines) for [east, north] metre offsets. */
function encodePolyline(offsets) {
  const value = (v) => {
    let n = v < 0 ? ~(v << 1) : v << 1;
    let out = '';
    while (n >= 0x20) { out += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
    return out + String.fromCharCode(n + 63);
  };
  let prev = [0, 0];
  return offsets.map(([e, n]) => {
    const lat = Math.round((OVERLAY_ORIGIN.lat + n / 110540) * 1e5);
    const lng = Math.round((OVERLAY_ORIGIN.lng + e / (111320 * Math.cos((OVERLAY_ORIGIN.lat * Math.PI) / 180))) * 1e5);
    const chunk = value(lat - prev[0]) + value(lng - prev[1]);
    prev = [lat, lng];
    return chunk;
  }).join('');
}
const OVERLAY_FEEDS = {
  'transport-incidents': [
    { at: [450, 1250], label: 'Traffic incident', properties: {
      displayName: 'Crash', mainCategory: 'Crash', CategoryIcon: 'Crash',
      roads: [{ mainStreet: 'Banksia Rd', locationQualifier: 'near', suburb: 'Demo River' }],
      adviceA: 'Exercise caution', adviceB: 'Reduced speed limit', otherAdvice: 'One lane closed eastbound.',
      speedLimit: 40, start: '2026-10-05T14:10:00+11:00', hideEndDate: true, attendingGroups: ['Police', 'Tow truck'],
    } },
  ],
  'transport-local-reports': [
    { at: [-550, 1650], label: 'Council report', properties: {
      displayName: 'Flooding', mainCategory: 'Flooding', CategoryIcon: 'Flood', impactingNetwork: true,
      roads: [{ mainStreet: 'Old Ferry Rd', locationQualifier: 'at', suburb: 'Demo Flats' }],
      adviceA: 'Road closed', adviceB: 'Use alternative route', speedLimit: -1, otherAdvice: '<p><strong>The road is closed to through traffic.</strong></p><p>Water over the causeway. Residents can still get in from the east.</p>',
      start: '2026-10-05T08:30:00+11:00', hideEndDate: true,
      OrgName: 'Demo Shire Council', OrgContact: '02 5550 0100',
      // The closed stretch of road, drawn as a line like Live Traffic does.
      encodedPolylines: [{ coords: encodePolyline([[-800, 1480], [-550, 1650], [-300, 1740]]) }],
    } },
  ],
  'transport-cameras': [
    { at: [800, 350], label: 'Traffic camera', properties: { direction: 'N', view: 'Waratah Lane at Kurrajong Rd, looking north', href: '' } },
  ],
};

/** A fake HazardWatch warning area; LAD puts its icon in the middle. */
const HAZARDWATCH_FEED = {
  ring: [[-750, 0], [150, -150], [400, 500], [-100, 900], [-800, 650], [-750, 0]],
  label: 'HazardWatch warning',
  properties: {
    hw_event: 'Flood',
    'hw_AustralianWarningSystem:WarningLevel': 'Watch and Act',
    hw_title: 'Demo River: prepare to evacuate',
    hw_description: '<p>Demo River is expected to reach the moderate flood level this evening. Low-lying parts of Demo River and Demo Flats may be affected.</p><p>Prepare to evacuate and follow the advice of emergency services.</p>',
  },
};

/** A fake RFS Fires Near Me incident: its point, plus the mapped fire area nested as the feed does. */
const RFS_FEED = {
  at: [1000, 1500],
  ring: [[640, 1400], [900, 1290], [1070, 1420], [1060, 1620], [860, 1740], [660, 1640], [640, 1400]],
  label: 'RFS fire',
  properties: {
    title: 'Ironbark Rd, Demo Heights',
    category: 'Advice',
    link: 'https://www.rfs.nsw.gov.au/fire-information/fires-near-me',
    description: 'ALERT LEVEL: Advice <br />LOCATION: Ironbark Rd, Demo Heights 2999 <br />COUNCIL AREA: Demo Shire <br />STATUS: Being controlled <br />TYPE: Grass Fire <br />FIRE: Yes <br />SIZE: 14 ha <br />RESPONSIBLE AGENCY: Rural Fire Service <br />UPDATED: 5 Oct 2026 14:20',
  },
};

/**
 * Close the config, answer the background-page overlay feeds with the fake
 * data above, then switch on the overlay layers `keys` (mapVM.onlineLayers
 * keys) and wait for them to draw. Incidents and assets are hidden so only
 * overlay markers are on the map; the view is centred `centre` metres from
 * OVERLAY_ORIGIN, and is stored as window.__shotCentre.
 */
async function showOverlays(page, keys, { zoom = 15, centre = [0, 0] } = {}) {
  await closeConfigAndLoad(page);
  await page.evaluate(({ keys, zoom, centre, origin, feeds, hw, rfs }) => {
    const vm = window.ko.dataFor(document.body); const mv = vm.mapVM; const map = mv.map;
    const toLngLat = ([e, n]) => [origin.lng + e / (111320 * Math.cos((origin.lat * Math.PI) / 180)), origin.lat + n / 110540];
    const feature = (geometry, properties) => ({ type: 'Feature', geometry, properties });
    const points = (rows) => ({ type: 'FeatureCollection', features: rows.map((r) => feature({ type: 'Point', coordinates: toLngLat(r.at) }, r.properties)) });
    const hazardWatch = { type: 'FeatureCollection', features: [feature({ type: 'Polygon', coordinates: [hw.ring.map(toLngLat)] }, hw.properties)] };
    const rfsFires = { type: 'FeatureCollection', features: [feature({ type: 'GeometryCollection', geometries: [
      { type: 'Point', coordinates: toLngLat(rfs.at) },
      { type: 'GeometryCollection', geometries: [{ type: 'Polygon', coordinates: [rfs.ring.map(toLngLat)] }] },
    ] }, rfs.properties)] };
    sessionStorage.setItem('lighthouseTransportApiKeyCache', 'demo');
    const send = window.chrome.runtime.sendMessage;
    window.chrome.runtime.sendMessage = (msg, cb) => {
      if (feeds[msg?.type]) return setTimeout(() => cb(points(feeds[msg.type])), 0);
      if (/^hazard-watch/.test(msg?.type)) return setTimeout(() => cb(hazardWatch), 0);
      if (msg?.type === 'rfs') return setTimeout(() => cb(rfsFires), 0);
      return send(msg, cb);
    };
    vm.incidentsVisible(false);
    map.removeLayer(mv.assetLayer);
    const [lng, lat] = toLngLat(centre);
    window.__shotCentre = { lat, lng };
    map.setView(window.__shotCentre, zoom, { animate: false });
    keys.forEach((k) => { const e = mv.onlineLayers.get(k); map.addLayer(e.layerGroup); e.refresh(); });
  }, { keys, zoom, centre, origin: OVERLAY_ORIGIN, feeds: OVERLAY_FEEDS, hw: HAZARDWATCH_FEED, rfs: RFS_FEED });
  await settle(page, 2500);
}

/** A `width` x `height` crop of the map around window.__shotCentre, shifted by [dx, dy]. */
function mapCrop(page, width, height, [dx, dy] = [0, 0]) {
  return {
    async screenshot(opts) {
      const box = await page.locator('#map').boundingBox();
      const c = await page.evaluate(() => window.ko.dataFor(document.body).mapVM.map.latLngToContainerPoint(window.__shotCentre));
      return page.screenshot({ ...opts, clip: { x: box.x + c.x - width / 2 + dx, y: box.y + c.y - height / 2 + dy, width, height } });
    },
  };
}

// One starred row, with a red box around its star.
const starredRow = (row) => ({
  run: async (page) => {
    await closeConfigAndLoad(page);
    const button = page.locator(row).first().locator('.pin-btn');
    await button.click();
    await page.mouse.move(5, 995);
    await settle(page, 2500); // let the row stop flashing
    // Drawn over the page: the cell clips an outline on the button itself.
    await button.evaluate((el) => {
      const r = el.querySelector('i').getBoundingClientRect();
      const box = document.body.appendChild(document.createElement('div'));
      box.style.cssText = `position:fixed;z-index:99999;border:3px solid #e03e3e;border-radius:4px;`
        + `left:${r.x + r.width / 2 - 15}px;top:${r.y + r.height / 2 - 15}px;width:30px;height:30px;box-sizing:border-box`;
    });
  },
  target: (page) => page.locator(row).first(),
});

const SHOTS = {
  'config-data': configTab('data'),
  'config-incident-filters': configTab('filters'),
  'config-map-markers': configTab('map'),
  // Restore Defaults clicked: its own modal, with the groups to clear.
  'config-restore-defaults': {
    run: async (page) => {
      await page.locator('#configModal button:has-text("Restore Defaults")').click();
      await page.locator('#restoreDefaultsModal').waitFor({ state: 'visible' });
      await settle(page, 600);
    },
    target: (page) => page.locator('#restoreDefaultsModal .modal-content'),
  },
  // Map markers tab with the Asset markers section open (overlapping
  // markers setting and its options).
  'config-asset-markers': {
    run: async (page) => {
      await page.locator('#cfgTab-map').click();
      await settle(page, 400);
      await page.locator('button[data-bs-target="#cfgSub-mapAssets"]').click();
      await settle(page, 600);
    },
    target: (page) => page.locator('#configModal .modal-content'),
  },
  // Map layers tab: a few overlays on, rain radar faded to 40%.
  'config-layer-order': {
    run: async (page) => {
      await page.evaluate(() => {
        const vm = window.ko.dataFor(document.body);
        ['sesUnitLocations', 'unit-boundary', 'bomRadar'].forEach((k) => vm.mapVM.setOverlayVisible(k, true));
      });
      await page.locator('#cfgTab-layers').click();
      await settle(page, 600);
      const radar = page.locator('#cfgPane-layers .layer-stack-row').filter({ hasText: 'BOM Rain Radar Still' });
      await radar.locator('input[type=range]').fill('40');
      await page.locator('#cfgPane-layers .layer-stack-list').evaluate((el) => { el.scrollTop = 0; });
      await settle(page, 300);
    },
    target: (page) => page.locator('#configModal .modal-content'),
  },
  'config-collab-layers': configTab('collab'),
  'config-layout': configTab('sidebar'),
  'config-starred': configTab('starred'),
  // With the new-incident sound on, so its choices show.
  'config-appearance': {
    run: async (page) => {
      await configTab('appearance').run(page);
      await page.locator('#incidentAlertSoundToggle').check();
      // The choices make the pane scroll: grow it to show the whole tab.
      await page.setViewportSize({ width: page.viewportSize().width, height: 1350 });
      await page.addStyleTag({ content: '#configModal .config-settings, #configModal #configForm, #configModal .config-panes { height: auto !important; }' });
      await settle(page, 300);
    },
    target: configTab('appearance').target,
  },
  'config-instant-task': configTab('suggest'),

  main: { run: closeConfigAndLoad },

  // The Situation Map pane as it opens: incidents, teams, assets, controls and legend.
  // The guide uses it as situation-map.jpg (sips -s format jpeg -s formatOptions 85) to keep it small.
  'situation-map': {
    launch: { viewport: { width: 1800, height: 1100 } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.mouse.move(0, 0);
      await settle(page, 2500);
    },
    target: (page) => page.locator('#map'),
  },

  // The map legend, expanded.
  legend: {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const body = document.querySelector('.legend-body');
        if (body && getComputedStyle(body).display === 'none') document.querySelector('.toggle-legend').click();
      });
      await settle(page, 600);
    },
    target: (page) => page.locator('.legend-container'),
  },

  // One team row of each colour: DEM03 and DEM04 get enough taskings to turn
  // yellow and red (the fake teams have two at most).
  'team-register': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const counts = { DEM03: 3, DEM04: 4 };
        window.ko.dataFor(document.body).teams().forEach((t) => {
          if (counts[t.callsign()]) t.taskedJobCount(counts[t.callsign()]);
        });
      });
      await settle(page, 2500); // let the changed counts stop flashing
    },
    target: (page) => page.locator('#paneTop'),
  },

  'team-expanded': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('tr.team-row').first().locator('[data-bind*="toggleAndExpand"]').first().click();
      await page.mouse.move(5, 995); // off the row, so no countdown tooltip opens
      await settle(page, 800);
    },
    target: (page) => page.locator('#paneTop'),
  },

  'team-history': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('tr.team-row').first().locator('[data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
      await page.locator('.team-history-button').first().click();
      await settle(page, 1200);
    },
    target: (page) => page.locator('#teamTimelineModal .modal-content'),
  },

  'incident-expanded': {
    // Taller, so the whole expanded panel fits in the incident pane.
    launch: { viewport: { width: 1600, height: 1300 } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      // Expand a tasked incident with a tag and a separate contact, so the
      // tags, the "Called By" line and the taskings list are all visible.
      await page.locator('tr.job-row[data-job-id="70005"] [data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
      // The register's sticky header would cover the top of the crop.
      await page.addStyleTag({ content: 'table.jobs > thead { visibility: hidden; }' });
    },
    target: (page) => page.locator('tr.job-row .job-details:visible'),
  },

  'starred-incident-row': starredRow('tr.job-row[data-job-id="70005"]'),
  'starred-team-row': starredRow('tr.team-row'),

  // Team register's toolbar buttons (star -> gear), without the search box.
  'register-controls': {
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, '#paneTop .pane-toolbar button:visible:not(.input-group button)'),
  },

  // "In map view only": zoom the map in so only part of the area is
  // visible, then turn the toggle on for both registers.
  'in-view-only': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await zoomMapIn(page, 2);
      await page.locator('button[title="Only list teams within the current map view"]').click();
      await page.locator('button[title="Only list incidents within the current map view"]').click();
      await settle(page, 800);
    },
  },

  'in-view-toggle-active': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await zoomMapIn(page, 2);
      await page.locator('button[title="Only list incidents within the current map view"]').click();
      await settle(page, 800);
    },
    target: (page) => page.locator('#paneBottom .pane-toolbar'),
  },

  // The indicators under an incident ID: photos, outstanding actions and
  // ICEMS. 70006 (2610-1207) has all three.
  'incident-row-icons': {
    run: closeConfigAndLoad,
    target: (page) => page.locator('tr.job-row[data-job-id="70006"]'),
  },
  'icon-incident-photo': {
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, 'tr.job-row[data-job-id="70006"] .images-button:visible', 1),
  },
  'icon-icems': {
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, 'tr.job-row[data-job-id="70006"] em.fa-share-alt:visible', 1),
  },

  // Just the thumbtack + count, for inline use in the text.
  'icon-action-pin': {
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, 'tr.job-row[data-job-id="70001"] .action-required-button:visible', 1),
  },

  // ...and the grouped "xN" pills on the expanded incident.
  'incident-action-pills': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('tr.job-row[data-job-id="70001"] [data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
    },
    target: (page) => unionOf(page, 'tr.job-row[data-job-id="70001"] #actionRequiredTags > span', 10),
  },

  // Incident photo viewer (2610-1207 has three fake photos).
  'incident-photos': {
    run: openPhotos,
    target: (page) => page.locator('#incidentImagesModal .modal-content'),
  },
  // The viewer's Photo details for photo 1: when and where it was taken,
  // and the tiny map (the harness gives photos 1 and 2 fake EXIF).
  'incident-photo-details': {
    run: openPhotos,
    // Its contents: the panel itself stretches to the bottom of the column.
    target: (page) => unionOf(page, '#incidentImagesModal .incident-photo-details > *', 8),
  },
  // The Incident Photos layer: 2610-1207's photo pin over its marker,
  // hovered so its three photos fan out with the tooltip above.
  'map-incident-photos': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const vm = window.ko.dataFor(document.body);
        const job = vm.filteredJobs().find((j) => j.id() === 70006);
        window.__shotCentre = { lat: job.address.latitude(), lng: job.address.longitude() };
        vm.mapVM.map.setView(window.__shotCentre, 17, { animate: false });
        vm.mapVM.setOverlayVisible('incidentPhotos', true);
      });
      await settle(page, 2000);
      await page.locator('.lh-photo-pin').first().hover();
      await settle(page, 600);
    },
    target: (page) => mapCrop(page, 360, 240, [0, -50]),
  },
  'incident-photos-zoomed': {
    run: async (page) => {
      await openPhotos(page);
      await page.locator('#incidentImagesModal button[title="Zoom to actual size"]').click();
      await settle(page, 600);
      // Pan to the middle of the photo (what drag-to-pan does): scroll the
      // zoomed preview box so the damaged roof is in view.
      await page.evaluate(() => {
        const box = [...document.querySelectorAll('#incidentImagesModal *')]
          .find((el) => el.scrollWidth > el.clientWidth + 50 && el.scrollHeight > el.clientHeight + 50);
        if (box) box.scrollTo((box.scrollWidth - box.clientWidth) / 2, (box.scrollHeight - box.clientHeight) * 0.35);
      });
      await settle(page, 400);
    },
    target: (page) => page.locator('#incidentImagesModal .modal-content'),
  },

  // Incident marker hover popup for 2610-1207: priority/type, address,
  // situation, status + unit, ICEMS agency badges and the action badge.
  // Agencies load when the incident is expanded, so expand it first, then
  // focus the map on it and hover its marker.
  // The incident popup's action buttons (Task Team, timeline, ops log, Beacon, refresh).
  'incident-popup-actions': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      const row = page.locator('tr.job-row[data-job-id="70006"]');
      await row.scrollIntoViewIfNeeded();
      await row.locator('[data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
      await row.locator('[data-bind*="click: j.focusMap"]').first().click(); // opens the incident's popup
      await settle(page, 1500);
      await page.mouse.move(0, 0);
      await settle(page, 400);
    },
    target: (page) => unionOf(page, '.leaflet-popup .text-center.mt-2 > .dropdown > button', 3),
  },

  'incident-hover': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      const row = page.locator('tr.job-row[data-job-id="70006"]');
      await row.scrollIntoViewIfNeeded();
      await row.locator('[data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
      await row.locator('[data-bind*="click: j.focusMap"]').first().click();
      await settle(page, 1500);
      // Focusing opens the incident's popup; its pointer sits just above the
      // marker. Note that spot, close the popup, then hover the marker.
      const tip = await page.locator('.leaflet-popup-tip-container').boundingBox();
      await page.locator('.leaflet-popup-close-button').click();
      await settle(page, 400);
      await page.mouse.move(tip.x + tip.width / 2, tip.y + tip.height + 8);
      await page.locator('.leaflet-tooltip.job-tooltip').waitFor();
      await settle(page, 400);
    },
    target: (page) => unionOf(page, '.leaflet-tooltip.job-tooltip', 30),
  },

  // "Open in Beacon" with no Beacon Remote tab registered: LAD explains why
  // and offers to open the page in a new window instead.
  'remote-tab-missing': {
    launch: { remoteTab: 'missing' },
    run: async (page) => {
      await closeConfigAndLoad(page);
      const row = page.locator('tr.job-row[data-job-id="70006"]');
      await row.scrollIntoViewIfNeeded();
      await row.locator('[data-bind*="toggleAndExpand"]').first().click();
      await settle(page, 800);
      await page.locator('tr.job-row[data-job-id="70006"] button:has-text("Open in Beacon")').first().click();
      await page.locator('#alerts-container .alert').first().waitFor();
      await settle(page, 600);
    },
    target: (page) => page.locator('#alerts-container .alert').first(),
  },

  // Trackable Asset Library: search, Talkgroup/Type/Satellite filters and
  // the asset cards (DEM02 has a satellite tracker, DEMB1 is satellite-only
  // with an inactive tracker).
  'trackable-assets-library': {
    run: openAssetLibrary,
    target: (page) => page.locator('#trackableAssetsModal .modal-content'),
  },

  // The same list narrowed to satellite-tracked assets: DEM02 (active tracker)
  // and DEMB1 (satellite-only, tracker not active -> crossed-out icon).
  'trackable-assets-library-satellite': {
    run: async (page) => {
      await openAssetLibrary(page);
      await page.locator('#trackableAssetsModal select[aria-label="Filter by location source"]').selectOption({ label: 'Satellite tracker' });
      await settle(page, 600);
    },
    target: (page) => page.locator('#trackableAssetsModal .modal-content'),
  },

  // Asset popup for DEM02, opened with the library's "Show on map" button.
  'asset-popup': {
    run: async (page) => {
      await openAssetLibrary(page);
      await libraryCard(page, 'DEM02').locator('button[title="Show on map"]').click();
      await page.locator('.leaflet-popup .veh-pop').waitFor();
      await settle(page, 1200);
    },
    target: (page) => page.locator('.leaflet-popup-content-wrapper'),
  },

  // Hover Details on: the tooltip over the vessel DEMB1's pin (owning unit,
  // type and class). Show on map opens its popup, which hides the tooltip,
  // so close the popup first, then hover the pin.
  'asset-hover-details': {
    launch: { config: { assetHoverInfo: true } },
    run: async (page) => {
      await openAssetLibrary(page);
      await libraryCard(page, 'DEMB1').locator('button[title="Show on map"]').click();
      await page.locator('.leaflet-popup .veh-pop').waitFor();
      await settle(page, 1200);
      await page.locator('.leaflet-popup-close-button').click();
      await settle(page, 400);
      await page.locator('.leaflet-marker-icon:has-text("DEMB1") .asset-pin__body').first().hover();
      await page.locator('.leaflet-tooltip.asset-tooltip').waitFor();
      await settle(page, 400);
    },
    target: (page) => unionOf(page, '.leaflet-tooltip.asset-tooltip, .leaflet-marker-icon:has-text("DEMB1")', 24),
  },

  // The status menu opened from a tasking in 2610-1207's map popup.
  'popup-status-menu': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      const row = page.locator('tr.job-row[data-job-id="70006"]');
      await row.scrollIntoViewIfNeeded();
      await row.locator('[data-bind*="click: j.focusMap"]').first().click(); // opens the incident's popup
      await page.locator('.leaflet-popup .team-status-button').first().waitFor();
      await settle(page, 1500);
      await page.locator('.leaflet-popup .team-status-button').first().click();
      await page.locator('.tasking-dropdown-menu.show').waitFor();
      await settle(page, 600);
      await page.mouse.move(0, 0);
      await settle(page, 300);
    },
    target: (page) => unionOf(page, '.leaflet-popup-content-wrapper, .tasking-dropdown-menu.show', 4),
  },

  // The Layers drawer's button to the Map layers settings, for inline use.
  'icon-layer-order': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      const open = await page.locator('.ld-panel').evaluate((el) => !el.classList.contains('d-none'));
      if (!open) await page.locator('.ld-toggle-btn').click();
      await settle(page, 300);
    },
    target: (page) => unionOf(page, '.ld-stack-btn', 1),
  },

  // Inline satellite icons (active / crossed out) for the guide text.
  'icon-satellite': {
    launch: { scale: 3 },
    run: openAssetLibrary,
    target: (page) => unionOf(page, '#trackableAssetsModal .card:has(.fs-4:text-is("DEM02")) .sat-icon:visible', 2),
  },
  'icon-show-on-map': {
    run: openAssetLibrary,
    target: (page) => unionOf(page, '#trackableAssetsModal .card:has(.fs-4:text-is("DEM02")) button[title="Show on map"]', 1),
  },
  'icon-satellite-inactive': {
    launch: { scale: 3 },
    run: openAssetLibrary,
    target: (page) => unionOf(page, '#trackableAssetsModal .card:has(.fs-4:text-is("DEMB1")) .sat-icon:visible', 2),
  },

  // Overlapping asset markers spread out at street level: the demo's five
  // assets (matched + unmatched layers) moved close together, so some stay
  // upright, one swings around its position and two move out on lines.
  'asset-markers-spread': {
    launch: { scale: 2 },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const mv = window.ko.dataFor(document.body).mapVM;
        mv.map.addLayer(mv.unmatchedAssetLayer);
      });
      await settle(page, 1500);
      await page.evaluate(() => {
        const mv = window.ko.dataFor(document.body).mapVM; const map = mv.map;
        const ms = [];
        mv.assetLayer.eachLayer((m) => ms.push(m));
        mv.unmatchedAssetLayer.eachLayer((m) => ms.push(m));
        const c = map.getCenter();
        map.setView(c, 18, { animate: false });
        const p0 = map.latLngToContainerPoint(c);
        const offsets = [[0, 0], [34, 6], [-30, 14], [6, -4], [8, 44]];
        ms.forEach((m, i) => { if (offsets[i]) m.setLatLng(map.containerPointToLatLng(p0.add(offsets[i]))); });
        window.__shotCentre = c;
        mv.assetPinLayout.run();
      });
      await settle(page, 1200);
    },
    target: (page) => ({
      async screenshot(opts) {
        const box = await page.locator('#map').boundingBox();
        const c = await page.evaluate(() => window.ko.dataFor(document.body).mapVM.map.latLngToContainerPoint(window.__shotCentre));
        return page.screenshot({ ...opts, clip: { x: box.x + c.x - 170, y: box.y + c.y - 180, width: 340, height: 300 } });
      },
    }),
  },

  // A selected vehicle's breadcrumb trail: fixes are recorded as positions
  // arrive, so seed one (30 minutes, a fix every 5) leading to its marker,
  // then open its popup.
  'asset-trail': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const mv = window.ko.dataFor(document.body).mapVM; const map = mv.map;
        let m = null;
        mv.assetLayer.eachLayer((l) => { m ||= l; });
        map.setView(m.getLatLng(), 16, { animate: false });
        const p0 = map.latLngToContainerPoint(m.getLatLng());
        const offsets = [[250, 210], [205, 150], [185, 95], [120, 75], [55, 40], [0, 0]];
        const fixes = offsets.map(([dx, dy], i) => {
          const ll = map.containerPointToLatLng(p0.add([dx, dy]));
          return { lat: ll.lat, lng: ll.lng, t: Date.now() - (offsets.length - 1 - i) * 5 * 60 * 1000 };
        });
        mv.assetTrails.trails.set(String(m._assetId), fixes);
        window.__shotMarker = m;
        m.openPopup();
      });
      await settle(page, 1500);
    },
    target: (page) => ({
      async screenshot(opts) {
        const box = await page.locator('#map').boundingBox();
        const c = await page.evaluate(() => window.ko.dataFor(document.body).mapVM.map.latLngToContainerPoint(window.__shotMarker.getLatLng()));
        return page.screenshot({ ...opts, clip: { x: box.x + c.x - 200, y: box.y + c.y - 440, width: 490, height: 690 } });
      },
    }),
  },

  // The same trail shown by hovering the marker, without opening its popup.
  'asset-trail-hover': {
    launch: { scale: 2 },
    run: async (page) => {
      await SHOTS['asset-trail'].run(page);
      await page.evaluate(() => {
        const map = window.ko.dataFor(document.body).mapVM.map;
        window.__shotMarker.closePopup();
        // Centre on the middle of the trail, which runs down and right of the marker.
        map.panTo(map.containerPointToLatLng(map.latLngToContainerPoint(window.__shotMarker.getLatLng()).add([125, 105])), { animate: false });
      });
      await settle(page, 800);
      const box = await page.locator('#map').boundingBox();
      const c = await page.evaluate(() => window.ko.dataFor(document.body).mapVM.map.latLngToContainerPoint(window.__shotMarker.getLatLng()));
      await page.mouse.move(box.x + c.x, box.y + c.y - 22);
      await settle(page, 800);
    },
    target: (page) => ({
      async screenshot(opts) {
        const box = await page.locator('#map').boundingBox();
        const c = await page.evaluate(() => window.ko.dataFor(document.body).mapVM.map.latLngToContainerPoint(window.__shotMarker.getLatLng()));
        return page.screenshot({ ...opts, clip: { x: box.x + c.x - 110, y: box.y + c.y - 80, width: 420, height: 340 } });
      },
    }),
  },

  // New Radio Log opened from a tasking: Radio tag selected, incident and
  // team filled, current status + "update to" in the footer.
  'radio-log-dialog': {
    launch: { viewport: { width: 1400, height: 1000 } },
    run: openTaskingRadioLog,
    target: (page) => page.locator('#CreateOpsLogModal .modal-content'),
  },

  // ...with On site picked: the status change details and the footer.
  'radio-log-status-change': {
    launch: { viewport: { width: 1400, height: 1000 } },
    run: async (page) => {
      await openTaskingRadioLog(page);
      await page.locator('#CreateOpsLogModal .modal-footer .dropup .dropdown-toggle').click();
      await page.locator('#CreateOpsLogModal .modal-footer .dropdown-item:has-text("On site")').click();
      await page.locator('#CreateOpsLogModal .ops-log-status-details button:has-text("+30")').click();
      // don't capture the +30 button in its hover/focus state
      await page.mouse.move(0, 0);
      await page.evaluate(() => document.activeElement?.blur());
      await settle(page, 800);
    },
    target: (page) => unionOf(page, '#CreateOpsLogModal .ops-log-status-details, #CreateOpsLogModal .modal-footer', 0),
  },

  // Blank New Radio Log pointed at a team that isn't tasked to the incident
  // (DEM02 on 2610-1207): the Task Team / Task Team & SMS choice in the footer.
  'radio-log-task-team': {
    launch: { viewport: { width: 1400, height: 1000 } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('#paneTop button[title="Radio Log"]:visible').first().click();
      await page.locator('#CreateOpsLogModal').waitFor({ state: 'visible' });
      await settle(page, 600); // the dialog focuses Text once shown
      await page.locator('#CreateOpsLogModal input[placeholder^="Search by incident"]').fill('2610-1207');
      await page.locator('#CreateOpsLogModal ul[data-ops-log-dropdown="job"] button').first().dispatchEvent('mousedown');
      await page.locator('#CreateOpsLogModal input[placeholder^="Search by team"]').fill('DEM02');
      await page.locator('#OpsLogTextInput').fill('DEM02 available, tasking to this incident.');
      await page.locator('#CreateOpsLogModal .modal-footer button:has-text("Task Team & SMS")').click();
      await page.mouse.move(0, 0);
      await settle(page, 600);
    },
    target: (page) => page.locator('#CreateOpsLogModal .modal-footer'),
  },

  // The Layers panel: search, the section rail and one overlay group.
  overlays: {
    launch: { viewport: { width: 1800, height: 1200 } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('.ld-toggle-btn').click();
      await page.locator('.ld-rail-item', { hasText: 'NSW SES Geoservices' }).click();
      await page.mouse.move(0, 0);
      await settle(page, 600);
    },
    target: (page) => page.locator('.ld-panel'),
  },

  // The Layers panel's Basemap section: a picture per basemap.
  basemap: {
    launch: { viewport: { width: 1800, height: 1200 } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('.ld-toggle-btn').click();
      await page.locator('.ld-rail-item', { hasText: 'Basemap' }).click();
      await page.mouse.move(0, 0);
      await settle(page, 1500);
    },
    target: (page) => page.locator('.ld-panel'),
  },

  // The Layers panel's Presets section with Roads on from its map button.
  // The crop runs from the Layers button down past the pinned preset buttons.
  'layer-presets': {
    launch: { viewport: { width: 1800, height: 1200 }, scale: 2 },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('.lp-btn[data-id="roads"]').click();
      await page.locator('.ld-toggle-btn').click();
      await page.locator('.ld-rail-item', { hasText: 'Presets' }).click();
      await page.mouse.move(0, 0);
      await settle(page, 1500);
    },
    target: (page) => ({
      async screenshot(opts) {
        const btn = await page.locator('.ld-toggle-btn').boundingBox();
        const panel = await page.locator('.ld-panel').boundingBox();
        const x = btn.x - 8; const y = btn.y - 10;
        return page.screenshot({ ...opts, clip: { x, y, width: panel.x + panel.width + 8 - x, height: panel.y + panel.height + 8 - y } });
      },
    }),
  },

  // Overlay load status in the Layers panel: counts for loaded overlays and a
  // failed one. BOM Rain Radar Still fails here because its tiles come
  // through Beacon, which the mock doesn't serve -- a real error state. The
  // crop runs from the Layers button (with its failed badge) to that row.
  'overlay-status': {
    launch: { viewport: { width: 1800, height: 1200 }, scale: 2 },
    run: async (page) => {
      const keys = ['transport-incidents', 'hazardwatch-warnings', 'sesUnitLocations', 'bomRadar'];
      await showOverlays(page, keys);
      // showOverlays adds the layers directly; mark their rows on as a click would
      await page.evaluate((keys) => {
        keys.forEach((k) => localStorage.setItem(`ov.online-${k}`, '1'));
        window.ko.dataFor(document.body).mapVM.layersDrawer.refresh();
      }, keys);
      const open = await page.locator('.ld-panel').evaluate((el) => !el.classList.contains('d-none'));
      if (!open) await page.locator('.ld-toggle-btn').click();
      await page.locator('.ld-rail-item', { hasText: 'On the map' }).click();
      await page.mouse.move(0, 0);
      await settle(page, 2000);
    },
    target: (page) => ({
      async screenshot(opts) {
        const btn = await page.locator('.ld-toggle-btn').boundingBox();
        const panel = await page.locator('.ld-panel').boundingBox();
        const row = await page.locator('.ld-overlay-btn[data-key="online-bomRadar"]').boundingBox();
        const x = btn.x - 8; const y = btn.y - 10;
        return page.screenshot({ ...opts, clip: { x, y, width: panel.x + panel.width + 8 - x, height: row.y + row.height + 6 - y } });
      },
    }),
  },

  // Overlay layers that drop clickable markers on the map, each labelled:
  // a Transport NSW incident, council report and camera, a HazardWatch warning (area +
  // icon), an RFS fire (area + icon) and an SES unit HQ (unit locations ship with the extension; the
  // rest is fake). Incidents and assets are hidden.
  'overlay-markers': {
    launch: { viewport: { width: 1800, height: 1000 }, scale: 2 },
    run: async (page) => {
      await showOverlays(page, ['transport-incidents', 'transport-cameras', 'hazardwatch-warnings', 'rfs-fires', 'sesUnitLocations'], { centre: [0, 850] });
      await page.evaluate(({ feeds, hw, rfs }) => {
        const mv = window.ko.dataFor(document.body).mapVM; const map = mv.map;
        const labels = [];
        // The incidents layer draws the incident feed, then the council reports feed.
        const layerRows = {
          'transport-incidents': [...feeds['transport-incidents'], ...feeds['transport-local-reports']],
          'transport-cameras': feeds['transport-cameras'],
        };
        for (const [key, rows] of Object.entries(layerRows)) {
          let i = 0;
          // Markers only: hazard lines and areas share the layer group.
          mv.onlineLayers.get(key).layerGroup.eachLayer((m) => m.options.icon && labels.push([m, rows[i++]?.label]));
        }
        const markersOf = (key) => { const out = []; const walk = (g) => g.eachLayer((l) => (l.getLatLng && l.options.icon ? out.push(l) : l.eachLayer && walk(l))); walk(mv.onlineLayers.get(key).layerGroup); return out; };
        markersOf('hazardwatch-warnings').forEach((m) => labels.push([m, hw.label]));
        markersOf('rfs-fires').forEach((m) => labels.push([m, rfs.label]));
        // The unit HQ marker nearest the view centre.
        const hq = markersOf('sesUnitLocations').sort((a, b) => map.distance(a.getLatLng(), window.__shotCentre) - map.distance(b.getLatLng(), window.__shotCentre))[0];
        labels.push([hq, 'SES unit HQ']);
        labels.forEach(([m, text]) => text && m.bindTooltip(text, { permanent: true, direction: 'right', offset: [12, 0], className: 'shot-callout' }).openTooltip());
        const style = document.createElement('style');
        style.textContent = '.shot-callout{font-size:13px;font-weight:600;padding:3px 8px;border:2px solid #1f6feb;color:#1f2328}.shot-callout.leaflet-tooltip-right:before{border-right-color:#1f6feb}';
        document.head.appendChild(style);
      }, { feeds: Object.fromEntries(Object.entries(OVERLAY_FEEDS).map(([k, rows]) => [k, rows.map((r) => ({ label: r.label }))])), hw: { label: HAZARDWATCH_FEED.label }, rfs: { label: RFS_FEED.label } });
      await settle(page, 800);
    },
    target: (page) => mapCrop(page, 640, 580, [60, 0]),
  },

  // The popup from clicking an overlay marker (the traffic incident).
  'overlay-marker-popup': {
    launch: { viewport: { width: 1800, height: 1000 } },
    run: async (page) => {
      await showOverlays(page, ['transport-incidents'], { centre: [450, 1250], zoom: 16 });
      await page.evaluate(() => {
        window.ko.dataFor(document.body).mapVM.onlineLayers.get('transport-incidents').layerGroup.getLayers().find((m) => m.options.icon).openPopup(); // the traffic incident, not the council report
      });
      await settle(page, 1000);
    },
    target: (page) => mapCrop(page, 380, 320, [0, -110]),
  },

  // The same popup dragged aside by its grip: tip hidden, leader line to the marker.
  'popup-moved': {
    launch: { viewport: { width: 1800, height: 1000 } },
    run: async (page) => {
      await showOverlays(page, ['transport-incidents'], { centre: [450, 1250], zoom: 16 });
      await page.evaluate(() => {
        window.ko.dataFor(document.body).mapVM.onlineLayers.get('transport-incidents').layerGroup.getLayers().find((m) => m.options.icon).openPopup();
      });
      await settle(page, 1000);
      const grip = await page.locator('.leaflet-popup .lh-popup-grip').boundingBox();
      await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
      await page.mouse.down();
      await page.mouse.move(grip.x + 190, grip.y - 70, { steps: 10 });
      await page.mouse.up();
      await settle(page, 500);
    },
    target: (page) => mapCrop(page, 600, 380, [90, -150]),
  },

  // An RFS Fires Near Me fire: its alert-level icon, the shaded fire area and its popup.
  'rfs-fire-popup': {
    launch: { viewport: { width: 1800, height: 1000 }, scale: 2 },
    run: async (page) => {
      await showOverlays(page, ['rfs-fires'], { centre: [860, 1520], zoom: 15 });
      await page.evaluate(() => {
        const mv = window.ko.dataFor(document.body).mapVM;
        const out = []; const walk = (g) => g.eachLayer((l) => (l.getLatLng && l.options.icon ? out.push(l) : l.eachLayer && walk(l)));
        walk(mv.onlineLayers.get('rfs-fires').layerGroup);
        out[0].openPopup();
      });
      await settle(page, 1200);
    },
    target: (page) => mapCrop(page, 560, 560, [0, -120]),
  },

  // Enroute Team Lines (Varley Lines): the dashed line from an Enroute team's
  // asset to its incident, with the hover tooltip (distance, position age).
  'enroute-lines': {
    launch: { viewport: { width: 1600, height: 1000 }, scale: 2 },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await settle(page, 1500);
      await page.evaluate(() => {
        const mv = window.ko.dataFor(document.body).mapVM; const map = mv.map;
        const lines = []; const walk = (g) => g.eachLayer((l) => (l.getLatLngs ? lines.push(l) : l.eachLayer && walk(l)));
        walk(mv.onlineLayers.get('enrouteLines').layerGroup);
        const line = lines[0];
        map.fitBounds(line.getBounds(), { padding: [300, 300], animate: false });
        window.__shotCentre = line.getBounds().getCenter();
        window.__shotLine = line;
      });
      await settle(page, 1500);
      // Hover along the line until the pointer lands on a dash, not a gap.
      const box = await page.locator('#map').boundingBox();
      for (let f = 0.6; f < 0.8; f += 0.02) {
        const pt = await page.evaluate((f) => {
          const map = window.ko.dataFor(document.body).mapVM.map;
          const [a, b] = window.__shotLine.getLatLngs();
          const p = map.latLngToContainerPoint(a).multiplyBy(1 - f).add(map.latLngToContainerPoint(b).multiplyBy(f));
          return { x: p.x, y: p.y };
        }, f);
        await page.mouse.move(box.x + pt.x, box.y + pt.y);
        await settle(page, 150);
        if (await page.locator('.enroute-line-tooltip').count()) break;
      }
      await settle(page, 500);
    },
    target: (page) => ({
      async screenshot(opts) {
        const box = await page.locator('#map').boundingBox();
        const [a, b] = await page.evaluate(() => {
          const map = window.ko.dataFor(document.body).mapVM.map;
          return window.__shotLine.getLatLngs().map((ll) => map.latLngToContainerPoint(ll)).map(({ x, y }) => ({ x, y }));
        });
        const x = Math.min(a.x, b.x) - 130; const y = Math.min(a.y, b.y) - 60;
        return page.screenshot({ ...opts, clip: { x: box.x + x, y: box.y + y, width: Math.abs(a.x - b.x) + 260, height: Math.abs(a.y - b.y) + 120 } });
      },
    }),
  },

  // The "This tab was paused" dialog, in dark mode.
  'tab-paused-dark': {
    launch: { config: { darkMode: true } },
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const vm = window.ko.dataFor(document.body);
        vm.pausedLogin('ok');
        vm.tabPaused(true);
      });
      await settle(page, 600);
    },
    target: (page) => unionOf(page, '#tab-paused .tab-paused__card', 40),
  },

  spotlight: {
    run: async (page) => {
      await openSpotlight(page, 'DEM0');
    },
  },

  // Command shots crop to the search box, command bar and results (or the dialog it opens).
  'spotlight-msg': {
    run: async (page) => {
      await openSpotlight(page, 'msg dem02');
    },
    target: spotlightBox,
  },

  // The steps of the task, radio and log commands.
  'spotlight-task-1': spotlightShot('task '),
  'spotlight-task-2': spotlightShot('task dem02'),
  'spotlight-task-3': spotlightShot('task dem02 2610-1201', spotlightBox),
  'spotlight-radio-1': spotlightShot('radio '),
  // team only: the Radio Log row and the first two incidents, not the whole list
  'spotlight-radio-2': spotlightShot('radio dem02', (page) => unionOf(page,
    '#SpotlightSearchModal .input-group, #SpotlightSearchModal .modal-body > .d-flex.flex-wrap, #spotlightResults button:nth-of-type(-n+3)', 6)),
  'spotlight-radio-3': spotlightShot('radio dem02 2610-1208', spotlightBox),
  'spotlight-log-1': spotlightShot('log '),
  'spotlight-log-2': spotlightShot('log 2610-1201', spotlightBox),

  // The teams hint on the Status cell of the incident with the most taskings.
  'incident-status-hint': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await settle(page, 1500);
      const id = await page.evaluate(() => [...document.querySelectorAll('tr.job-row')]
        .map(row => ko.dataFor(row))
        .sort((a, b) => b.taskings().length - a.taskings().length)[0].identifier());
      await page.locator('tr.job-row', { hasText: id }).locator('.jobstatus-dropdown-btn').hover();
      await settle(page, 600);
    },
    target: (page) => unionOf(page, '.fast-tooltip-bubble, .jobstatus-dropdown-btn:hover', 8),
  },

  'spotlight-status': {
    run: async (page) => {
      await openSpotlight(page, 'onsite dem02');
      await page.locator('#spotlightResults button').first().click(); // the team's tasked incident
      await settle(page, 600);
      await page.locator('#spotlightSearchInput').press('End');
      await page.locator('#spotlightSearchInput').pressSequentially(' 45');
      await settle(page, 600);
    },
    target: spotlightBox,
  },

  'spotlight-calloff': {
    run: async (page) => {
      await openSpotlight(page, 'calloff dem02');
      await page.locator('#spotlightResults button').first().click(); // the team's tasked incident
      await settle(page, 600);
    },
    target: spotlightBox,
  },

  'spotlight-calloff-dialog': {
    run: async (page) => {
      await openSpotlight(page, 'calloff dem02');
      await page.locator('#spotlightResults button').first().click();
      await settle(page, 600);
      await page.locator('#spotlightSearchInput').press('Enter');
      await settle(page, 800);
      await page.keyboard.type('Resident has arranged a private contractor');
      await settle(page, 300);
    },
    target: (page) => page.locator('#CallOffModal .modal-content'),
  },

  'spotlight-help': {
    run: async (page) => {
      await openSpotlight(page, '?');
      await settle(page, 400);
    },
    target: (page) => page.locator('#SpotlightHelpModal .modal-content'),
  },

  // Tasking status menu on DEM01's taskings: 2610-1206 (On site) and
  // 2610-1207 (Tasked).
  'tasking-status-tasked': {
    run: (page) => openTaskingStatusMenu(page, 1),
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },
  'tasking-status-enroute': {
    run: async (page) => {
      const menu = await openTaskingStatusMenu(page, 1);
      await menu.locator('.tsm-next').click();
      await settle(page, 300);
      await menu.locator('.tsm-eu-quick button', { hasText: '+15' }).click();
      await settle(page, 300);
      await page.mouse.move(0, 0); // no hover highlight on the buttons
      await settle(page, 200);
    },
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },
  'tasking-status-drive-time': {
    run: async (page) => {
      const menu = await openTaskingStatusMenu(page, 1);
      await menu.locator('.tsm-next').click();
      await settle(page, 300);
      // An old fix, to show the warning.
      await page.evaluate(() => {
        const t = ko.dataFor(document.querySelector('.tasking-dropdown-menu.show .tsm-drive'));
        (t.team.defaultAsset() || t.team.trackableAssets()[0]).lastSeen(new Date(Date.now() - 22 * 60000).toISOString());
      });
      await menu.locator('.tsm-drive').click();
      await settle(page, 800);
      await page.mouse.move(0, 0); // no hover highlight on the buttons
      await settle(page, 200);
    },
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },
  'tasking-status-onsite': {
    run: (page) => openTaskingStatusMenu(page, 0),
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },
  'tasking-status-correct': {
    run: async (page) => {
      const menu = await openTaskingStatusMenu(page, 0);
      await menu.locator('.tsm-correct').click();
      await settle(page, 300);
      await menu.locator('.tsm-back-item').first().click();
      await settle(page, 400);
    },
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },
  'tasking-status-change-etc': {
    run: async (page) => {
      const menu = await openTaskingStatusMenu(page, 0);
      await menu.locator('.tsm-edit').click();
      await settle(page, 300);
      await menu.locator('.tsm-eu-quick button', { hasText: '+10' }).click();
      await settle(page, 300);
      await page.mouse.move(0, 0); // no hover highlight on the buttons
      await settle(page, 200);
    },
    target: (page) => page.locator('.tasking-dropdown-menu.show'),
  },

  // ETA/ETC chips (scenario.mjs ESTIMATES): DEM01 ETC on track, DEM02 ETA
  // 14 min late, DEM03 ETC due soon, DEM04 ETA on track.
  'eta-team-rows': {
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, 'tr.team-row'),
  },
  'eta-incident-rows': {
    // Tall enough that all three rows are in the register's view.
    launch: { viewport: { width: 1600, height: 1700 } },
    run: closeConfigAndLoad,
    target: (page) => unionOf(page, ['70009', '70008', '70007'].map((id) => `tr.job-row[data-job-id="${id}"]`).join(', ')),
  },
  // DEM02 is more than 5 minutes past its ETA.
  'alert-overdue-eta-bar': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.locator('[data-rule-id="overdue-eta-teams"]').waitFor();
      await settle(page, 600);
    },
    target: (page) => page.locator('[data-rule-id="overdue-eta-teams"]'),
  },

  // Park a Tasked/Enroute team's asset 120 m from its incident, with a
  // fresh fix, so the arrived-but-not-Onsite geofence alert shows.
  'alert-unmarked-arrival-bar': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const vm = ko.dataFor(document.body);
        for (const team of vm.teams()) {
          const asset = team.trackableAssets()[0];
          const t = asset && team.taskings().find((x) => ['Enroute', 'Tasked'].includes(x.currentStatus())
            && !x.isComplete() && Number.isFinite(x.job.address.latitude()));
          if (!t) continue;
          asset.latLng({ lat: t.job.address.latitude() + 120 / 111320, lng: t.job.address.longitude() });
          asset.lastSeen(new Date().toISOString());
          return;
        }
      });
      const rule = page.locator('[data-rule-id="unmarked-arrival-teams"]');
      await rule.waitFor();
      await rule.locator('.alerts__btn').click();
      await settle(page, 600);
    },
    target: (page) => page.locator('[data-rule-id="unmarked-arrival-teams"]'),
  },

  // Move DEM01's Tasked tasking to Enroute, alongside its Onsite one.
  'alert-multi-active-bar': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const vm = ko.dataFor(document.body);
        const team = vm.teams().find((t) => t.callsign() === 'DEM01');
        team.taskings().find((x) => x.currentStatus() === 'Tasked').currentStatus('Enroute');
      });
      await page.locator('[data-rule-id="multi-enroute-offsite-teams"]').waitFor();
      await settle(page, 600);
    },
    target: (page) => page.locator('[data-rule-id="multi-enroute-offsite-teams"]'),
  },

  // Star one incident and show starred incidents only: alerts from the
  // unstarred ones are rolled into one summary alert.
  'alert-hidden-unpinned-bar': {
    run: async (page) => {
      await closeConfigAndLoad(page);
      await page.evaluate(() => {
        const vm = ko.dataFor(document.body);
        vm.config.pinnedIncidentIds([String(vm.jobs()[0].id())]);
        vm.showPinnedIncidentsOnly(true);
      });
      await page.locator('[data-rule-id="hidden-unpinned-summary"]').waitFor();
      await settle(page, 600);
    },
    target: (page) => page.locator('[data-rule-id="hidden-unpinned-summary"]'),
  },
};

const outDir = path.resolve(ROOT, arg('out', 'build/lad-screenshots'));
const only = arg('only', '')?.split(',').filter(Boolean);
const verbose = process.argv.includes('--verbose');
const names = only.length ? only : Object.keys(SHOTS);
const unknown = names.filter((n) => !SHOTS[n]);
if (unknown.length) {
  console.error(`Unknown shot(s): ${unknown.join(', ')}\nAvailable: ${Object.keys(SHOTS).join(', ')}`);
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });
let failed = 0;
for (const name of names) {
  const shot = SHOTS[name];
  const { browser, page } = await launchLad({ now: NOW, verbose, ...(shot.launch || {}) });
  try {
    await settle(page, 800);
    await shot.run(page);
    const file = path.join(outDir, `${name}.png`);
    const target = shot.target ? shot.target(page) : page;
    await target.screenshot({ path: file, animations: 'disabled' });
    console.log(`✓ ${path.relative(ROOT, file)}`);
  } catch (err) {
    failed++;
    console.error(`✗ ${name}: ${err.message.split('\n')[0]}`);
  } finally {
    await browser.close();
  }
}
process.exit(failed ? 1 : 0);
