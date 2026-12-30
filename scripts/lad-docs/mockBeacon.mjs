/*
  Playwright route handler that stands in for the Beacon API and the
  Lighthouse lambdas, answering from the fake scenario (scenario.mjs).

  Only Beacon and the Lighthouse lambdas are mocked. Everything else
  (basemap tiles, BOM/transport/geoservice overlays -- all public data)
  passes through to the real internet so the map and layers render.
  An unrecognised Beacon endpoint gets an empty-but-valid answer and is
  logged, so a new call the page starts making shows up as a
  "[mock] unhandled" line instead of a silent blank.
*/

import { sceneIndex, photoExif } from './photos.mjs';
import { jpegWithExif } from '../../src/pages/tasking/utils/exif.fixture.mjs';

export const BEACON_HOST = 'https://beacon.demo.test';
export const LAMBDA_HOST = 'lambda.lighthouse-extension.com';

const json = (route, body, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

/** Beacon's paged-collection envelope, honouring PageIndex/PageSize. */
function paged(url, rows) {
  const size = Number(url.searchParams.get('PageSize')) || rows.length || 1;
  const index = Number(url.searchParams.get('PageIndex')) || 1;
  return {
    CurrentPage: index,
    PageSize: size,
    TotalItems: rows.length,
    Results: rows.slice((index - 1) * size, index * size),
  };
}

/** `JobIds[]=1&JobIds[]=2` / `TeamIds=3` -> numbers. */
function idsParam(url, name) {
  return [...url.searchParams.getAll(`${name}[]`), ...url.searchParams.getAll(name)].map(Number);
}

/**
 * The extension's host_permissions let its pages fetch those origins
 * without CORS. The harness page is an ordinary web origin, so XHR/fetch to
 * them is fetched from Node and handed back with CORS headers instead --
 * otherwise feeds like WaterNSW fail here but work in the extension.
 */
function hostPermissionMatcher(manifest) {
  const patterns = (manifest?.host_permissions || []).map((p) =>
    new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$'));
  return (url) => patterns.some((re) => re.test(url));
}

async function fulfillWithCors(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') {
    return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  }
  try {
    const res = await route.fetch();
    return route.fulfill({ response: res, headers: { ...res.headers(), 'access-control-allow-origin': '*' } });
  } catch {
    return route.abort('failed');
  }
}

export function createMockRouter(scenario, { log = () => {}, photoImages = null, manifest = null } = {}) {
  const hostPermitted = hostPermissionMatcher(manifest);
  const { hq, jobs, leanJobs, teams, taskings, telematics, aircraft, tagGroups, jobHistory, teamHistory, opsLog, photos, icemsIncidents } = scenario;
  const byId = (rows, id) => rows.find((r) => r.Id === Number(id));

  function beacon(route, url) {
    const p = url.pathname.replace(/\/+$/, '');
    const method = route.request().method();
    let m;

    // Task a team (JSON {TeamIds, JobIds}) -- creates the tasking, and returns
    // the created rows as Beacon does (LAD treats an empty result as failure).
    if (method === 'POST' && p === '/Api/v1/Tasking') {
      const body = route.request().postDataJSON() || {};
      const rows = (body.TeamIds || []).flatMap((teamId) => (body.JobIds || []).map((jobId) => scenario.createTasking(teamId, jobId))).filter(Boolean);
      log(`[mock] POST ${p} -> ${rows.length} tasking(s) created`);
      return json(route, rows);
    }
    // Create an ops log entry (form-encoded) -- returns the created entry.
    if (method === 'POST' && p === '/Api/v1/OperationsLog') {
      const entry = scenario.createOpsLogEntry(new URLSearchParams(route.request().postData() || ''));
      log(`[mock] POST ${p} -> ops log ${entry.Id}`);
      return json(route, entry);
    }

    if (method !== 'GET') {
      // Other writes (untask, status changes, SMS...) succeed with nothing
      // changed -- enough for click-throughs not to error.
      log(`[mock] ${method} ${p} (accepted, no-op)`);
      return route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
    }

    if ((m = p.match(/^\/Api\/v1\/Entities\/(\d+)\/Children$/))) return json(route, []);
    if ((m = p.match(/^\/Api\/v1\/Entities\/(\d+)$/))) return json(route, Number(m[1]) === hq.Id ? hq : { ...hq, Id: Number(m[1]) });
    if (p === '/Api/v1/Entities/Search') return json(route, paged(url, [hq]));
    if ((m = p.match(/^\/Api\/v1\/Tags\/Group\/(\d+)$/))) return json(route, paged(url, tagGroups[m[1]] || []));

    if (p === '/Api/v1/Jobs/Search') return json(route, paged(url, url.searchParams.get('ViewModelType') === '2' ? leanJobs : jobs));
    // No unacknowledged ICEMS notifications in the demo (Job.js expects an array).
    if (/^\/Api\/v1\/Jobs\/\d+\/unacceptednotifications$/.test(p)) return json(route, []);
    // ICEMS incident detail (agencies involved) -- see scenario.mjs on its structure.
    if ((m = p.match(/^\/Api\/v1\/Icems\/incidents\/(.+)$/))) return json(route, icemsIncidents[decodeURIComponent(m[1])] || {});
    if ((m = p.match(/^\/Api\/v1\/Jobs\/(\d+)\/History$/))) return json(route, jobHistory(Number(m[1])));
    if ((m = p.match(/^\/Api\/v1\/Jobs\/(\d+)$/))) {
      const j = byId(jobs, m[1]);
      return j ? json(route, j) : json(route, { Message: 'Not found' }, 404);
    }

    if (p === '/Api/v1/Tasking/Search') {
      const jobIds = idsParam(url, 'JobIds');
      const teamIds = idsParam(url, 'TeamIds');
      const rows = taskings.filter((t) =>
        (jobIds.length && jobIds.includes(t.Job.Id)) || (teamIds.length && teamIds.includes(t.Team.Id)));
      return json(route, paged(url, rows));
    }

    if (p === '/Api/v1/OperationsLog/search') {
      // Bulk form sends JobIds=1&JobIds=2; single-job forms send JobIds[0]=1.
      const jobIds = [...url.searchParams.entries()].filter(([k]) => /^JobIds(\[\d*\])?$/.test(k)).map(([, v]) => Number(v));
      const unresolvedOnly = url.searchParams.get('UnresolvedActionsOnly') === 'true';
      const rows = opsLog
        .filter((e) => !jobIds.length || jobIds.includes(e.JobId))
        .filter((e) => !unresolvedOnly || e.ActionRequired)
        .sort((a, b) => b.TimeLogged.localeCompare(a.TimeLogged));
      return json(route, paged(url, rows));
    }

    // Job suppliers: none in the demo (a bare array, which is what Job.js iterates).
    if (/^\/Api\/v1\/Suppliers\/Job\/\d+$/.test(p)) return json(route, []);

    if (p === '/Api/v1/Teams/Search') return json(route, paged(url, teams));
    if ((m = p.match(/^\/Api\/v1\/Teams\/(\d+)\/History$/))) return json(route, paged(url, teamHistory(Number(m[1]))));
    if ((m = p.match(/^\/Api\/v1\/Teams\/(\d+)$/))) {
      const t = byId(teams, m[1]);
      return t ? json(route, t) : json(route, { Message: 'Not found' }, 404);
    }

    // Incident photos: the list, then each thumbnail/full image by name.
    if ((m = p.match(/^\/Api\/v1\/Image\/IncidentThumbnails\/(\d+)$/))) return json(route, photos.get(Number(m[1])) || []);
    if ((m = p.match(/^\/Api\/v1\/Image\/IncidentImage\/(\d+)\/([^/]+)$/))) {
      if (!photoImages) return route.fulfill({ status: 404, body: '' });
      const name = decodeURIComponent(m[2]);
      if (name.endsWith('.thumb')) return route.fulfill({ status: 200, contentType: 'image/jpeg', body: photoImages.thumb[sceneIndex(name)] });
      // Full images carry fake EXIF (where and when taken) for the viewer's details.
      const tags = photoExif(byId(jobs, m[1]), name);
      const full = photoImages.full[sceneIndex(name)];
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: tags ? Buffer.from(jpegWithExif(full, tags)) : full });
    }

    if (p === '/Api/v1/ResourceLocations/Radio') return json(route, scenario.radioFeed());
    if (p === '/Api/v1/ResourceLocations/Telematics') return json(route, telematics);
    if (p === '/Api/v1/Aircraft') return json(route, aircraft);

    log(`[mock] unhandled Beacon GET ${p}${url.search.slice(0, 120)}`);
    return json(route, paged(url, []));
  }

  function lambda(route, url) {
    const method = route.request().method();
    // Shared default assets, collab map layers, share/load config, geocode,
    // routing: nothing shared in the demo. Power outages and council systems:
    // a few made-up ones.
    log(`[mock] lambda ${method} ${url.pathname} (empty)`);
    if (/geocode/.test(url.pathname)) {
      // Reverse lookups (?lat=&lon=, e.g. Drive time's "Near ...") get an
      // invented street address; address searches find nothing.
      if (!url.searchParams.has('lat')) return json(route, { results: [] });
      return json(route, { results: [{
        Title: '14 Example St, Demoville NSW 2999, Australia',
        Address: { Label: '14 Example St, Demoville NSW 2999, Australia', AddressNumber: '14', Street: 'Example St', District: 'Demoville', Locality: 'Demo City', PostalCode: '2999' },
        Position: [Number(url.searchParams.get('lon')), Number(url.searchParams.get('lat'))],
      }] });
    }
    if (/\/route$/.test(url.pathname) && method === 'POST') return json(route, fakeRoute(route.request().postDataJSON()));
    if (/\/power-outages$/.test(url.pathname)) return json(route, scenario.powerOutages);
    // Council camera images: the fake incident photo scenes
    const cam = url.pathname.match(/^\/demo-camera\/(\d+)\.jpg$/);
    if (cam) {
      if (!photoImages) return route.fulfill({ status: 404, body: '' });
      return route.fulfill({ status: 200, contentType: 'image/jpeg', body: photoImages.full[Number(cam[1]) % photoImages.full.length] });
    }
    const council = url.pathname.match(/\/council\/([a-z0-9-]+\/[a-z0-9-]+(?:\/[a-z0-9-]+)?)$/);
    if (council) {
      let body = scenario.councilSystems[council[1]];
      // A still cut from a live video comes inline: a fake photo as a data URL
      const inline = body?.features?.[0]?.properties?.imageUrl?.match(/^demo-camera-inline:(\d+)$/);
      if (inline) {
        const jpeg = photoImages?.full[Number(inline[1]) % photoImages.full.length];
        body = structuredClone(body);
        body.features[0].properties.imageUrl = jpeg ? `data:image/jpeg;base64,${Buffer.from(jpeg).toString('base64')}` : null;
      }
      return body ? json(route, body) : route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"Unknown council system"}' });
    }
    return json(route, method === 'GET' ? [] : {});
  }

  return async function handle(route) {
    const url = new URL(route.request().url());
    if (url.origin === BEACON_HOST) return beacon(route, url);
    if (url.host === LAMBDA_HOST) return lambda(route, url);
    const type = route.request().resourceType();
    if ((type === 'xhr' || type === 'fetch') && hostPermitted(url.href)) return fulfillWithCors(route);
    return route.continue();
  };
}

// A made-up road route for the Drive time button: the straight line x 1.3
// at 50 km/h, in the Amazon Routes shape the route Lambda passes through.
function fakeRoute(body) {
  const [[lng1, lat1], [lng2, lat2]] = body?.coordinates || [[0, 0], [0, 0]];
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  const distance = 2 * 6371000 * Math.asin(Math.sqrt(a)) * 1.3;
  return { Routes: [{ Summary: { Overview: { Distance: distance, Duration: distance / (50000 / 3600) } } }] };
}
