// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { SitrepGeneratorPageVM } from './SitrepGeneratorPageVM.js';
import { documentHtml } from '../lib/document.js';

// Everything invented.
const file = (text) => ({ name: 'demo.sitrep.json', text: async () => text });
const warning = (n, action) => ({ title: `Demo ${n}`, level: 'Advice', action, url: `https://example.test/${n}` });
const red = (html) =>
  [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.sr-new')].map((el) => el.textContent);

async function saved() {
  let text = '';
  const vm = new SitrepGeneratorPageVM({ download: (_, content) => (text = content), now: new Date(2026, 9, 14, 9, 30) });
  Object.entries({ eventName: 'Demo Event', location: 'Demo City', eventNumber: 'EV-1', sitrepNumber: '3' }).forEach(
    ([key, value]) => vm.details[key](value),
  );
  vm.sections[0].blocks[0].html('<p>The demo creek is rising.</p>');
  vm.hazards([warning(1, 'Stay informed')]);
  vm.sections[0].blocks[1].include(true);
  vm.details.statsTo('2026-10-14T06:00'); // the period ended before the issue was dated
  vm.save();
  return text;
}

describe('Next Issue from previous file', () => {
  it('numbers the issue on, reports from the last one, and reddens only what is new', async () => {
    const vm = new SitrepGeneratorPageVM({ now: new Date(2026, 9, 15, 10, 0) });
    await vm.openFile(file(await saved()), { next: true });
    expect([vm.details.sitrepNumber(), vm.autoNumbered()]).toEqual(['4', 'Auto incremented from 3.']);
    expect(vm.fromCarried()).toBe('Automatically set to last end of reporting date for imported previous SITREP');
    expect(vm.sections[0].blocks[0].since()).toEqual({ before: '<p>The demo creek is rising.</p>', fresh: [] });
    expect([vm.details.statsFrom(), vm.details.statsTo()]).toEqual(['2026-10-14T06:00', '2026-10-15T10:00']);

    // Carried over unchanged: only the number, date and time and reporting period are red.
    const period = 'Reporting period: 0600hrs, 14/10/2026 to 1000hrs, 15/10/2026';
    expect(red(documentHtml(vm.report()))).toEqual(['1000hrs, 15/10/2026', '4', period]);

    vm.sections[0].blocks[0].html('<p>The demo creek is falling.</p>');
    vm.hazards([warning(1, 'Stay informed'), warning(2, 'Prepare Now')]);
    // Advice, the total beside its first row and Prepare Now moved; Stay informed did not.
    expect(red(documentHtml(vm.report())).slice(2, -1)).toEqual(['falling.', '2', '2', '1']);
  });

  it('turns the last issue’s red text black on the one after', async () => {
    let text = '';
    const fourth = new SitrepGeneratorPageVM({ download: (_, content) => (text = content) });
    await fourth.openFile(file(await saved()), { next: true });
    fourth.sections[0].blocks[0].html('<p>The demo creek is falling.</p>');
    fourth.hazards([warning(1, 'Stay informed'), warning(2, 'Prepare Now')]);
    expect(red(documentHtml(fourth.report()))).toContain('falling.');
    fourth.save();

    const fifth = new SitrepGeneratorPageVM({ now: new Date(2030, 0, 1, 8, 0) });
    await fifth.openFile(file(text), { next: true });
    // Only what's new in the fifth: its date, number and reporting period.
    expect(red(documentHtml(fifth.report()))).toEqual([
      '0800hrs, 01/01/2030',
      '5',
      expect.stringContaining('Reporting period:'),
    ]);
  });

  it('prints hand-coloured red and black as chosen, and starts the next issue all black', async () => {
    let text = '';
    const fourth = new SitrepGeneratorPageVM({ download: (_, content) => (text = content) });
    await fourth.openFile(file(await saved()), { next: true });
    fourth.sections[0].blocks[0].html(
      '<p>The <font color="#c00000">demo</font> creek is <font color="#000000">falling.</font></p>',
    );
    const html = documentHtml(fourth.report());
    expect(html).toContain('<font color="#c00000">demo</font>');
    expect(html).toContain('<font color="#000000">falling.</font>');
    fourth.save();

    const again = new SitrepGeneratorPageVM();
    await again.openFile(file(text));
    expect(again.sections[0].blocks[0].html()).toContain('<font color="#c00000">');

    const fifth = new SitrepGeneratorPageVM();
    await fifth.openFile(file(text), { next: true });
    expect(fifth.sections[0].blocks[0].html()).toBe('<p>The demo creek is falling.</p>');
  });

  it('keeps the previous issue in the saved file, and Load from File leaves the number alone', async () => {
    let text = '';
    const first = new SitrepGeneratorPageVM({ download: (_, content) => (text = content) });
    await first.openFile(file(await saved()), { next: true });
    first.save();
    const again = new SitrepGeneratorPageVM();
    await again.openFile(file(text));
    expect(again.details.sitrepNumber()).toBe('4');
    expect(again.previous().details.sitrepNumber).toBe('3');
    expect(again.autoNumbered()).toBe('Auto incremented from 3.');

    const plain = new SitrepGeneratorPageVM();
    await plain.openFile(file(await saved()));
    expect([plain.details.sitrepNumber(), plain.autoNumbered(), red(documentHtml(plain.report()))]).toEqual(['3', '', []]);
  });
});

describe('River levels and statistics from a previous file', () => {
  const issueWithRiver = async () => {
    let text = '';
    const vm = new SitrepGeneratorPageVM({ download: (_, content) => (text = content), now: new Date(2026, 9, 14, 9, 30) });
    vm.addRiver();
    const river = vm.rivers()[0];
    river.name('Demo River');
    river.gauges()[0].gauge('Demo Bridge');
    river.gauges()[0].level('2.6');
    vm.hqs.add({ Id: '7', Name: 'Demo City' });
    vm.save();
    return text;
  };

  it('keeps the rivers, ticks Include and reddens only the changed reading', async () => {
    const vm = new SitrepGeneratorPageVM({ now: new Date(2026, 9, 15, 10, 0) });
    await vm.openFile(file(await issueWithRiver()), { next: true });
    expect(vm.sections[0].blocks[1].include()).toBe(true);
    vm.rivers()[0].gauges()[0].level('3.1');
    const table = new DOMParser().parseFromString(documentHtml(vm.report()), 'text/html').querySelector('.sr-rivers');
    expect(table.textContent).toContain('Demo Bridge');
    expect([...table.querySelectorAll('.sr-new')].map((el) => el.textContent)).toEqual(['3.1']);
  });

  it('holds up the export until a river and its gauge are complete', () => {
    const vm = new SitrepGeneratorPageVM({});
    const warnings = vm.sections[0].blocks[1];
    vm.addRiver();
    const [river] = vm.rivers();
    expect([warnings.include(), !!warnings.problem()]).toEqual([true, true]);
    river.gauges()[0].remove(); // the only one stays
    expect(river.gauges()).toHaveLength(1);
    river.name('Demo River');
    Object.entries({ gauge: 'Demo Bridge', time: '2026-12-25T12:00', level: '2.6', state: 'steady' }).forEach(
      ([key, value]) => river.gauges()[0][key](value),
    );
    expect(warnings.problem()).toBe('');
  });

  it('asks Beacon once, for the reporting period as set', async () => {
    const asked = [];
    const client = { job: { search: async (unit, start, end) => (asked.push([start, end]), { results: [] }) } };
    const vm = new SitrepGeneratorPageVM({ drawChart: () => '', client, params: { host: 'h', userId: 'u' }, now: new Date(2026, 9, 15, 10, 0) });
    vm.setToken('t');
    await vm.openFile(file(await issueWithRiver()), { next: true });
    expect(asked).toEqual([[new Date(2026, 9, 14, 9, 30), new Date(2026, 9, 15, 10, 0)]]);
    // The same file again: the period hasn't moved, and it is still fetched afresh.
    await vm.openFile(file(await issueWithRiver()), { next: true });
    expect(asked).toHaveLength(2);
    expect(asked[1]).toEqual(asked[0]);
  });
});
