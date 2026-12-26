/*
  The HazardsNearMe table: how many of the chosen warnings are at each level of
  the Australian Warning System, and how many carry each call to action.
*/

import { escapeHtml as esc } from '../../iapgenerator/lib/richText.js';

export const HAZARDS_HEADING = 'NSW SES Warnings';
export const BOM_HEADING = 'Bureau of Meteorology';
export const WARNINGS_NOTE =
  'All NSW SES Flood warnings can be located on the NSW SES website www.ses.nsw.gov.au or at';
export const HAZARDWATCH = { text: 'www.hazardwatch.gov.au', url: 'https://www.hazardwatch.gov.au' };

export const LEVELS = [
  {
    key: 'advice',
    name: 'Advice',
    actions: [
      'Monitor conditions',
      'Prepare Now',
      'Stay informed',
      'Threat is reduced',
      'Reduced Threat Return with Caution',
    ],
  },
  {
    key: 'watch-and-act',
    name: 'Watch and Act',
    actions: ['Prepare to evacuate', 'Prepare to isolate', 'Stay indoors', 'Avoid the Area'],
  },
  {
    key: 'emergency',
    name: 'Emergency Warning',
    actions: ['Do not enter floodwaters', 'Evacuate Now', 'Evacuate Before', 'Move to Higher Ground', 'Shelter Now'],
  },
];

export const iconPath = (key) => `../templates/sitrep/warnings/${key}.png`;

/** The same action however the feed words it ("Move to higher ground", "Evacuate before 5pm"). */
const plain = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\b(higher)\b/g, 'high')
    .replace(/\b(am|pm)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * @param {{level: string, action: string}[]} warnings
 * @param {object[]|null} [previous]  the warnings the previous SITREP counted, if this follows one
 * @returns {{total: number, changed: boolean,
 *            levels: {key, name, count, changed, actions: {name, count, changed, added}[]}[]}}
 *   An action the table doesn't list gets a row of its own, so none go uncounted.
 *   `changed`: the number differs from the previous SITREP's; `added`: so does the row.
 */
export function hazardSummary(warnings, previous = null) {
  const levels = LEVELS.map((level) => {
    const here = warnings.filter((w) => w.level === level.name);
    const actions = level.actions.map((name) => ({ name, count: 0 }));
    here.forEach(({ action }) => {
      if (!action) return;
      let row = actions.find((a) => plain(a.name) === plain(action));
      if (!row) actions.push((row = { name: action, count: 0 }));
      row.count += 1;
    });
    return { key: level.key, name: level.name, count: here.length, actions };
  });
  const total = levels.reduce((sum, level) => sum + level.count, 0);
  const before = previous && hazardSummary(previous);
  levels.forEach((level, i) => {
    const old = before?.levels[i];
    level.changed = !!old && old.count !== level.count;
    level.actions.forEach((action) => {
      const was = old?.actions.find((a) => plain(a.name) === plain(action.name));
      action.added = !!old && !was;
      action.changed = !!old && (was?.count || 0) !== action.count;
    });
  });
  return { total, changed: !!before && before.total !== total, levels };
}

const number = (count, changed) =>
  `<b class="${count ? 'sr-some' : 'sr-nil'}${changed ? ' sr-new' : ''}">${count}</b>`;

/** The table as the preview, the page and the printout show it. */
export function hazardHtml(warnings, previous) {
  const { total, changed, levels } = hazardSummary(warnings, previous);
  const rows = levels.reduce((sum, level) => sum + level.actions.length, 0);
  const note =
    `<td class="sr-warn-note" rowspan="${rows}"><p>Total ${number(total, changed)} Active Warnings</p>` +
    `<p>${WARNINGS_NOTE} <a href="${HAZARDWATCH.url}" target="_blank" rel="noopener noreferrer">${HAZARDWATCH.text}</a></p></td>`;
  return `<table class="sr-warn"><tbody>${levels
    .map(
      (level, i) =>
        `${level.actions
          .map((action, j) => {
            const span = `rowspan="${level.actions.length}"`;
            const head = j
              ? ''
              : `<td class="sr-warn-icon" ${span}><img src="${iconPath(level.key)}" alt=""></td>` +
                `<td class="sr-warn-level" ${span}>${number(level.count, level.changed)}<br><b>${level.name}</b></td>`;
            return (
              `<tr>${head}<td class="sr-warn-count">${number(action.count, action.changed)}</td>` +
              `<td${action.added ? ' class="sr-new"' : ''}>${esc(action.name)}</td>` +
              `${i || j ? '' : note}</tr>`
            );
          })
          .join('')}`,
    )
    .join('')}</tbody></table>`;
}
