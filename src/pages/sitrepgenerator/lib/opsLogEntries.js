/*
  The Beacon Ops Log side of storing a SITREP: what an entry holds, and writing
  it with retries.

  beaconOpsLog() writes to Beacon for real; memoryOpsLog() is for tests.

  Beacon lets only an entry's author edit it.
*/

/** The tag every SITREP entry carries. */
export const SITREP_TAG_ID = 5;
const ATTEMPTS = 3;

/** The form fields Beacon takes, for a new entry or (with entryId) an edit. */
export function entryPayload({ entryId, entityId, subject, text, timeLogged }) {
  return {
    ...(entryId ? { EntryId: entryId } : {}),
    EntityId: entityId,
    JobId: '',
    EventId: '',
    TalkgroupId: '',
    TalkgroupRequestId: '',
    Important: false,
    Position: '',
    PersonFromId: '',
    PersonToId: '',
    Subject: subject,
    Text: text,
    Restricted: false,
    ActionRequired: false,
    ActionReminder: '',
    TimeLogged: timeLogged,
    TagIds: [SITREP_TAG_ID],
  };
}

/**
 * The real thing.
 *
 * @param {() => object} api  BeaconClient.operationslog
 * @param {() => {host: string, userId?: string, token: string}} ctx
 */
export function beaconOpsLog(api, ctx) {
  return {
    /** @returns {Promise<string>} the new entry's id */
    async create(payload) {
      const made = await api().create(payload, ctx());
      // Beacon gives back the entry, or sometimes just its id.
      const id = typeof made === 'object' ? made?.Id : made;
      if (!id) throw new Error('Beacon didn’t say which Ops Log entry it made.');
      return String(id);
    },
    async update(id, payload) {
      await api().update(id, payload, ctx());
    },
    async get(id) {
      return api().get(id, ctx());
    },
  };
}

export function memoryOpsLog() {
  const entries = new Map();
  let nextId = 1;
  return {
    async create(payload) {
      const id = `log-${nextId++}`;
      entries.set(id, payload);
      return id;
    },
    async update(id, payload) {
      entries.set(id, payload);
    },
    async get(id) {
      return entries.get(id) || null;
    },
  };
}

async function retry(action, wait) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (attempt >= ATTEMPTS) throw error;
      await wait(500 * attempt);
    }
  }
}

/**
 * Write a SITREP's parts, editing this person's entries for it where there are
 * some. If an edit keeps failing, all the parts go into new entries instead:
 * every part carries the same save id, so half-edited entries would not open.
 *
 * @param {object} args
 * @param {object} args.opsLog  as beaconOpsLog
 * @param {string[]} args.parts  entry texts
 * @param {string[]} args.own  ids of this person's entries for the SITREP
 * @param {{entityId: string, subject: string, timeLogged: string}} args.entry
 * @param {(ms: number) => Promise<void>} args.wait
 * @returns {Promise<string[]>}  the ids the SITREP is now in
 */
export async function writeEntries({ opsLog, parts, own, entry, wait }) {
  const create = (text) => retry(() => opsLog.create(entryPayload({ ...entry, text })), wait);

  const edit = async (entryId, text) => {
    // Editing keeps the time the entry was first logged.
    const timeLogged = (await opsLog.get(entryId))?.TimeLogged || entry.timeLogged;
    await opsLog.update(entryId, entryPayload({ ...entry, entryId, text, timeLogged }));
  };

  if (own.length) {
    try {
      const ids = [];
      for (const [i, text] of parts.entries()) {
        if (!own[i]) ids.push(await create(text));
        else {
          await retry(() => edit(own[i], text), wait);
          ids.push(own[i]);
        }
      }
      // The SITREP got shorter. The spare entries can't be assumed deletable,
      // so they say they're spare; failing to say it loses nothing.
      for (const spare of own.slice(parts.length)) {
        await retry(() => edit(spare, 'SITREP entry no longer used.'), wait).catch(() => {});
      }
      return ids;
    } catch (error) {
      console.warn('Couldn’t edit the SITREP’s Ops Log entries; writing new ones', error);
    }
  }

  const ids = [];
  for (const text of parts) ids.push(await create(text));
  return ids;
}
