/*
  TEST-ONLY STAND-IN FOR AWS. It does what the Lambda will do, keeping its data
  in this browser's storage. Each method is one request to the Lambda; to go
  live, replace this file with calls of the same names and shapes.

  It holds what AWS will hold: which Ops Log entries make up each SITREP of each
  event and HQ, and who has one checked out. NO PII: only the fields picked out
  below and Member IDs. The event number is typed by the user, so it must stay a
  number or short label. The report itself is only in Beacon.

  Its rules, which the Lambda has to enforce: one event per HQ and number, one
  draft per event, and only the latest checkout of an issue can save it.
*/

/** The only details of an issue the index keeps. */
const META = ['sitrepNumber', 'date', 'time', 'statsFrom', 'statsTo'];
const pick = (from, keys) => Object.fromEntries(keys.map((key) => [key, String(from[key] ?? '')]));
const sameHq = (a, b) => a.type === b.type && a.id === b.id;
const sameNumber = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
const byNumber = (a, b) => Number(b.sitrepNumber) - Number(a.sitrepNumber);
/** Unlike crypto.randomUUID, this also works on a page served over plain http. */
export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export class CheckoutLostError extends Error {
  /** @param {string} by  Member ID of whoever took it over, or their name */
  constructor(by) {
    super(`${by || 'Someone else'} has taken over this SITREP, so your changes can’t be saved.`);
    this.name = 'CheckoutLostError';
    this.by = by;
  }
}

function memoryStorage() {
  const items = new Map();
  return { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, String(v)) };
}

/**
 * @param {object} [deps]
 * @param {Storage} [deps.storage]  localStorage in the page
 * @param {string} [deps.key]  one index per Beacon: entry ids differ between them
 * @param {() => Date} [deps.now]
 */
