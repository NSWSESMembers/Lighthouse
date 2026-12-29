import { describe, it, expect } from 'vitest';
import { createSitrepStore } from './sitrepStore.js';
import { createTestIndex } from './testIndex.js';
import { memoryOpsLog } from './opsLogEntries.js';

// Everything invented.
const hq = { type: 'unit', id: '1', name: 'Demo Unit' };
const meta = { sitrepNumber: '1', date: '2026-10-15', preparedName: 'Sample Name', eventName: 'Sample Name Storm' };

describe('SITREP store', () => {
  it('keeps no names or report text in the index', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'Sample Name said');
    const index = JSON.stringify([await store.list(hq), await store.issues(event.id)]);
    expect(index).not.toContain('Sample Name');
  });

  it('keeps a published SITREP published when it is edited', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await store.save(event.id, meta, 'two', { publish: true });
    expect(await store.save(event.id, meta, 'three')).toMatchObject({ status: 'published' });
    expect(await store.load(event.id, '1')).toBe('three');
    await expect(store.save(event.id, meta, 'x', { was: null })).rejects.toThrow('already exists');
  });

  it('removes one issue, and the event with its last', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await store.save(event.id, meta, 'one', { publish: true });
    await store.save(event.id, { ...meta, sitrepNumber: '2' }, 'two');
    await store.removeIssue(event.id, '2');
    expect((await store.issues(event.id)).map((i) => i.sitrepNumber)).toEqual(['1']);
    await store.removeIssue(event.id, '1');
    expect(await store.list(hq)).toEqual([]);
  });

  it('allows one draft per event', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    await expect(store.save(event.id, { ...meta, sitrepNumber: '2' }, 'two', { was: null })).rejects.toThrow('still a draft');
  });

  it('only lets the latest checkout save', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one', { memberId: '1' });
    const first = await store.checkout(event.id, '1', '1');
    const second = await store.checkout(event.id, '1', '2');
    await expect(store.save(event.id, meta, 'x', { checkoutId: first, memberId: '1' })).rejects.toThrow('2 has taken over');
    await store.release(event.id, '1', second);
    // Still stale once they've finished: it would undo their work.
    await expect(store.save(event.id, meta, 'x', { checkoutId: first })).rejects.toThrow('taken over');
  });

  it('edits the author’s Ops Log entries, adding and dropping them, and writes new ones for someone else', async () => {
    const store = createSitrepStore();
    const event = await store.create({ hq, eventNumber: 'EV-1' }, meta, 'short', { memberId: '1' });
    const save = (text, memberId) => store.save(event.id, meta, text, { memberId });
    const [first] = (await store.issues(event.id))[0].opsLogIds;
    const grown = (await save('x'.repeat(20000), '1')).opsLogIds;
    expect([grown.length, grown[0]]).toEqual([3, first]);
    expect((await save('short again', '1')).opsLogIds).toEqual([first]);
    const theirs = (await save('theirs', '2')).opsLogIds;
    expect(theirs).not.toContain(first);
    expect(await store.load(event.id, '1')).toBe('theirs');
  });

  it('lists only the asked HQ’s events', async () => {
    const store = createSitrepStore();
    await store.create({ hq, eventNumber: 'EV-1' }, meta, 'one');
    expect(await store.list({ type: 'cluster', id: '1', name: 'Demo' })).toEqual([]);
  });

  it('opens a SITREP too large for one entry, after a reload', async () => {
    const items = new Map();
    const storage = { getItem: (k) => items.get(k) ?? null, setItem: (k, v) => items.set(k, v) };
    const opsLog = memoryOpsLog();
    const open = () => createSitrepStore({ opsLog, index: createTestIndex({ storage }) });
    const text = 'Demo text. '.repeat(3000);
    await open().create({ hq, eventNumber: 'EV-1' }, meta, text);
    const [event] = await open().list(hq);
    const { issue, text: found } = await open().latest(event.id);
    expect(issue.opsLogIds.length).toBeGreaterThan(1);
    expect(found).toBe(text);
    expect([...items.values()].join()).not.toContain('Demo text');
  });

  it('lists no event whose Ops Log entries couldn’t be written', async () => {
    const opsLog = { ...memoryOpsLog(), create: async () => Promise.reject(new Error('demo')) };
    const store = createSitrepStore({ opsLog, wait: async () => {} });
    await expect(store.create({ hq, eventNumber: 'EV-1' }, meta, 'one')).rejects.toThrow('demo');
    expect(await store.list(hq)).toEqual([]);
  });
});
