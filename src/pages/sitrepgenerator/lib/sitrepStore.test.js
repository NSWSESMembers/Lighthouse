import { describe, it, expect } from 'vitest';
import { createSitrepStore } from './sitrepStore.js';
import { memoryOpsLog } from './opsLogEntries.js';
import { lambdaForTests } from './lambdaForTests.js';

// Everything invented.
const hq = { type: 'unit', id: '1', name: 'Demo Unit' };
const meta = { sitrepNumber: '1', date: '2026-10-15', preparedName: 'Sample Name', eventName: 'Sample Name Storm' };

/** The store as one member's page has it, over the real Lambda handler. */
const storeFor = ({ lambda = lambdaForTests(), opsLog = memoryOpsLog(), memberId = '1' } = {}) =>
  createSitrepStore({ index: lambda.indexFor(memberId), opsLog, wait: async () => {} });

/** Random, so that it stays large once compressed. */
const noise = (length) => {
  let seed = 1;
  return Array.from({ length }, () => String.fromCharCode(33 + ((seed = (seed * 48271) % 2147483647) % 94))).join('');
};

describe('SITREP store', () => {
  it('keeps no names or report text in the index', async () => {
    const store = storeFor();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'Sample Name said');
    const index = JSON.stringify([await store.list(hq), await store.issues(event.id)]);
    expect(index).not.toContain('Sample Name');
  });

  it('keeps a published SITREP published when it is edited', async () => {
    const store = storeFor();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await store.save(event.id, meta, 'two', { was: '1', publish: true });
    expect(await store.save(event.id, meta, 'three', { was: '1' })).toMatchObject({ status: 'published' });
    expect(await store.load(event.id, '1')).toBe('three');
    await expect(store.save(event.id, meta, 'x', { was: null })).rejects.toThrow('already exists');
  });

  it('removes one issue, and the event with its last', async () => {
    const store = storeFor();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await store.save(event.id, meta, 'one', { was: '1', publish: true });
    await store.save(event.id, { ...meta, sitrepNumber: '2' }, 'two');
    await store.removeIssue(event.id, '2');
    expect((await store.issues(event.id)).map((i) => i.sitrepNumber)).toEqual(['1']);
    await store.removeIssue(event.id, '1');
    expect(await store.list(hq)).toEqual([]);
  });

  it('allows one draft per event', async () => {
    const store = storeFor();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await expect(store.save(event.id, { ...meta, sitrepNumber: '2' }, 'two', { was: null })).rejects.toThrow('still a draft');
  });

  it('only lets the latest checkout save', async () => {
    const lambda = lambdaForTests();
    const opsLog = memoryOpsLog();
    const [mine, theirs] = ['1', '2'].map((memberId) => storeFor({ lambda, opsLog, memberId }));
    const event = await mine.create({ hq, eventNumber: 'EV-1' }, meta, 'one', { memberId: '1' });
    const first = await mine.checkout(event.id, '1');
    const second = await theirs.checkout(event.id, '1');
    const save = () => mine.save(event.id, meta, 'x', { was: '1', checkoutId: first, memberId: '1' });
    await expect(save()).rejects.toThrow('2 has taken over');
    await theirs.release(event.id, '1', second);
    // Still stale once they've finished: it would undo their work.
    await expect(save()).rejects.toThrow('taken over');
    expect(await mine.load(event.id, '1')).toBe('one');
  });

  it('edits the author’s Ops Log entries while the parts match, else writes new ones', async () => {
    const lambda = lambdaForTests();
    const opsLog = memoryOpsLog();
    const stores = Object.fromEntries(['1', '2'].map((memberId) => [memberId, storeFor({ lambda, opsLog, memberId })]));
    const event = await stores[1].create({ hq, eventNumber: 'EV-1' }, meta, 'short', { memberId: '1' });
    await stores[2].list(hq);
    const save = (text, memberId) => stores[memberId].save(event.id, meta, text, { was: '1', memberId });
    const [first] = (await stores[1].issues(event.id))[0].opsLogIds;
    const grown = (await save(noise(20000), '1')).opsLogIds;
    expect([grown.length, grown.includes(first)]).toEqual([3, false]);
    expect((await opsLog.get(first)).Text).toBe('SITREP entry no longer used.');
    const [again] = (await save('short again', '1')).opsLogIds;
    expect((await save('shorter', '1')).opsLogIds).toEqual([again]);
    const theirs = (await save('theirs', '2')).opsLogIds;
    expect(theirs).not.toContain(again);
    expect(await stores[1].load(event.id, '1')).toBe('theirs');
  });

  it('won’t bring back a SITREP deleted while someone had it open, and writes nothing to Beacon', async () => {
    const opsLog = memoryOpsLog();
    const store = storeFor({ opsLog });
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await store.save(event.id, meta, 'one', { was: '1', publish: true });
    await store.save(event.id, { ...meta, sitrepNumber: '2' }, 'two');
    await store.removeIssue(event.id, '2');
    let wrote = 0;
    opsLog.create = opsLog.update = async () => String(++wrote);
    await expect(store.save(event.id, { ...meta, sitrepNumber: '2' }, 'x', { was: '2' })).rejects.toThrow('There is no SITREP 2');
    expect(wrote).toBe(0);
  });

  it('still opens the SITREP when a save that changed its size is refused', async () => {
    const lambda = lambdaForTests();
    const opsLog = memoryOpsLog();
    const index = lambda.indexFor('1');
    let refuse = false;
    const real = index.saveIssue;
    index.saveIssue = (...args) => (refuse ? Promise.reject(new Error('demo')) : real(...args));
    const store = createSitrepStore({ index, opsLog });
    const text = noise(20000);
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, text, { memberId: '1' });
    refuse = true;
    await expect(store.save(event.id, meta, 'short', { was: '1', memberId: '1' })).rejects.toThrow('demo');
    expect(await store.load(event.id, '1')).toBe(text);
  });

  it('lists only the asked HQ’s events', async () => {
    const store = storeFor();
    await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    expect(await store.list({ type: 'cluster', id: '1', name: 'Demo' })).toEqual([]);
  });

  it('opens a SITREP too large for one entry, after a reload', async () => {
    const lambda = lambdaForTests();
    const opsLog = memoryOpsLog();
    const open = () => storeFor({ lambda, opsLog });
    const text = `Demo text. ${noise(20000)}`;
    await open().create({ hq, eventNumber: 'EV-1' }, meta, text);
    const [event] = await open().list(hq);
    const { issue, text: found } = await open().latest(event.id);
    expect(issue.opsLogIds.length).toBeGreaterThan(1);
    expect(found).toBe(text);
    expect(JSON.stringify([...lambda.backend.items])).not.toContain('Demo text');
  });

  it('lists no event whose Ops Log entries couldn’t be written', async () => {
    const opsLog = { ...memoryOpsLog(), create: async () => Promise.reject(new Error('demo')) };
    const store = storeFor({ opsLog });
    await expect(store.create({ hq, eventNumber: 'EV-1' }, meta, 'one')).rejects.toThrow('demo');
    expect(await store.list(hq)).toEqual([]);
  });
});