export function createTestIndex({ storage = memoryStorage(), key = 'lh-sitrepTestIndex', now = () => new Date() } = {}) {
  // Read and written whole on every call, so that tabs see each other.
  const read = () => {
    try {
      return JSON.parse(storage.getItem(key))?.events || [];
    } catch {
      return [];
    }
  };
  const change = (action) => {
    const events = read();
    const result = action(events);
    storage.setItem(key, JSON.stringify({ events }));
    return result;
  };

  const found = (events, eventId) => {
    const event = events.find((e) => e.id === eventId);
    if (!event) throw new Error('That event no longer exists.');
    return event;
  };
  const issueOf = (event, sitrepNumber) => event.issues.find((i) => i.sitrepNumber === String(sitrepNumber));
  const need = (events, eventId, sitrepNumber) => {
    const issue = issueOf(found(events, eventId), sitrepNumber);
    if (!issue) throw new Error(`There is no SITREP ${sitrepNumber} for this event.`);
    return issue;
  };
  // The checkout id stays with whoever was given it.
  const copy = ({ checkoutId: _, ...issue }) => ({ ...issue, opsLogIds: [...issue.opsLogIds] });

  /** The issue a save would replace, having checked that the save is allowed. */
  function replaced(event, { was, sitrepNumber, publish, checkoutId }) {
    const before = was === null ? undefined : issueOf(event, was ?? sitrepNumber);
    if (before?.checkoutId && before.checkoutId !== checkoutId) throw new CheckoutLostError(before.checkedOutBy);
    const clash = issueOf(event, sitrepNumber);
    if (clash && clash !== before) throw new Error(`SITREP ${sitrepNumber} already exists for this event.`);
    const draft = !publish && before?.status !== 'published' && event.issues.find((i) => i !== before && i.status === 'draft');
    if (draft) throw new Error(`SITREP ${draft.sitrepNumber} is still a draft. An event can only have one.`);
    return before;
  }

  function summary(event) {
    const issues = [...event.issues].sort(byNumber);
    return {
      id: event.id,
      eventNumber: event.eventNumber,
      hq: { ...event.hq },
      createdAt: event.createdAt,
      issued: issues.filter((i) => i.status === 'published').length,
      drafts: issues.filter((i) => i.status === 'draft').length,
      checkedOut: issues.filter((i) => i.checkedOutBy).map((i) => i.checkedOutBy),
      latest: issues[0] ? copy(issues[0]) : null,
    };
  }

  return {
    /** The HQ's events, newest first. */
    async list(hq) {
      return read()
        .filter((event) => sameHq(event.hq, hq) && event.issues.length)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(summary);
    },

    /** An event with no issues yet: it isn't listed until one is saved. */
    async createEvent({ hq, eventNumber }) {
      const number = String(eventNumber).trim();
      return change((events) => {
        const taken = events.some((e) => e.issues.length && sameHq(e.hq, hq) && sameNumber(e.eventNumber, number));
        if (taken) throw new Error(`${hq.name} already has an event numbered ${number}.`);
        const event = {
          id: newId(),
          eventNumber: number,
          hq: pick(hq, ['type', 'id', 'name']),
          createdAt: now().toISOString(),
          issues: [],
        };
        events.push(event);
        return summary(event);
      });
    },

    /** An event's issues, newest first. */
    async issues(eventId) {
      return [...found(read(), eventId).issues].sort(byNumber).map(copy);
    },

    /**
     * Asked before writing to Beacon, so that nothing is written for a save that
     * would be refused.
     * @returns {Promise<object|null>}  the issue the save would replace
     */
    async prepareSave(eventId, save) {
      const before = replaced(found(read(), eventId), save);
      return before ? copy(before) : null;
    },

    /** Record a save, once its Ops Log entries are written. */
    async saveIssue(eventId, { details, opsLogIds, memberId, was, publish, checkoutId }) {
      return change((events) => {
        const event = found(events, eventId);
        const fields = pick(details, META);
        const before = replaced(event, { was, sitrepNumber: fields.sitrepNumber, publish, checkoutId });
        const at = now().toISOString();
        const issue = {
          ...fields,
          status: publish || before?.status === 'published' ? 'published' : 'draft',
          savedAt: at,
          publishedAt: publish ? at : before?.publishedAt || '',
          authorId: String(memberId || ''),
          checkedOutBy: before?.checkedOutBy || '',
          checkoutId: before?.checkoutId || '',
          opsLogIds: [...opsLogIds],
        };
        const index = event.issues.indexOf(before);
        if (index >= 0) event.issues.splice(index, 1, issue);
        else event.issues.push(issue);
        return copy(issue);
      });
    },

    /** Takes the issue, from whoever has it. @returns {Promise<string>} the checkout id */
    async checkout(eventId, sitrepNumber, memberId) {
      return change((events) => {
        const issue = need(events, eventId, sitrepNumber);
        issue.checkedOutBy = String(memberId);
        issue.checkoutId = newId();
        return issue.checkoutId;
      });
    },

    /** Whether a checkout still stands, and if not who has the issue. */
    async holds(eventId, sitrepNumber, checkoutId) {
      const issue = need(read(), eventId, sitrepNumber);
      return { held: issue.checkoutId === checkoutId, by: issue.checkedOutBy };
    },

    async release(eventId, sitrepNumber, checkoutId) {
      change((events) => {
        const event = events.find((e) => e.id === eventId);
        const issue = event && issueOf(event, sitrepNumber);
        if (issue && issue.checkoutId === checkoutId) issue.checkedOutBy = '';
      });
    },

    /** One issue. The event goes with its last one: it would have nothing left. */
    async removeIssue(eventId, sitrepNumber) {
      change((events) => {
        const event = found(events, eventId);
        event.issues = event.issues.filter((i) => i.sitrepNumber !== String(sitrepNumber));
        if (!event.issues.length) events.splice(events.indexOf(event), 1);
      });
    },

    async removeEvent(eventId) {
      change((events) => {
        const index = events.findIndex((e) => e.id === eventId);
        if (index >= 0) events.splice(index, 1);
      });
    },
  };
}
