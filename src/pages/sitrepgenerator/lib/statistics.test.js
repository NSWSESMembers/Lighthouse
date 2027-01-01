import { describe, it, expect } from 'vitest';
import { CHARTS, breakdown } from './statistics.js';

const chart = (key) => CHARTS.find((c) => c.key === key);
// Every incident invented.
const facts = [
  { stormDamage: 'Tree', hazardTags: ['Powerlines', 'Asbestos'] },
  { stormDamage: 'N/A', hazardTags: ['Powerlines'] },
  { stormDamage: 'Tree', hazardTags: [] },
];

describe('SITREP statistics', () => {
  it('counts storm damage by incident', () => {
    const { total, noun, rows } = breakdown(facts, chart('stormDamage'));
    expect([total, noun, rows.map((r) => [r.name, r.count])]).toEqual([3, 'incidents', [['Tree', 2], ['N/A', 1]]]);
  });

  it('counts hazard tags, one for each tag an incident carries', () => {
    const { total, noun, rows } = breakdown(facts, chart('hazardTags'));
    expect([total, noun, rows.map((r) => [r.name, r.count, r.percent])]).toEqual([
      3, 'tags', [['Powerlines', 2, '67%'], ['Asbestos', 1, '33%']],
    ]);
  });
});
