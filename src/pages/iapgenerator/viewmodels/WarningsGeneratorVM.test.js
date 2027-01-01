// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { withLinks } from './WarningsGeneratorVM.js';

const link = (heading, n) => ({ heading, url: `https://example.test/${n}`, text: `Warning ${n}` });

describe('inserting warning links', () => {
  it('adds to the list already under a heading, after what was typed', () => {
    const first = withLinks('<p>Typed.</p>', [link('HazardsNearMe', 1), link('Bureau of Meteorology', 2)]);
    const again = withLinks(first, [link('HazardsNearMe', 3), link('HazardsNearMe', 1)]);
    expect(again.match(/HazardsNearMe/g)).toHaveLength(1);
    expect(again).toMatch(/^<p>Typed\.<\/p><p><b>HazardsNearMe.*Warning 1.*Warning 3.*Bureau of Meteorology.*Warning 2/);
    expect(again.match(/Warning 1</g)).toHaveLength(1);
  });
});
