/*
  The unique members in the field over the reporting period, from Beacon's
  Member Activity report (Reports > Member Activity).

  This is a page of Beacon's website, not its API: it answers a JSON POST with a
  CSV and knows the user by their Beacon sign-in cookie, not the bearer token.
*/

import moment from 'moment';

// Beacon's id for the Member Activity report.
const REPORT_ID = 13;

/** "Incident Type/NIT Type" values that count: storm, flood and rescue work. */
const COUNTED_TYPE = /storm|flood|rescue/i;

/**
 * @param {string} text  CSV: quoted fields may hold commas, quotes and line breaks
 * @returns {string[][]}
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const source = String(text).replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i + 1] === '"') field += source[++i];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      rows.push([...row, field.replace(/\r$/, '')]);
      row = [];
      field = '';
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field.replace(/\r$/, '')]);
  return rows;
}

const same = (name) => String(name || '').trim().toLowerCase();

/**
 * SES members (not externals) of the included headquarters with storm, flood
 * or rescue activity, each counted once. A zone is matched by "Parent HQ".
 *
 * @param {string} csv  the report
 * @param {string[]} hqNames  the included headquarters
 * @returns {number}
 * @throws if it isn't the report, or none of its rows name an included HQ
 */
export function countFieldMembers(csv, hqNames) {
  const [header = [], ...rows] = parseCsv(csv);
  const column = (name) => {
    const at = header.findIndex((h) => same(h) === same(name));
    if (at === -1) throw new Error(`Not the Member Activity report: no "${name}" column`);
    return at;
  };
  const [parent, hq, code, origin, type] = [
    'Parent HQ', 'HQ', 'Member Code', 'External/Internal', 'Incident Type/NIT Type',
  ].map(column);

  const wanted = new Set(hqNames.map(same));
  const ours = rows.filter((r) => wanted.has(same(r[hq])) || wanted.has(same(r[parent])));
  // Rows but none of ours means the names don't match: better said than "0".
  if (!ours.length && rows.some((r) => r.length > 1)) throw new Error('No report rows for the included headquarters');

  return new Set(
    ours.filter((r) => same(r[origin]) === 'internal' && COUNTED_TYPE.test(r[type]))
      .map((r) => same(r[code]))
      .filter(Boolean),
  ).size;
}

/**
 * @param {typeof fetch} fetchFn
 * @param {{source: string, hqIds: string[], start: Date, end: Date}} query  source: Beacon's web origin
 * @returns {Promise<string>}  the report's CSV
 */
export async function fetchMemberActivity(fetchFn, { source, hqIds, start, end }) {
  const response = await fetchFn(`${source.replace(/\/+$/, '')}/Reports/MemberActivity`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      StartDate: moment(start).format(),
      EndDate: moment(end).format(),
      ReportId: REPORT_ID,
      EventId: null,
      EntityIds: hqIds.map(Number),
      EquipmentLeftOnly: false,
    }),
  });
  if (!response.ok) throw new Error(`Member Activity report: ${response.status}`);
  return response.text();
}
