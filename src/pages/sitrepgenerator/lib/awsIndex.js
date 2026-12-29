/*
  The index of SITREPs in AWS (lambda/sitrep-v2): which Ops Log entries make up
  each SITREP of each event and HQ, and who has one checked out. Each method is
  one request. The Lambda enforces the rules, and takes the member's ID from the
  Beacon token.

  NO PII MAY LEAVE BEACON: requests are built only from the fields picked out
  below. The report itself is only in Beacon.
*/

export const SITREP_INDEX_URL = 'https://lambda.lighthouse-extension.com/lad_v2/sitrep';

/** The only details of an issue the index is given. */
const DETAILS = ['sitrepNumber', 'date', 'time', 'statsFrom', 'statsTo'];
const HQ = ['type', 'id', 'name'];
const pick = (from, keys) => Object.fromEntries(keys.map((key) => [key, String(from[key] ?? '')]));

// The Lambda's rule (lambda/sitrep-v2/validate.mjs): it is typed by the user, so
// it is kept to what a number or short label needs.
const EVENT_NUMBER = /^[A-Za-z0-9][A-Za-z0-9 /_.-]{0,31}$/;

/** What is wrong with an event number, or ''. */
export const eventNumberProblem = (number) =>
  EVENT_NUMBER.test(String(number || '').trim())
    ? ''
    : 'Use up to 32 letters, numbers, spaces and / _ . - only, starting with a letter or number.';

export class CheckoutLostError extends Error {
  /** @param {string} by  Member ID of whoever took it over, or their name */
  constructor(by) {
    super(`${by || 'Someone else'} has taken over this SITREP, so your changes can’t be saved.`);
    this.name = 'CheckoutLostError';
    this.by = by;
  }
}

const SAVE_ATTEMPTS = 5;

/** An error worth trying again: no answer, a busy index, or a fault in AWS. */
const failure = (message, retry) => Object.assign(new Error(message), { retry });

async function errorFrom(response) {
  // API Gateway's own errors have no code: a refused token, or a fault.
  const { error, message, by } = await response.json().catch(() => ({}));
  if (error === 'checkout_lost') return new CheckoutLostError(by);
  const passing = error === 'busy' || response.status === 429 || response.status >= 500;
  if (error && message) return failure(message, passing);
  if (response.status === 401 || response.status === 403) {
    return failure('Your Beacon sign-in wasn’t accepted. Check you’re still signed in to Beacon.', false);
  }
  return failure(`The list of SITREPs isn’t available right now (HTTP ${response.status}).`, passing);
}

/**
 * @param {object} deps
 * @param {() => string|null} deps.token  the current Beacon access token
 * @param {typeof fetch} [deps.fetchImpl]
 * @param {(ms: number) => Promise<void>} [deps.wait]  between retries
 */
export function createAwsIndex({
  token,
  fetchImpl = (...args) => fetch(...args),
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  // Nothing is awaited before the fetch: a page that is closing gets no further.
  async function request(method, path, { body, keepalive = false } = {}) {
    let response;
    try {
      response = await fetchImpl(`${SITREP_INDEX_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token()}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        credentials: 'omit',
        cache: 'no-store',
        keepalive,
      });
    } catch (error) {
      console.warn('SITREP index: no answer', error);
      throw failure('Couldn’t reach the list of SITREPs. Check your internet connection.', true);
    }
    if (!response.ok) throw await errorFrom(response);
    return response.status === 204 ? undefined : response.json();
  }

  const eventPath = (eventId) => `/events/${encodeURIComponent(eventId)}`;
  const issuePath = (eventId, sitrepNumber) => `${eventPath(eventId)}/issues/${encodeURIComponent(sitrepNumber)}`;

  return {
    /** The HQ's events, newest first. */
    async list(hq) {
      return (await request('GET', `/events?${new URLSearchParams({ hqType: hq.type, hqId: hq.id })}`)).events;
    },

    /** An event with no issues yet: it isn't listed until one is saved. */
    async createEvent({ hq, eventNumber }) {
      return request('POST', '/events', { body: { hq: pick(hq, HQ), eventNumber: String(eventNumber).trim() } });
    },

    /** An event's issues, newest first. */
    async issues(eventId) {
      return (await request('GET', `${eventPath(eventId)}/issues`)).issues;
    },

    /**
     * Asked before writing to Beacon, so that nothing is written for a save that
     * would be refused.
     * @returns {Promise<object|null>}  the issue the save would replace
     */
    async prepareSave(eventId, { was = null, sitrepNumber, publish, checkoutId }) {
      const body = { was, sitrepNumber, publish, checkoutId };
      return (await request('POST', `${eventPath(eventId)}/save-check`, { body })).before;
    },

    /**
     * Record a save, once its Ops Log entries are written. Tried hard: if the
     * number of entries changed and this never lands, the SITREP won't open until
     * the next good save. The Lambda knows a repeat of a save that did land.
     */
    async saveIssue(eventId, { details, opsLogIds, was = null, publish, checkoutId }) {
      const body = { was, publish, checkoutId, details: pick(details, DETAILS), opsLogIds: opsLogIds.map(String) };
      for (let attempt = 1; ; attempt++) {
        try {
          return await request('POST', `${eventPath(eventId)}/issues`, { body });
        } catch (error) {
          if (!error.retry || attempt >= SAVE_ATTEMPTS) throw error;
          await wait(500 * 2 ** attempt);
        }
      }
    },

    /** Takes the issue, from whoever has it. @returns {Promise<string>} the checkout id */
    async checkout(eventId, sitrepNumber) {
      return (await request('POST', `${issuePath(eventId, sitrepNumber)}/checkout`)).checkoutId;
    },

    /** Whether a checkout still stands, and if not who has the issue. */
    async holds(eventId, sitrepNumber, checkoutId) {
      return request('GET', `${issuePath(eventId, sitrepNumber)}/checkout?${new URLSearchParams({ checkoutId })}`);
    },

    /** Outlives the page, which releases as it closes. */
    async release(eventId, sitrepNumber, checkoutId) {
      await request('POST', `${issuePath(eventId, sitrepNumber)}/release`, { body: { checkoutId }, keepalive: true });
    },

    /** One issue. The event goes with its last one: it would have nothing left. */
    async removeIssue(eventId, sitrepNumber) {
      await request('DELETE', issuePath(eventId, sitrepNumber));
    },

    async removeEvent(eventId) {
      await request('DELETE', eventPath(eventId));
    },
  };
}
