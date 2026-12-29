/**
 * AWS Lambda: the index of SITREPs (v2, auth-gated), /lad_v2/sitrep/...
 *
 * Used by the SITREP Generator (src/pages/sitrepgenerator/lib/awsIndex.js). The
 * reports themselves are only in Beacon's Ops Log. This keeps which entries make
 * up each SITREP, of which event, at which headquarters, and who has it checked
 * out. See README.md for the routes and how to deploy.
 *
 * NO PERSONAL INFORMATION is stored or logged beyond Member IDs: validate.mjs
 * picks out every field that is kept. Never log a request body or a token.
 *
 * Auth is enforced by the LH-BeaconAuthorizerV2 API Gateway authorizer, which
 * gives this the member's ID (sub) and which Beacon they signed in to (platform:
 * prod, train or dev, from the token's verified issuer).
 */

import { createHash, randomBytes } from 'node:crypto';
import * as rules from './rules.mjs';
import * as valid from './validate.mjs';
import { createStorage, documentKey, s3Backend } from './storage.mjs';

const HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
};
const respond = (statusCode, body) => ({
  statusCode,
  headers: HEADERS,
  body: body === undefined ? '' : JSON.stringify(body),
});

/** Who is asking and from which Beacon: only ever from the verified token. */
function identify(event) {
  const { sub, platform } = event.requestContext?.authorizer?.lambda || {};
  if (!/^\d+$/.test(sub || '')) throw new rules.RuleError(403, 'forbidden', 'Couldn’t tell your Member ID.');
  // Entry ids differ between Beacons, so their indexes must never mix.
  if (!platform || platform === 'unknown') throw new rules.RuleError(403, 'forbidden', 'Couldn’t tell which Beacon you’re signed in to.');
  return { memberId: sub, env: createHash('sha256').update(platform).digest('hex').slice(0, 16) };
}

/*
  Each route: `parse` checks the request and says which headquarters' document it
  is about; `run` answers it. Routes with an `action` change something, and are
  audited. `run` may be called again if a write loses a race.
*/
const onEvent = (event) => valid.parseEventId(event.pathParameters?.eventId);
const onIssue = (event) => ({ ...onEvent(event), sitrepNumber: valid.parseSitrepNumber(event.pathParameters?.n) });

const ROUTES = {
  'GET /events': {
    parse: (event) => valid.parseHqRef(event.queryStringParameters?.hqType, event.queryStringParameters?.hqId),
    run: (doc, _at, _input, { now }) => [200, { events: rules.listEvents(doc, now) }],
  },
  'POST /events': {
    action: 'create_event',
    parse(event) {
      const input = valid.parseNewEvent(valid.parseBody(event));
      const { type, id } = input.hq;
      return { hqType: type, hqId: id, eventId: `${type}.${id}.${randomBytes(12).toString('hex')}`, input };
    },
    run: (doc, { eventId }, input, { now }) => [201, rules.createEvent(doc, { id: eventId, ...input }, now)],
  },
  'DELETE /events/{eventId}': {
    action: 'delete_event',
    parse: onEvent,
    run: (doc, { eventId }, _input, { now }) => [204, undefined, rules.removeEvent(doc, eventId, now)],
  },
  'GET /events/{eventId}/issues': {
    parse: onEvent,
    run: (doc, { eventId }, _input, { now }) => [200, { issues: rules.listIssues(doc, eventId, now) }],
  },
  'POST /events/{eventId}/save-check': {
    parse: (event) => ({ ...onEvent(event), input: valid.parseSaveCheck(valid.parseBody(event)) }),
    run: (doc, { eventId }, input, { now }) => [200, { before: rules.checkSave(doc, eventId, input, now) }],
  },
  'POST /events/{eventId}/issues': {
    action: 'save_issue',
    parse(event) {
      const at = onEvent(event);
      const input = valid.parseIssueSave(valid.parseBody(event));
      return { ...at, sitrepNumber: input.details.sitrepNumber, input };
    },
    run: (doc, { eventId }, input, { now, memberId }) => [
      200,
      rules.saveIssue(doc, eventId, { ...input, memberId }, now),
    ],
  },
  'POST /events/{eventId}/issues/{n}/checkout': {
    action: 'checkout',
    parse: (event) => ({ ...onIssue(event), input: { checkoutId: randomBytes(16).toString('base64url') } }),
    run(doc, { eventId, sitrepNumber }, { checkoutId }, { now, memberId }) {
      rules.checkout(doc, eventId, sitrepNumber, { memberId, checkoutId }, now);
      return [200, { checkoutId }];
    },
  },
  'GET /events/{eventId}/issues/{n}/checkout': {
    parse: (event) => ({ ...onIssue(event), input: valid.parseCheckoutId(event.queryStringParameters?.checkoutId) }),
    run: (doc, { eventId, sitrepNumber }, checkoutId, { now }) => [
      200,
      rules.holds(doc, eventId, sitrepNumber, checkoutId, now),
    ],
  },
  'POST /events/{eventId}/issues/{n}/release': {
    action: 'release',
    parse: (event) => ({ ...onIssue(event), input: valid.parseCheckoutId(valid.parseBody(event).checkoutId) }),
    run: (doc, { eventId, sitrepNumber }, checkoutId, { now }) => [
      204,
      undefined,
      rules.release(doc, eventId, sitrepNumber, checkoutId, now),
    ],
  },
  'DELETE /events/{eventId}/issues/{n}': {
    action: 'delete_issue',
    parse: onIssue,
    run(doc, { eventId, sitrepNumber }, _input, { now }) {
      rules.removeIssue(doc, eventId, sitrepNumber, now);
      return [204];
    },
  },
};

/** @param {{storage: object, now?: () => Date, log?: (line: string) => void}} deps */
export function createHandler({ storage, now: clock = () => new Date(), log = console.log }) {
  return async (event) => {
    if (event.requestContext?.http?.method === 'OPTIONS') return respond(204);

    const [method, path = ''] = String(event.requestContext?.routeKey || '').split(' ');
    const route = ROUTES[`${method} ${path.replace(/^\/lad_v2\/sitrep/, '')}`];
    if (!route) return respond(404, { error: 'not_found', message: 'There is no such request.' });

    let who = {};
    let at = {};
    const audit = (result) => {
      if (!route.action) return;
      const { hqType, hqId, eventId, sitrepNumber } = at;
      log(JSON.stringify({
        msg: 'sitrep_audit', action: route.action, memberId: who.memberId, env: who.env,
        hqType, hqId, eventId, sitrepNumber, result,
      }));
    };

    try {
      who = identify(event);
      const { input, ...where } = route.parse(event);
      at = where;
      const now = clock();
      const key = documentKey({ env: who.env, ...at });
      const run = (doc) => route.run(doc, at, input, { now, memberId: who.memberId });
      const [status, body, changed = true] = route.action
        ? await storage.change(key, now, run)
        : run(await storage.read(key));
      audit(changed ? 'ok' : 'unchanged');
      return respond(status, body);
    } catch (error) {
      if (error instanceof rules.RuleError) {
        audit(error.code);
        return respond(error.status, { error: error.code, message: error.message, ...error.extra });
      }
      audit('error');
      log(JSON.stringify({ msg: 'sitrep_error', route: `${method} ${path}`, name: error?.name, error: error?.message }));
      return respond(500, { error: 'server_error', message: 'Something went wrong. Please try again.' });
    }
  };
}

export const handler = createHandler({ storage: createStorage(s3Backend()) });
