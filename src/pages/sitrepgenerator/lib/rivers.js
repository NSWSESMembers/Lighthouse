/*
  The River Levels table: river systems, each with its gauges, filled by hand.
  Shared by the preview, the Word file and the PDF.
*/

import moment from 'moment';
import { escapeHtml as esc } from '../../iapgenerator/lib/richText.js';

export const RIVERS_TITLE = 'River Heights';
export const RIVER_COLUMNS = ['Gauge', 'Time', 'Level', 'State'];
export const GAUGE_KEYS = ['gauge', 'time', 'level', 'state'];
export const RIVER_STATES = ['rising', 'steady', 'falling'];

const text = (value) => String(value ?? '').trim();
const plain = (value) => text(value).toLowerCase();

/** A picked date and time as the table says it: "1200 Sat 25/12". Other text is left alone. */
export function timeText(value) {
  const picked = moment(value, 'YYYY-MM-DDTHH:mm', true);
  return picked.isValid() ? picked.format('HHmm ddd DD/MM') : text(value);
}

/** A river system needs a name and a gauge, and each gauge every field. */
export const riversIncomplete = (rivers) =>
  (rivers || []).some(
    (r) => !text(r.name) || !r.gauges.length || r.gauges.some((g) => GAUGE_KEYS.some((key) => !text(g[key]))),
  );

/** As plain strings, whatever a file holds. */
export const readRivers = (rivers) =>
  (rivers || []).map((r) => ({
    name: String(r.name ?? ''),
    gauges: (r.gauges || []).map((g) => Object.fromEntries(GAUGE_KEYS.map((key) => [key, String(g[key] ?? '')]))),
  }));

/** Only what has something in it: blank gauge rows and unused river systems go. */
export const writtenRivers = (rivers) =>
  (rivers || [])
    .map((r) => ({ name: r.name, gauges: r.gauges.filter((g) => GAUGE_KEYS.some((key) => text(g[key]))) }))
    .filter((r) => text(r.name) || r.gauges.length);

/**
 * The table's rows, each value flagged when the previous SITREP didn't say it.
 * Rivers and gauges are matched to the previous issue's by name.
 *
 * @param {object[]|null} previous  null when there is no previous SITREP
 */
export function riverRows(rivers, previous = null) {
  return writtenRivers(rivers).map((river) => {
    const before = previous?.find((r) => plain(r.name) === plain(river.name));
    return {
      name: { text: river.name, isNew: !!previous && !before },
      gauges: river.gauges.map((g) => {
        const was = before?.gauges.find((b) => plain(b.gauge) === plain(g.gauge));
        return GAUGE_KEYS.map((key) => ({
          text: key === 'time' ? timeText(g[key]) : g[key],
          isNew: !!previous && !!text(g[key]) && (!was || text(was[key]) !== text(g[key])),
        }));
      }),
    };
  });
}

/** The table as the preview and the printout show it, or ''. */
export function riverHtml(rivers, previous) {
  const rows = riverRows(rivers, previous);
  if (!rows.length) return '';
  const cell = ({ text: value, isNew }, attrs = '') =>
    `<td${attrs}${isNew ? ' class="sr-new"' : ''}>${esc(value)}</td>`;
  return (
    `<table class="sr-rivers"><tbody><tr><th colspan="4">${RIVERS_TITLE}</th></tr>` +
    `<tr>${RIVER_COLUMNS.map((name) => `<td>${name}</td>`).join('')}</tr>` +
    rows
      .map(
        (river) =>
          `<tr>${cell(river.name, ' colspan="4" data-river=""')}</tr>` +
          river.gauges.map((cells) => `<tr>${cells.map((c) => cell(c)).join('')}</tr>`).join(''),
      )
      .join('') +
    '</tbody></table>'
  );
}
