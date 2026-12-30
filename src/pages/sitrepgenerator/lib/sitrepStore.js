/*
  Where SITREPs are kept, and the only place their data goes in or out.

  The content of each issue is in Beacon Ops Log entries (opsLogEntries.js). AWS
  (awsIndex.js) is only an index of which entries are which, and of who has each
  issue checked out.

  CHECKOUT: one person edits an issue at a time. Each checkout gets a new id;
  saving needs the latest one, so whoever was taken over can no longer save.

  OPS LOG ENTRIES: Beacon lets only an entry's author edit it. So the author's
  saves edit their entries in place while the SITREP needs as many; when it needs
  more or fewer, and when someone else takes it over, new entries are written.
  Either way the index gets the new list. Removing a SITREP only takes it out of
  the index: its Beacon entries stay.

  NO PII MAY LEAVE BEACON: see awsIndex.js for all that the index is given.
*/

import { mergeFromOpsLog, splitForOpsLog } from './opsLogChunks.js';
import { memoryOpsLog, retireEntries, writeEntries } from './opsLogEntries.js';
import { hiddenEventNumber, shownEventNumber } from './eventNumber.js';
import { newId } from './newId.js';

/**
 * @param {object} deps
 * @param {object} deps.index  see createAwsIndex
 * @param {object} [deps.opsLog]  see beaconOpsLog
 * @param {() => Date} [deps.now]
 * @param {(ms: number) => Promise<void>} [deps.wait]  between retries
 */
export function createSitrepStore({
  now = () => new Date(),
  index,
  opsLog = memoryOpsLog(),
  wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  async function write(event, details, text, { publish = false, was = null, memberId = '', checkoutId, entityId } = {}) {
    const asked = { was, sitrepNumber: String(details.sitrepNumber), publish, checkoutId };
    const before = await index.prepareSave(event.id, asked);
    const own = before && before.authorId === memberId ? before.opsLogIds : [];
    const entry = {
      // A cluster has no entity: the caller gives its first unit's.
      entityId: entityId || event.hq.id,
      subject: [`Lighthouse SITREP Generator - SITREP ${asked.sitrepNumber}`, shownEventNumber(event.eventNumber)].filter(Boolean).join(' - '),
      timeLogged: now().toISOString(),
    };
    // Every part carries the new save id, so all of them are rewritten.
    const opsLogIds = await writeEntries({ opsLog, parts: await splitForOpsLog(text, newId()), own, entry, wait });
    const issue = await index.saveIssue(event.id, { details, opsLogIds, was, publish, checkoutId });
    await retireEntries({ opsLog, ids: own.filter((id) => !opsLogIds.includes(id)), entry, wait });
    return issue;
  }

  // An event as write() needs it: its id, number and HQ.
  const events = new Map();
  const remember = (list) => {
    list.forEach((event) => events.set(event.id, event));
    return list;
  };
  const eventOf = (eventId) => {
    const event = events.get(eventId);
    if (!event) throw new Error('That event no longer exists.');
    return event;
  };

  async function readParts(opsLogIds) {
    // Get each entry and merge the parts back into the one SITREP.
    const entries = await Promise.all(opsLogIds.map((entryId) => opsLog.get(entryId)));
    return mergeFromOpsLog(entries.map((entry) => entry?.Text || ''));
  }

  return {
    async list(hq) {
      return remember(await index.list(hq));
    },

    /** A new event and its first issue, as a draft. */
    async create({ hq, eventNumber }, details, text, { memberId, entityId } = {}) {
      const number = String(eventNumber || '').trim() || hiddenEventNumber();
      const event = await index.createEvent({ hq, eventNumber: number });
      remember([event]);
      try {
        await write(event, details, text, { memberId, entityId });
      } catch (error) {
        // Failing at this too mustn't hide what went wrong.
        await index.removeEvent(event.id).catch((e) => console.warn('Couldn’t remove the event', e));
        throw error;
      }
      return event;
    },

    issues: (eventId) => index.issues(eventId),

    /** One issue's record text, merged from its Ops Log parts. */
    async load(eventId, sitrepNumber) {
      const issue = (await index.issues(eventId)).find((i) => i.sitrepNumber === String(sitrepNumber));
      if (!issue) throw new Error(`There is no SITREP ${sitrepNumber} for this event.`);
      return readParts(issue.opsLogIds);
    },

    /** The record in these entries, for a caller that already has their ids. */
    read: readParts,

    async latest(eventId) {
      const [issue] = await index.issues(eventId);
      return { issue, text: await readParts(issue.opsLogIds) };
    },

    /**
     * @param {string} eventId  one that list() or create() has given
     * @param {object} details  the issue's details
     * @param {string} text  the record
     * @param {{publish?: boolean, was?: string|null, memberId?: string, checkoutId?: string,
     *          entityId?: string}} [opts]  was: the number it had when opened; none
     *        for a new issue, which may not replace one. entityId: the Beacon HQ
     *        for the Ops Log entries, where the event's own has none (a cluster)
     */
    async save(eventId, details, text, opts) {
      return write(eventOf(eventId), details, text, opts);
    },

    checkout: (...args) => index.checkout(...args),
    holds: (...args) => index.holds(...args),
    release: (...args) => index.release(...args),
    removeIssue: (...args) => index.removeIssue(...args),
    remove: (eventId) => index.removeEvent(eventId),
  };
}
