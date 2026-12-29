/*
  What the index accepts. This is what keeps personal information out of AWS:
  stored data is built only from the fields picked out here, each held to a tight
  format, and anything else in a request is ignored.
*/

import { RuleError } from './rules.mjs';

export const MAX_BODY_BYTES = 16 * 1024;

const HQ_TYPES = ['unit', 'zone', 'cluster'];
const HQ_ID = /^[A-Za-z0-9]{1,12}$/;
// Typed by users, so kept tight. The page applies the same rule:
// src/pages/sitrepgenerator/lib/awsIndex.js.
export const EVENT_NUMBER = /^[A-Za-z0-9][A-Za-z0-9 /_.-]{0,31}$/;
const SITREP_NUMBER = /^[1-9][0-9]{0,3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const CHECKOUT_ID = /^[A-Za-z0-9_-]{1,64}$/;
const EVENT_ID = /^(unit|zone|cluster)\.([A-Za-z0-9]{1,12})\.[a-f0-9]{16,64}$/;

// Names the field, never its value: messages may be logged or shown.
const invalid = (field) => new RuleError(400, 'invalid_request', `${field} isn’t valid.`);

function text(value, pattern, field) {
  if (typeof value !== 'string' || !pattern.test(value)) throw invalid(field);
  return value;
}
const orEmpty = (value, pattern, field) => (value === undefined || value === '' ? '' : text(value, pattern, field));
const object = (value, field) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid(field);
  return value;
};

/** @param {object} event  the API Gateway event */
export function parseBody(event) {
  const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : event.body || '';
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) throw new RuleError(400, 'invalid_request', 'The request is too large.');
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    // Not passed on: a JSON error quotes the text it failed on.
    throw invalid('The request body');
  }
  return object(body, 'The request body');
}

/** Which headquarters' document an event is in. An unknown id is just not found. */
export function parseEventId(eventId) {
  const found = EVENT_ID.exec(String(eventId ?? ''));
  if (!found) throw new RuleError(404, 'not_found', 'That event no longer exists.');
  return { eventId: found[0], hqType: found[1], hqId: found[2] };
}

export function parseHqRef(type, id) {
  if (!HQ_TYPES.includes(type)) throw invalid('The headquarters type');
  return { hqType: type, hqId: text(id, HQ_ID, 'The headquarters') };
}

export const parseSitrepNumber = (n) => text(n, SITREP_NUMBER, 'The SITREP number');
export const parseCheckoutId = (id) => text(id, CHECKOUT_ID, 'The checkout');

export function parseNewEvent(body) {
  const hq = object(body.hq, 'The headquarters');
  const { hqType, hqId } = parseHqRef(hq.type, hq.id);
  const name = typeof hq.name === 'string' ? hq.name.trim() : '';
  if (!name || name.length > 100) throw invalid('The headquarters name');
  const eventNumber = typeof body.eventNumber === 'string' ? body.eventNumber.trim() : '';
  return { hq: { type: hqType, id: hqId, name }, eventNumber: text(eventNumber, EVENT_NUMBER, 'The event number') };
}

/** What save-check and a save have in common. */
function parseSave(body) {
  if (typeof body.publish !== 'boolean') throw invalid('Whether to publish');
  return {
    was: body.was === undefined || body.was === null ? null : text(body.was, SITREP_NUMBER, 'The SITREP’s previous number'),
    publish: body.publish,
    checkoutId: orEmpty(body.checkoutId ?? '', CHECKOUT_ID, 'The checkout'),
  };
}

export const parseSaveCheck = (body) => ({ ...parseSave(body), sitrepNumber: parseSitrepNumber(body.sitrepNumber) });

export function parseIssueSave(body) {
  const details = object(body.details, 'The SITREP’s details');
  const { opsLogIds } = body;
  const idsOk =
    Array.isArray(opsLogIds) &&
    opsLogIds.length >= 1 &&
    opsLogIds.length <= 200 &&
    opsLogIds.every((id) => typeof id === 'string' && /^\d{1,20}$/.test(id)) &&
    new Set(opsLogIds).size === opsLogIds.length;
  if (!idsOk) throw invalid('The list of Ops Log entries');
  return {
    ...parseSave(body),
    details: {
      sitrepNumber: parseSitrepNumber(details.sitrepNumber),
      date: orEmpty(details.date, DATE, 'The SITREP date'),
      time: orEmpty(details.time, TIME, 'The SITREP time'),
      statsFrom: orEmpty(details.statsFrom, DATE_TIME, 'The start of the reporting period'),
      statsTo: orEmpty(details.statsTo, DATE_TIME, 'The end of the reporting period'),
    },
    opsLogIds: [...opsLogIds],
  };
}
