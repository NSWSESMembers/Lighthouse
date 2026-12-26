// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { richParagraphs } from './docx.js';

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
