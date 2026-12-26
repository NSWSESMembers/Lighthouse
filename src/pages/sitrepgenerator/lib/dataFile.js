/*
  The data file Save draft and Export download: everything on the page, so the
  report can be loaded again later (to start the next SITREP from it, say).
  Nothing is kept in the browser.

  Anything new the user can set has to survive the round trip, and files saved
  before it existed have to keep loading: dataFile.test.js checks both.
*/

import { sanitise } from '../../iapgenerator/lib/richText.js';
import { readRivers } from './rivers.js';

const APP = 'lighthouse-sitrep';
const KEEP = { colour: true }; // the boxes' red and black text

/**
 * The incidents themselves aren't kept: the statistics are fetched again.
 *
 * @param {{details: object, hqs: object[], charts: string[], fields: Record<string, string>,
 *          hazards: object[], rivers: object[], include: Record<string, boolean>,
 *          added: {section: string, title: string, html: string, include: boolean}[],
 *          previous: object|null, fresh: string[]}} report
 *   charts: the ticked statistics; fields: rich text by the field's title;
 *   hazards: the warnings the HazardsNearMe table counts; rivers: the River Levels table's;
 *   include: the optional fields' ticks; added: the user's own blocks;
 *   previous: what the SITREP before this one said, and fresh: the lines
 *   generated since (both decide what prints in red)
 */
export const dataFileText = (report) => JSON.stringify({ app: APP, version: 1, ...report }, null, 2);

// Fields are saved by their title: files from before a rename carry the old one.
const RENAMED = { 'Supporting Agencies': 'Supporting Agency resource info / other misc resourcing info' };
const renamed = (byTitle) =>
  Object.fromEntries(Object.entries(byTitle).map(([title, value]) => [RENAMED[title] || title, value]));

/** What a SITREP says: from a data file, or the previous issue kept inside one. */
function content(data) {
  return {
    details: data.details,
    hazards: (data.hazards || []).map((w) => ({
      title: String(w.title),
      level: String(w.level),
      action: String(w.action || ''),
      url: String(w.url),
    })),
    rivers: readRivers(data.rivers),
    include: renamed(Object.fromEntries(Object.entries(data.include || {}).map(([title, on]) => [title, !!on]))),
    added: (data.added || []).map((b) => ({
      section: String(b.section),
      title: String(b.title),
      html: sanitise(b.html, KEEP),
      include: !!b.include,
    })),
    fields: renamed(Object.fromEntries(Object.entries(data.fields).map(([title, html]) => [title, sanitise(html, KEEP)]))),
  };
}

/** @returns {object|null}  the report, rich text sanitised; null if the text isn't a SITREP data file */
export function readDataFile(text) {
  try {
    const data = JSON.parse(text);
    if (data.app !== APP || data.version !== 1 || !data.details) return null;
    return {
      ...content(data),
      charts: (data.charts || []).map(String),
      hqs: data.hqs.map(({ id, name, isZone }) => ({ id: String(id), name: String(name), isZone: !!isZone })),
      previous: data.previous ? content(data.previous) : null,
      fresh: (data.fresh || []).map(String),
    };
  } catch {
    return null;
  }
}
