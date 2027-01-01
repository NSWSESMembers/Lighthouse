// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { markNew, newRanges } from './changes.js';

const red = (html) =>
  [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.sr-new')].map((el) => el.textContent);

describe('what is new since the previous SITREP', () => {
  it('leaves unchanged text black, wherever it has moved to', () => {
    expect(red(markNew('<p>One demo line.</p><p>Another.</p>', '<p>Another.</p><p>One demo line.</p>'))).toEqual([]);
  });

  it('reddens only the changed words of an edited line, and all of a new one', () => {
    const out = markNew(
      '<p>Demo river is at 2.1 metres and rising.</p>',
      '<p>Demo river is at 3.4 metres and falling slowly.</p><p>The road is closed.</p>',
    );
    expect(red(out)).toEqual(['3.4', 'falling slowly.', 'The road is closed.']);
  });

  it('reddens a new warning link, not the ones already listed', () => {
    const item = (name) => `<li><a href="https://example.test/${name}">Flood Warning for ${name}</a></li>`;
    const out = markNew(`<ul>${item('Alpha')}</ul>`, `<ul>${item('Alpha')}${item('Bravo')}</ul>`);
    expect(red(out)).toEqual(['Flood Warning for Bravo']);
  });

  it('finds the same words in a box without changing it', () => {
    const box = document.createElement('div');
    box.innerHTML = '<p>Demo creek is <b>falling</b> slowly.</p><p>New demo line.</p>';
    const html = box.innerHTML;
    const found = newRanges('<p>Demo creek is rising.</p>', box).map(String);
    expect(found).toEqual(['falling', 'slowly.', 'New demo line.']);
    expect(box.innerHTML).toBe(html);
  });

  it('reddens a generated line even when it says the same', () => {
    const line = '<ul><li>2 active SES IMT Personnel</li></ul>';
    expect(red(markNew(line, line, ['2 active SES IMT Personnel']))).toEqual(['2 active SES IMT Personnel']);
  });
});
