/*
  Everything one SITREP issue says, as JSON: what gets stored in Beacon Ops Log
  entries (split up by opsLogChunks.js) and merged back to open it again.

  Anything new the user can set has to survive the round trip:
  sitrepRecord.test.js checks it.
*/

import { sanitise } from '../../iapgenerator/lib/richText.js';
import { readRivers } from './rivers.js';

const APP = 'lighthouse-sitrep';
const KEEP = { colour: true }; // the boxes' red and black text

/**
 * The incidents themselves aren't kept: the statistics are fetched again.
 *
 * @param {{details: object, eventHq: object|null, hqs: object[], charts: string[], fields: Record<string, string>,
 *          hazards: object[], rivers: object[], include: Record<string, boolean>,
 *          added: {section: string, title: string, html: string, include: boolean}[],
 *          previous: object|null, fresh: string[]}} report
 *   charts: the ticked statistics; fields: rich text by the field's title;
 *   hazards: the warnings the HazardsNearMe table counts; rivers: the River Levels table's;
 *   include: the optional fields' ticks; added: the user's own blocks;
 *   previous: what the SITREP before this one said, and fresh: the lines
 *   generated since (both decide what prints in red)
 */
export const recordText = (report) =>
  // No bare markup for Beacon to refuse or tidy: JSON reads these back as they were.
  JSON.stringify({ app: APP, version: 1, ...report }).replace(
    /[<>&]/g,
    (c) => `\\u00${c.charCodeAt(0).toString(16)}`,
  );

/** What a SITREP says: from a record, or the previous issue kept inside one. */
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
    include: Object.fromEntries(Object.entries(data.include || {}).map(([title, on]) => [title, !!on])),
    added: (data.added || []).map((b) => ({
      section: String(b.section),
      title: String(b.title),
      html: sanitise(b.html, KEEP),
      include: !!b.include,
    })),
    fields: Object.fromEntries(Object.entries(data.fields).map(([title, html]) => [title, sanitise(html, KEEP)])),
  };
}

/** @returns {object|null}  the report, rich text sanitised; null if the text isn't a SITREP record */
export function readRecord(text) {
  try {
    const data = JSON.parse(text);
    if (data.app !== APP || data.version !== 1 || !data.details) return null;
    return {
      ...content(data),
      eventHq: data.eventHq
        ? { type: String(data.eventHq.type), id: String(data.eventHq.id), name: String(data.eventHq.name) }
        : null,
      charts: (data.charts || []).map(String),
      hqs: data.hqs.map(({ id, name, isZone }) => ({ id: String(id), name: String(name), isZone: !!isZone })),
      previous: data.previous ? content(data.previous) : null,
      fresh: (data.fresh || []).map(String),
    };
  } catch {
    return null;
  }
}
