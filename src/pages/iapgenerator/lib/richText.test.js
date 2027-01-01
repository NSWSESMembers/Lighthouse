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

describe('{hq}', () => {
  it('calls a location a Unit unless its name already says what it is', () => {
    const named = (location) => fillLocation('the {hq} Incident Controller', location);
    expect(named('Parramatta')).toBe('the Parramatta Unit Incident Controller');
    expect(named('Sydney Western Zone')).toBe('the Sydney Western Zone Incident Controller');
    expect(named('')).toBe('the SES Incident Controller');
  });
});

describe('links in rich text', () => {
  it('keeps web links, opening in a new tab, and nothing else about them', () => {
    expect(sanitise('<a href="https://example.test/a" onclick="x()" style="x">A</a>')).toBe(
      '<a href="https://example.test/a" target="_blank" rel="noopener noreferrer">A</a>',
    );
    expect(sanitise('<a href="javascript:alert(1)">B</a> <a>C</a>')).toBe('B C');
  });
});
