import { describe, it, expect } from 'vitest';
import { pickHeadquarters } from './pickHeadquarters.js';

// A code search also returns units whose names start with the code.
const results = [
  { Id: 1, Entity: { Id: 1, Code: 'XYZ', Name: 'Abcdale-Example' } },
  { Id: 2, Entity: { Id: 2, Code: 'ABC', Name: 'Exampleton' } },
];

describe('pickHeadquarters', () => {
  it('picks the exact code match over an earlier name match', () => {
    expect(pickHeadquarters(results, 'ABC').Id).toBe(2);
    expect(pickHeadquarters(results, ' abc ').Id).toBe(2);
  });

  it('picks the exact name match for a name search', () => {
    expect(pickHeadquarters(results, 'exampleton').Id).toBe(2);
  });

  it('prefers a code match to a name match', () => {
    const clash = [{ Id: 3, Entity: { Code: 'QQQ', Name: 'ABC' } }, ...results];
    expect(pickHeadquarters(clash, 'ABC').Id).toBe(2);
  });

  it('falls back to the first result when nothing matches exactly', () => {
    expect(pickHeadquarters(results, 'Abcdale').Id).toBe(1);
  });

  it('returns null when there are no results', () => {
    expect(pickHeadquarters([], 'ABC')).toBeNull();
    expect(pickHeadquarters(undefined, 'ABC')).toBeNull();
  });
});
