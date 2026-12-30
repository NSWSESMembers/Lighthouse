import { describe, it, expect, vi } from 'vitest';
import { beaconOpsLog, entryPayload, memoryOpsLog, retireEntries, writeEntries } from './opsLogEntries.js';

// Everything invented.
const entry = { entityId: '1', subject: 'SITREP 1 - EV-1', timeLogged: '2026-10-15T00:00:00.000Z' };
const wait = async () => {};
const texts = async (opsLog, ids) => Promise.all(ids.map(async (id) => (await opsLog.get(id)).Text));

describe('SITREP Ops Log entries', () => {
  it('tags every entry 5, and names the entry only when editing', () => {
    expect(entryPayload({ ...entry, text: 'x' })).not.toHaveProperty('EntryId');
    expect(entryPayload({ ...entry, text: 'x', entryId: '9' })).toMatchObject({ EntryId: '9', EntityId: '1', TagIds: [5] });
  });

  it('edits own entries when there are as many as parts, keeping when they were logged', async () => {
    const opsLog = memoryOpsLog();
    const own = await writeEntries({ opsLog, parts: ['a', 'b'], own: [], entry, wait });
    const later = { ...entry, timeLogged: '2026-10-16T00:00:00.000Z' };
    expect(await writeEntries({ opsLog, parts: ['c', 'd'], own, entry: later, wait })).toEqual(own);
    expect(await texts(opsLog, own)).toEqual(['c', 'd']);
    expect((await opsLog.get(own[0])).TimeLogged).toBe(entry.timeLogged);
  });

  it('leaves listed entries alone when the number of parts changes, until they are retired', async () => {
    const opsLog = memoryOpsLog();
    const own = await writeEntries({ opsLog, parts: ['a', 'b'], own: [], entry, wait });
    for (const parts of [['c'], ['c', 'd', 'e']]) {
      const ids = await writeEntries({ opsLog, parts, own, entry, wait });
      expect(ids.some((id) => own.includes(id))).toBe(false);
      expect(await texts(opsLog, own)).toEqual(['a', 'b']);
    }
    await retireEntries({ opsLog, ids: own, entry, wait });
    expect(await texts(opsLog, own)).toEqual(['SITREP entry no longer used.', 'SITREP entry no longer used.']);
  });

  it('takes the new entry’s id however Beacon gives it', async () => {
    const create = vi.fn().mockResolvedValueOnce({ Id: 7 }).mockResolvedValueOnce('8').mockResolvedValueOnce(null);
    const opsLog = beaconOpsLog(() => ({ create }), () => ({}));
    expect([await opsLog.create({}), await opsLog.create({})]).toEqual(['7', '8']);
    await expect(opsLog.create({})).rejects.toThrow('which Ops Log entry');
  });

  it('retries a failed edit', async () => {
    const opsLog = memoryOpsLog();
    const own = await writeEntries({ opsLog, parts: ['a'], own: [], entry, wait });
    const update = vi.spyOn(opsLog, 'update').mockRejectedValueOnce(new Error('demo'));
    expect(await writeEntries({ opsLog, parts: ['b'], own, entry, wait })).toEqual(own);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('writes every part to new entries once an edit keeps failing', async () => {
    const opsLog = memoryOpsLog();
    const own = await writeEntries({ opsLog, parts: ['a', 'b'], own: [], entry, wait });
    const real = opsLog.update;
    const update = vi.fn(async (id, payload) => {
      if (id === own[1]) throw new Error('demo');
      return real(id, payload);
    });
    opsLog.update = update;
    const ids = await writeEntries({ opsLog, parts: ['c', 'd'], own, entry, wait });
    expect(update.mock.calls.filter(([id]) => id === own[1])).toHaveLength(3);
    expect(ids.some((id) => own.includes(id))).toBe(false);
    expect(await texts(opsLog, ids)).toEqual(['c', 'd']);
  });

  it('fails when new entries can’t be written either', async () => {
    const opsLog = { ...memoryOpsLog(), create: vi.fn(async () => Promise.reject(new Error('demo'))) };
    await expect(writeEntries({ opsLog, parts: ['a'], own: [], entry, wait })).rejects.toThrow('demo');
    expect(opsLog.create).toHaveBeenCalledTimes(3);
  });
});
