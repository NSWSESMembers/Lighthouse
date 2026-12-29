import { beforeEach, describe, it, expect } from 'vitest';
import { createHandler } from './index.mjs';
import { createPurge } from './purge.mjs';
import { LostRace, createStorage, memoryBackend } from './storage.mjs';

// Everything invented.
const hq = { type: 'unit', id: '123', name: 'Demo Unit' };
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

let backend;
let clock;
let logs;
let handler;
let storage;
beforeEach(() => {
  backend = memoryBackend();
  clock = Date.parse('2026-10-15T00:00:00Z');
  logs = [];
  storage = createStorage(backend, { wait: async () => {} });
  handler = createHandler({ storage, now: () => new Date(clock), log: (line) => logs.push(line) });
});

async function call(route, { sub = '1', platform = 'prod', id, n, query, body, raw } = {}) {
  const [method, path] = route.split(' ');
  const answer = await handler({
    requestContext: {
      http: { method },
      routeKey: `${method} /lad_v2/sitrep${path}`,
      authorizer: { lambda: { sub, platform } },
    },
    pathParameters: { eventId: id, n },
    queryStringParameters: query,
    body: raw ?? (body && JSON.stringify(body)),
  });
  return { status: answer.statusCode, body: answer.body ? JSON.parse(answer.body) : undefined };
}
const E = '/events/{eventId}';
const list = (opts) => call('GET /events', { query: { hqType: 'unit', hqId: '123' }, ...opts });
const create = (eventNumber = '25/0412', opts) => call('POST /events', { body: { hq, eventNumber }, ...opts });
const saveBody = (n, { ids = ['10'], ...rest } = {}) => ({
  publish: false, details: { sitrepNumber: n, date: '2026-10-15', time: '09:30' }, opsLogIds: ids, ...rest,
});
const save = (id, n, { sub, ...rest } = {}) => call(`POST ${E}/issues`, { id, sub, body: saveBody(n, rest) });
const checkout = (id, n, sub) => call(`POST ${E}/issues/{n}/checkout`, { id, n, sub });
const release = (id, n, checkoutId) => call(`POST ${E}/issues/{n}/release`, { id, n, body: { checkoutId } });
const holds = (id, n, checkoutId) => call(`GET ${E}/issues/{n}/checkout`, { id, n, query: { checkoutId } });
const issues = (id, opts) => call(`GET ${E}/issues`, { id, ...opts });
const removeIssue = (id, n) => call(`DELETE ${E}/issues/{n}`, { id, n });
const removeEvent = (id) => call(`DELETE ${E}`, { id });
const stored = () => [...backend.items.values()].map((i) => i.text).join();
/** An event with SITREP 1 saved. */
const withIssue = async (opts) => {
  const { body } = await create();
  await save(body.id, '1', opts);
  return body.id;
};

describe('events', () => {
  it('lists an event only once it has a SITREP, newest first', async () => {
    const made = await create();
    expect(made).toMatchObject({ status: 201, body: { eventNumber: '25/0412', hq, latest: null, issued: 0 } });
    expect(made.body.id).toMatch(/^unit\.123\./);
    expect((await list()).body.events).toEqual([]);
    await save(made.body.id, '1', { publish: true });
    await save(made.body.id, '2');
    clock += MINUTE;
    const { body } = await create('EV-2');
    await save(body.id, '1');
    const { events } = (await list()).body;
    expect(events.map((e) => e.eventNumber)).toEqual(['EV-2', '25/0412']);
    expect(events[1]).toMatchObject({ issued: 1, drafts: 1, latest: { sitrepNumber: '2' } });
  });

  it('refuses a number twice, whatever its case and spacing, but not at another HQ', async () => {
    await create('Ev-1');
    expect(await create(' EV-1 ')).toMatchObject({
      status: 409, body: { error: 'duplicate_event', message: 'Demo Unit already has an event numbered EV-1.' },
    });
    expect((await create('x', { body: { hq: { ...hq, id: '9' }, eventNumber: 'EV-1' } })).status).toBe(201);
  });

  it('gives up a number after 15 minutes with nothing saved', async () => {
    const { body } = await create();
    clock += 15 * MINUTE - 1;
    expect((await create()).status).toBe(409);
    clock += 1;
    expect((await create()).status).toBe(201);
    // The first one can't now be saved as a second event with the number.
    expect((await save(body.id, '1')).status).toBe(404);
  });

  it('keeps a number for good once something is saved, until the event is deleted', async () => {
    const id = await withIssue();
    clock += DAY;
    expect((await create()).status).toBe(409);
    expect((await removeEvent(id)).status).toBe(204);
    expect((await removeEvent(id)).status).toBe(204);
    expect((await issues(id)).status).toBe(404);
    expect((await create()).status).toBe(201);
  });
});

