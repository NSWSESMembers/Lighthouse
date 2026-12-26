// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import { hazardHtml, hazardSummary } from './warnings.js';
import { buildDocx } from './docx.js';
import { SitrepGeneratorPageVM } from '../viewmodels/SitrepGeneratorPageVM.js';
import ko from 'knockout';
import { linkedWarnings, syncLinks, warningsDialog } from '../viewmodels/warningsDialog.js';

// Every warning invented.
const warning = (level, action, n = 1) => ({
  title: `Demo ${n}`,
  level,
  action,
  url: `https://hazardwatch.gov.au/alert/${n}`,
});
const warnings = [
  warning('Advice', 'Stay informed', 1),
  warning('Advice', 'stay informed', 2),
  warning('Watch and Act', 'Demo new action', 3),
  warning('Emergency Warning', 'Move to higher ground', 4),
];

describe('HazardsNearMe table', () => {
  it('counts each level and call to action, adding a row for one it doesn’t know', () => {
    const { total, levels } = hazardSummary(warnings);
    expect([total, ...levels.map((l) => l.count)]).toEqual([4, 2, 1, 1]);
    const counted = levels.flatMap((l) => l.actions.filter((a) => a.count).map((a) => `${a.name} ${a.count}`));
    expect(counted).toEqual(['Stay informed 2', 'Demo new action 1', 'Move to Higher Ground 1']);
    expect(hazardHtml(warnings)).toContain('Active Warnings');
  });

  it('goes into the Word file with its triangles', async () => {
    const report = {
      details: {},
      sections: ['Situation', 'b', 'c', 'd', 'e', 'f', 'g'].map((name, i) => ({
        name,
        blocks: i ? [] : [{ title: 'Current Warnings', html: '', bom: '', hazards: warnings }],
      })),
    };
    const zip = await JSZip.loadAsync(await buildDocx(fs.readFileSync('static/templates/sitrep/sitrep.docx'), report));
    const body = await zip.file('word/document.xml').async('string');
    expect(new DOMParser().parseFromString(body, 'application/xml').getElementsByTagName('parsererror')).toHaveLength(0);
    expect(body.match(/r:embed="rIdWarn-/g)).toHaveLength(3);
    expect(body).toContain('NSW SES Warnings');
    expect(body).toContain('Demo new action');
    expect(zip.file('word/media/emergency.png')).toBeTruthy();
  });
});

describe('Fetch windows', () => {
  it('counts the ticked HazardsNearMe warnings into the table', async () => {
    const feed = {
      features: [1, 2].map((n) => ({
        properties: {
          hw_title: `Demo ${n}`,
          'hw_AustralianWarningSystem:WarningLevel': 'Advice',
          'hw_AustralianWarningSystem:CallToAction': 'Stay informed',
          hw_id: `https://hazardwatch.gov.au/alert/${n}`,
        },
      })),
    };
    const vm = new SitrepGeneratorPageVM({ sendMessage: vi.fn(async () => feed) });
    vm.fetchHazards();
    await vm.dialog().fetched;
    vm.dialog().feed.items()[0].selected(true);
    vm.dialog().insert();
    expect(vm.dialog()).toBeNull();
    expect(vm.hazards()).toEqual([warning('Advice', 'Stay informed', 1)]);

    vm.fetchHazards();
    await vm.dialog().fetched;
    expect(vm.dialog().feed.items().map((w) => w.selected())).toEqual([true, false]);
  });

  it('lists the Bureau’s warnings as links, once each', () => {
    const link = { title: 'Demo <warning>', url: 'https://www.bom.gov.au/demo' };
    const once = syncLinks('<p>Demo.</p>', [link]);
    expect(once).toBe('<p>Demo.</p><ul><li><a href="https://www.bom.gov.au/demo">Demo &lt;warning&gt;</a></li></ul>');
    expect(syncLinks(once, [link])).toBe(once);
  });
});

describe('fetching again', () => {
  const at = (n) => `https://www.bom.gov.au/products/${n}.shtml`;
  const item = (url, title) => `<li><a href="${url}">${title}</a></li>`;

  it('takes the current title, drops the unticked and keeps what was typed', () => {
    const before = `<p>Demo.</p><ul>${item(at('A'), 'Minor Demo Warning')}${item(at('B'), 'Other Demo Warning')}</ul>`;
    expect(linkedWarnings(before)).toEqual([at('A'), at('B')]);
    const after = syncLinks(before, [{ url: at('A'), title: 'Major Demo Warning' }]);
    expect(after).toBe(`<p>Demo.</p><ul>${item(at('A'), 'Major Demo Warning')}</ul>`);
    expect(syncLinks(after, [])).toBe('<p>Demo.</p>');
  });

  it('ticks by address, whatever the title now says, and again after Refresh', async () => {
    const items = ko.observableArray([]);
    let round = 0;
    const feed = {
      items,
      fetch: async () => {
        round++;
        items([{ url: at('A'), title: `Title ${round}`, selected: ko.observable(false) }]);
      },
    };
    const dialog = warningsDialog({ feed, chosen: [at('A')], insert: () => {}, close: () => {} });
    await dialog.fetched;
    expect(items()[0].selected()).toBe(true);
    items()[0].selected(false);
    await feed.fetch();
    expect(items()[0].selected()).toBe(false);
    items()[0].selected(true);
    await feed.fetch();
    expect(items()[0].selected()).toBe(true);
  });
});
