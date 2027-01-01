// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { fetchHazardWatchWarnings, hazardWatchMessage, parseHazardWatch } from './hazardWatch.js';
import { BOM_WARNINGS_URL, bomTitle, fetchBomWarnings, parseBomWarnings } from './bom.js';

// Every warning invented.
const feature = (level, title, id) => ({
  properties: {
    'hw_AustralianWarningSystem:WarningLevel': level,
    hw_title: title,
    hw_event: 'Riverine Flood',
    hw_id: `https://hazardwatch.gov.au//alert/${id}`,
  },
});
const rss = `<rss version="2.0"><channel><title>Feed</title>
  <item><title>26/14:57 EDT Minor Flood Warning for the Demo River</title><link>http://reg.bom.gov.au/demo.shtml</link></item>
  <item><title>26/15:03 AEST
      Cancellation of Severe Weather Warning
      for Demo District.</title><link>http://reg.bom.gov.au/demo2.shtml</link></item>
</channel></rss>`;

describe('HazardWatch warnings', () => {
  it('uses the live feed for live Beacon only', () => {
    expect(hazardWatchMessage('https://apibeacon.ses.nsw.gov.au/')).toBe('hazard-watch');
    expect(hazardWatchMessage('https://apitrainbeacon.ses.nsw.gov.au')).toBe('hazard-watch-training');
  });

  it('lists the most severe first, on one line each', async () => {
    const sendMessage = vi.fn(async () => ({
      features: [feature('Advice', 'Demo Town\n   flooding', 'a'), feature('Emergency Warning', 'Demo Flat', 'b')],
    }));
    const warnings = await fetchHazardWatchWarnings({ apiHost: '', sendMessage });
    expect(warnings.map((w) => w.title)).toEqual(['Demo Flat', 'Demo Town flooding']);
    expect(warnings[0].url).toBe('https://hazardwatch.gov.au/alert/b');
  });

  it('fails when the background script couldn’t get the feed', () => {
    expect(() => parseHazardWatch({ error: 'Request failed' })).toThrow();
  });
});

describe('Bureau warnings', () => {
  it('drops the issue time from a title', () => {
    expect(bomTitle('26/14:57 EDT Minor Flood Warning for the Demo River')).toBe('Minor Flood Warning for the Demo River');
    expect(parseBomWarnings(rss)).toEqual([
      { title: 'Minor Flood Warning for the Demo River', url: 'https://reg.bom.gov.au/demo.shtml' },
      { title: 'Cancellation of Severe Weather Warning for Demo District.', url: 'https://reg.bom.gov.au/demo2.shtml' },
    ]);
  });

  it('asks for the NSW feed, and fails on a refusal or another page', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, text: async () => rss }));
    expect(await fetchBomWarnings({ fetchImpl })).toHaveLength(2);
    expect(fetchImpl.mock.calls[0][0]).toBe(BOM_WARNINGS_URL);
    await expect(fetchBomWarnings({ fetchImpl: async () => ({ ok: false, status: 403 }) })).rejects.toThrow('403');
    expect(() => parseBomWarnings('<html></html>')).toThrow();
  });
});