describe('saving', () => {
  it('allows one draft an event', async () => {
    const id = await withIssue();
    expect((await save(id, '2')).body).toMatchObject({
      error: 'draft_exists', message: 'SITREP 1 is still a draft. An event can only have one.',
    });
    await save(id, '1', { was: '1', publish: true });
    expect((await save(id, '2')).status).toBe(200);
  });

  it('needs a new SITREP’s number to be free', async () => {
    const id = await withIssue({ publish: true });
    expect((await save(id, '1', { ids: ['11'] })).body).toMatchObject({
      error: 'number_exists', message: 'SITREP 1 already exists for this event.',
    });
    await save(id, '2');
    expect((await save(id, '1', { was: '2' })).body.error).toBe('number_exists');
  });

  it('answers a repeat of a new save or a renumber as it did the first time', async () => {
    const id = await withIssue();
    expect((await save(id, '1')).status).toBe(200);
    expect((await save(id, '1', { sub: '2' })).body.error).toBe('number_exists'); // someone else's isn't a repeat
    expect((await save(id, '3', { was: '1' })).status).toBe(200);
    expect((await save(id, '3', { was: '1' })).status).toBe(200);
    expect((await issues(id)).body.issues.map((i) => i.sitrepNumber)).toEqual(['3']);
  });

  it('won’t bring back a deleted SITREP, whose number is free again', async () => {
    const id = await withIssue({ publish: true });
    await save(id, '2');
    expect((await removeIssue(id, '2')).status).toBe(204);
    expect(await save(id, '2', { was: '2' })).toMatchObject({
      status: 404, body: { message: 'There is no SITREP 2 for this event.' },
    });
    expect((await removeIssue(id, '2')).status).toBe(404);
    expect((await save(id, '2')).status).toBe(200);
  });

  it('deletes the event with its last SITREP', async () => {
    const id = await withIssue();
    await removeIssue(id, '1');
    expect((await list()).body.events).toEqual([]);
    expect((await issues(id)).status).toBe(404);
  });

  it('never returns a published SITREP to draft, and stamps each save', async () => {
    const id = await withIssue();
    const publishedAt = new Date(clock).toISOString();
    await save(id, '1', { was: '1', publish: true });
    clock += MINUTE;
    expect((await save(id, '1', { was: '1', sub: '2', ids: ['20', '21'] })).body).toMatchObject({
      status: 'published', publishedAt, savedAt: new Date(clock).toISOString(), authorId: '2', opsLogIds: ['20', '21'],
    });
  });

  it('checks a save without changing anything', async () => {
    const id = await withIssue();
    const was = stored();
    const check = (body) => call(`POST ${E}/save-check`, { id, body });
    expect((await check({ was: '1', sitrepNumber: '1', publish: false })).body.before).toMatchObject({ authorId: '1' });
    expect((await check({ sitrepNumber: '2', publish: true })).body).toEqual({ before: null });
    expect((await check({ sitrepNumber: '2', publish: false })).body.error).toBe('draft_exists');
    expect(stored()).toBe(was);
  });
});

