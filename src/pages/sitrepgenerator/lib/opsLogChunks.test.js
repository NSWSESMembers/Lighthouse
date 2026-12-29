import { describe, it, expect } from 'vitest';
import { OPS_LOG_MAX_CHARS, mergeFromOpsLog, splitForOpsLog } from './opsLogChunks.js';

// Everything invented. A large record, with spaces and pairs on the joins.
const large = 'Sample text 🌧 '.repeat(2500);

describe('SITREPs across Ops Log entries', () => {
  it('splits a large one into parts within 8,000 characters and merges them back', () => {
    const parts = splitForOpsLog(large, 'save-1');
    expect(OPS_LOG_MAX_CHARS).toBe(8000);
    expect(parts.length).toBeGreaterThan(3);
    parts.forEach((part) => expect(part.length).toBeLessThanOrEqual(8000));
    expect(mergeFromOpsLog(parts)).toBe(large);
    expect(mergeFromOpsLog([...parts].reverse())).toBe(large);
    // As a textarea may hand them back.
    expect(mergeFromOpsLog(parts.map((part) => part.replace('\n', '\r\n')))).toBe(large);
  });

  it('fits a small one in one entry', () => {
    expect(splitForOpsLog('{}', 'save-1')).toEqual(['SITREP-PART save-1 1/1\n|{}|']);
  });

  it('never cuts a pair of characters in two', () => {
    splitForOpsLog('🌧'.repeat(100), 's', 50).forEach((part) => expect(part).not.toMatch(/\p{Surrogate}/u));
  });

  it('refuses to open part of one, or a mix of saves', () => {
    const parts = splitForOpsLog(large, 'save-1');
    const other = splitForOpsLog(large, 'save-2');
    expect(() => mergeFromOpsLog(parts.slice(1))).toThrow('missing or repeated');
    expect(() => mergeFromOpsLog([...parts.slice(1), parts[1]])).toThrow('missing or repeated');
    expect(() => mergeFromOpsLog([other[0], ...parts.slice(1)])).toThrow('different saves');
    expect(() => mergeFromOpsLog([parts[0].slice(0, -10), ...parts.slice(1)])).toThrow('cut off');
    expect(() => mergeFromOpsLog([])).toThrow('no Ops Log entries');
  });
});
