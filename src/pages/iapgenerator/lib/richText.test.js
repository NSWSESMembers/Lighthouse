// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { fillLocation, sanitise } from './richText.js';

describe('sanitise', () => {
  it('keeps basic formatting', () => {
    expect(sanitise('<p><b>A</b> <i>b</i></p><ul><li>c</li></ul>')).toBe('<p><b>A</b> <i>b</i></p><ul><li>c</li></ul>');
  });

  it('drops other elements and every attribute', () => {
    expect(sanitise('<b onclick="x()">A</b><img src=x onerror=alert(1)><a href="javascript:x()">B</a>')).toBe(
      '<b>A</b>B',
    );
    expect(sanitise('<script>x()</script><style>p{}</style>')).toBe('');
  });
});

describe('fillLocation', () => {
  it('escapes the location', () => {
    expect(fillLocation('In {location}.', '<Demo>')).toBe('In &#60;Demo&#62;.');
  });
});