describe('checkout', () => {
  it('lets only the latest checkout save, even after it is released', async () => {
    const id = await withIssue();
    const first = (await checkout(id, '1', '1')).body.checkoutId;
    const second = (await checkout(id, '1', '2')).body.checkoutId;
    expect(await save(id, '1', { was: '1', checkoutId: first })).toMatchObject({
      status: 409, body: { error: 'checkout_lost', by: '2' },
    });
    expect((await holds(id, '1', first)).body).toEqual({ held: false, by: '2' });
    expect((await release(id, '1', first)).status).toBe(204); // stale: changes nothing
    expect((await holds(id, '1', second)).body).toEqual({ held: true, by: '2' });
    expect((await release(id, '1', second)).status).toBe(204);
    expect((await issues(id)).body.issues[0].checkedOutBy).toBe('');
    expect((await save(id, '1', { was: '1', checkoutId: first })).body.error).toBe('checkout_lost');
    expect((await save(id, '1', { was: '1' })).body.error).toBe('checkout_lost');
  });

  it('moves with a renumbered SITREP', async () => {
    const id = await withIssue();
    const { checkoutId } = (await checkout(id, '1', '1')).body;
    await save(id, '5', { was: '1', checkoutId });
    expect((await holds(id, '5', checkoutId)).body).toEqual({ held: true, by: '1' });
  });

  it('never shows a checkout id to anyone but its holder', async () => {
    const id = await withIssue();
    const { checkoutId } = (await checkout(id, '1', '1')).body;
    const saved = await save(id, '1', { was: '1', checkoutId });
    const check = await call(`POST ${E}/save-check`, { id, body: { was: '1', sitrepNumber: '1', publish: false, checkoutId } });
    expect(JSON.stringify([await list(), await issues(id), saved, check, logs])).not.toMatch(/checkoutId":|deletedAt/);
    expect(JSON.stringify([await list(), await issues(id), saved, check, logs])).not.toContain(checkoutId);
  });

  it('releases what is already gone without complaint', async () => {
    const id = await withIssue();
    await removeEvent(id);
    expect((await release(id, '1', 'abc')).status).toBe(204);
  });
});

describe('at the same time', () => {
  it('creates one of two events with the same number', async () => {
    const made = await Promise.all([create('EV-1'), create('EV-1', { sub: '2' })]);
    expect(made.map((m) => m.status).sort()).toEqual([201, 409]);
  });

  it('saves one of two new drafts', async () => {
    const { body } = await create();
    const saved = await Promise.all([save(body.id, '1'), save(body.id, '2', { sub: '2', ids: ['11'] })]);
    expect(saved.map((s) => s.status).sort()).toEqual([200, 409]);
    expect((await issues(body.id)).body.issues).toHaveLength(1);
  });

  it('never lets a save land over a checkout it lost to', async () => {
    const id = await withIssue();
    const { checkoutId } = (await checkout(id, '1', '1')).body;
    const [taken, saved] = await Promise.all([
      checkout(id, '1', '2'),
      save(id, '1', { was: '1', checkoutId, ids: ['99'] }),
    ]);
    expect(taken.status).toBe(200);
    const [issue] = (await issues(id)).body.issues;
    expect(issue.checkedOutBy).toBe('2');
    // Either it was in first, or it was refused: never both.
    expect(issue.opsLogIds).toEqual([saved.status === 200 ? '99' : '10']);
  });

  it('says it is busy after losing three times', async () => {
    let tries = 0;
    backend.put = async () => {
      tries += 1;
      throw new LostRace();
    };
    expect(await create()).toMatchObject({ status: 409, body: { error: 'busy', message: 'Please try again.' } });
    expect(tries).toBe(3);
    expect(JSON.parse(logs[0]).result).toBe('busy');
  });
});

describe('who is asking', () => {
  it('needs a numeric Member ID and to know which Beacon, from the token', async () => {
    for (const bad of [{ sub: 'unknown' }, { sub: 'client-1' }, { sub: '' }, { platform: '' }, { platform: 'unknown' }]) {
      expect((await list(bad)).status).toBe(403);
    }
  });

  it('ignores a Member ID in the request', async () => {
    const { body } = await create('EV-1', { body: { hq, eventNumber: 'EV-1', memberId: '9' } });
    const saved = await save(body.id, '1', { sub: '2', memberId: '9', authorId: '9', checkedOutBy: '9' });
    expect(saved.body).toMatchObject({ authorId: '2', checkedOutBy: '' });
  });

  it('keeps each Beacon’s data apart', async () => {
    const id = await withIssue();
    expect((await list({ platform: 'train' })).body.events).toEqual([]);
    expect((await issues(id, { platform: 'train' })).status).toBe(404);
    expect((await create('25/0412', { platform: 'train' })).status).toBe(201);
  });
});

describe('what is accepted', () => {
  it('keeps no field it wasn’t asked for, in storage or logs', async () => {
    const extra = { name: 'Sample Name', eventName: 'Sample Name Storm' };
    const { body } = await create('EV-1', { body: { hq: { ...hq, ...{ contact: 'Sample Name' } }, eventNumber: 'EV-1', ...extra } });
    const details = { sitrepNumber: '1', ...extra };
    await save(body.id, '1', { details, text: 'Sample Name said' });
    await call('POST /events', { raw: 'Sample Name' }); // JSON errors quote the text
    await create('Sample Name, 0400 000 000');
    await issues('Sample Name');
    await removeEvent('Sample Name');
    expect((await issues(body.id)).body.issues).toHaveLength(1);
    expect(stored() + logs.join()).not.toMatch(/Sample|0400/);
  });

  it('refuses what is badly formed, naming the field', async () => {
    const id = await withIssue();
    const bad = async (body, field) =>
      expect(await call(`POST ${E}/issues`, { id, body })).toMatchObject({
        status: 400, body: { error: 'invalid_request', message: expect.stringContaining(field) },
      });
    await bad(saveBody('0'), 'SITREP number');
    await bad(saveBody('1', { was: 1 }), 'previous number');
    await bad(saveBody('1', { publish: 'yes' }), 'publish');
    await bad(saveBody('1', { checkoutId: 'a b' }), 'checkout');
    for (const ids of [[], ['1', '1'], ['x'], [1], Array.from({ length: 201 }, (_, i) => String(i))]) {
      await bad(saveBody('1', { ids }), 'Ops Log entries');
    }
    await bad({ ...saveBody('1'), details: { sitrepNumber: '1', date: '15/10/2026' } }, 'date');
    expect((await call('POST /events', { raw: `{"x":"${'x'.repeat(16 * 1024)}"}` })).status).toBe(400);
    expect((await list({ query: { hqType: 'unit', hqId: '../1' } })).status).toBe(400);
    expect((await list({ query: undefined })).status).toBe(400);
  });
});

describe('logs and errors', () => {
  it('audits every change, and not reads', async () => {
    const id = await withIssue();
    await checkout(id, '1', '2');
    await list();
    await removeEvent(id);
    await removeEvent(id);
    const audited = logs.map((l) => JSON.parse(l));
    expect(audited.map((l) => [l.action, l.memberId, l.result])).toEqual([
      ['create_event', '1', 'ok'], ['save_issue', '1', 'ok'], ['checkout', '2', 'ok'],
      ['delete_event', '1', 'ok'], ['delete_event', '1', 'unchanged'],
    ]);
    expect(audited[1]).toMatchObject({ msg: 'sitrep_audit', hqType: 'unit', hqId: '123', eventId: id, sitrepNumber: '1' });
  });

  it('answers OPTIONS without a sign-in, an unknown route with 404 and a fault with 500', async () => {
    expect((await handler({ requestContext: { http: { method: 'OPTIONS' } } })).statusCode).toBe(204);
    expect((await call('PUT /events')).status).toBe(404);
    backend.get = async () => Promise.reject(new Error('demo fault'));
    expect(await list()).toMatchObject({ status: 500, body: { error: 'server_error' } });
    expect(logs.join()).toContain('demo fault');
  });
});

describe('purge', () => {
  const purge = () => createPurge({ storage, now: () => new Date(clock), log: (line) => logs.push(line) })();

  it('removes what was deleted over 90 days ago, and nothing else', async () => {
    const id = await withIssue({ publish: true });
    await save(id, '2', { ids: ['22222'] });
    await removeIssue(id, '2');
    const other = (await create('EV-2')).body.id;
    await save(other, '1', { ids: ['33333'] });
    await removeEvent(other);
    clock += 89 * DAY;
    await purge();
    expect(stored()).toMatch(/22222.*33333/);
    clock += 2 * DAY;
    await purge();
    expect(stored()).not.toMatch(/22222|33333/);
    expect((await issues(id)).body.issues.map((i) => i.sitrepNumber)).toEqual(['1']);
  });

  it('carries on past a document it can’t purge, then fails so the alarm goes off', async () => {
    backend.items.set('sitrep/a/unit-1.json', { text: 'broken', etag: '"x"' });
    const id = await withIssue();
    await removeEvent(id);
    clock += 91 * DAY;
    await expect(purge()).rejects.toThrow('1 of 2');
    expect(stored()).not.toContain(id);
  });
});
