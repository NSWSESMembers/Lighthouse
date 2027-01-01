import { describe, it, expect } from 'vitest';
import { OPS_LOG_MAX_CHARS, mergeFromOpsLog, splitForOpsLog } from './opsLogChunks.js';

// Everything invented. Random, so that it stays large once compressed.
const noise = (length) => {
  let seed = 1;
  return Array.from({ length }, () => String.fromCharCode(33 + ((seed = (seed * 48271) % 2147483647) % 94))).join('');
};
const large = `Sample text 🌧 ${noise(30000)}`;

describe('SITREPs across Ops Log entries', () => {
  it('splits a large one into parts within 8,000 characters and merges them back', async () => {
    const parts = await splitForOpsLog(large, 'save-1');
    expect(OPS_LOG_MAX_CHARS).toBe(8000);
    expect(parts.length).toBeGreaterThan(3);
    parts.forEach((part) => expect(part.length).toBeLessThanOrEqual(8000));
    expect(await mergeFromOpsLog(parts)).toBe(large);
    expect(await mergeFromOpsLog([...parts].reverse())).toBe(large);
    // As a textarea may hand them back.
    expect(await mergeFromOpsLog(parts.map((part) => part.replace('\n', '\r\n')))).toBe(large);
  });

  it('compresses, so that repetitive text takes far less room', async () => {
    const repetitive = 'Sample text 🌧 '.repeat(2500);
    const parts = await splitForOpsLog(repetitive, 'save-1');
    expect(parts).toHaveLength(1);
    expect(parts[0]).toMatch(/^SITREP-GZ save-1 1\/1\n\|[A-Za-z0-9+/=]+\|$/);
    expect(await mergeFromOpsLog(parts)).toBe(repetitive);
  });

  it('refuses to open part of one, a mix of saves or a changed one', async () => {
    const parts = await splitForOpsLog(large, 'save-1');
    const other = await splitForOpsLog(large, 'save-2');
    await expect(mergeFromOpsLog(parts.slice(1))).rejects.toThrow('missing or repeated');
    await expect(mergeFromOpsLog([...parts.slice(1), parts[1]])).rejects.toThrow('missing or repeated');
    await expect(mergeFromOpsLog([other[0], ...parts.slice(1)])).rejects.toThrow('different saves');
    await expect(mergeFromOpsLog([parts[0].slice(0, -10), ...parts.slice(1)])).rejects.toThrow('cut off');
    await expect(mergeFromOpsLog(['SITREP-GZ s 1/1\n|not gzip|'])).rejects.toThrow('changed or damaged');
    await expect(mergeFromOpsLog([])).rejects.toThrow('no Ops Log entries');
  });
});
