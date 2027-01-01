// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { richParagraphs, strategyParts } from './docx.js';

describe('richParagraphs', () => {
  it('keeps the indent level of nested lists, as the editor writes them', () => {
    const out = richParagraphs('<ul><li>a</li><ul><li>b</li></ul><li>c</li></ul>');
    expect(out.map((p) => [p.runs[0].text, p.list.level])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 0],
    ]);
  });
});

describe('strategyParts', () => {
  it('keeps sub-points apart from the strategy’s sentence', () => {
    const { runs, subs } = strategyParts(richParagraphs('Resourcing.<ol><li>Teams</li><li>Police</li></ol>'));
    expect(runs.map((r) => r.text)).toEqual(['Resourcing.']);
    expect(subs.map((p) => [p.list.type, p.list.level, p.runs[0].text])).toEqual([
      ['OL', 0, 'Teams'],
      ['OL', 0, 'Police'],
    ]);
  });
});
