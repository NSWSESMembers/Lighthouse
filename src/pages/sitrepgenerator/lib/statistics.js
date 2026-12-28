/*
  The SITREP's statistics: the Incident Statistics page's incidents and pie
  breakdowns (src/pages/stats/), for the headquarters in the report.
*/

import { loadJobs } from '../../stats/data/loadStats.js';
import { BREAKDOWNS } from '../../stats/charts/breakdowns.js';
import { OTHERS_LABEL, percentText, pieColors } from '../../stats/charts/pieStyle.js';

export const CHARTS = ['status', 'type', 'unit', 'locality', 'stormDamage', 'hazardTags'].map((key) => BREAKDOWNS.find((b) => b.key === key));
// As many slices as the statistics page shows, plus "Others".
const SLICES = 9;

/**
 * @param {object} client  BeaconClient
 * @param {{hqIds: string[], start: Date, end: Date}} query  at least one HQ
 * @param {{host: string, userId: string, token: string}} ctx
 * @returns {Promise<object[]>}  one fact per incident
 */
export async function loadFacts(client, { hqIds, start, end }, ctx) {
  const { facts } = await loadJobs(client, { units: hqIds.map((Id) => ({ Id })), start, end }, ctx);
  return facts;
}

/**
 * One pie: its slices biggest first, coloured as the statistics page does.
 * A `multi` chart (tags) counts an incident once under each of its tags, and
 * its total is of those.
 *
 * @returns {{total: number, noun: string, rows: {name: string, count: number, percent: string, color: string}[]}}
 */
export function breakdown(facts, { accessor, multi = false }) {
  const values = multi ? facts.flatMap(accessor) : facts.map(accessor);
  const counts = new Map();
  values.forEach((value) => counts.set(value, (counts.get(value) || 0) + 1));
  const all = [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
  const shown = all.slice(0, SLICES);
  const rest = all.slice(SLICES).reduce((sum, [, count]) => sum + count, 0);
  if (rest) shown.push([OTHERS_LABEL, rest]);
  const colour = pieColors(all.map(([name]) => name));
  colour.fit(shown.map(([name]) => name));
  return {
    total: values.length,
    noun: multi ? 'tags' : 'incidents',
    rows: shown.map(([name, count]) => ({
      name: String(name),
      count,
      percent: percentText(count, values.length),
      color: colour(name),
    })),
  };
}
