/*
  Downloads the HQ list and every unit boundary from Beacon.

  Usage: node scripts/ses-boundaries/fetchBeacon.mjs [--host https://apibeacon.ses.nsw.gov.au]

  The bearer token is read from $BEACON_TOKEN, or prompted for (hidden) if
  unset. It is never written to disk or taken from argv.

  Output goes to build/ses-boundaries/beacon/ (gitignored). Only HQ codes and
  names are kept: the raw HQ records name the staff who last edited them.
*/
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { request, requestPaginated } from '../../src/shared/BeaconClient/core/request.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'build/ses-boundaries/beacon');
// GeoServices codes that aren't HQ codes (see BOUNDARY_CODE in buildFromBeacon.js)
const EXTRA_CODES = ['LPS'];

async function readToken() {
  let token = process.env.BEACON_TOKEN;
  if (!token) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    process.stdout.write('Beacon bearer token (input hidden): ');
    rl._writeToOutput = () => {};
    token = await new Promise((res) => rl.question('', res));
    rl.close();
    process.stdout.write('\n');
  }
  return token.trim().replace(/^Bearer\s+/i, '');
}

const hostArg = process.argv.indexOf('--host');
const host = hostArg > -1 ? process.argv[hostArg + 1] : 'https://apibeacon.ses.nsw.gov.au';
const token = await readToken();
if (!token) throw new Error('no Beacon token given');

// No status filter, so HQs that aren't monitoring are included
const { results } = await requestPaginated(`${host}/Api/v1/Headquarters/Search?SortField=&SortOrder=`, { token });
if (!results.length) throw new Error('Beacon returned no HQs');
const hqs = results.map((h) => ({ Entity: { Code: h.Entity.Code, Name: h.Entity.Name } }));

fs.rmSync(OUT, { recursive: true, force: true }); // no stale boundaries from the last run
fs.mkdirSync(`${OUT}/bnd`, { recursive: true });
fs.writeFileSync(`${OUT}/hqs.json`, JSON.stringify(hqs));

const codes = [...new Set([...hqs.map((h) => h.Entity.Code), ...EXTRA_CODES])];
const failed = {};
let next = 0;
async function worker() {
  while (next < codes.length) {
    const code = codes[next++];
    try {
      const rings = await request(`${host}/Api/v1/GeoServices/Unit/${encodeURIComponent(code)}/Boundary`, { token });
      fs.writeFileSync(`${OUT}/bnd/${code}.json`, JSON.stringify(rings ?? []));
    } catch (err) {
      (failed[err.status ?? err.message] ||= []).push(code);
    }
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

console.log(`${hqs.length} HQs, ${codes.length - Object.values(failed).flat().length} boundaries -> ${path.relative(ROOT, OUT)}`);
for (const [status, list] of Object.entries(failed)) console.warn(`failed (${status}): ${list.join(' ')}`);
// 404 is normal for an HQ with no boundary; anything else means an incomplete dump
if (Object.keys(failed).some((s) => s !== '404')) process.exitCode = 1;
