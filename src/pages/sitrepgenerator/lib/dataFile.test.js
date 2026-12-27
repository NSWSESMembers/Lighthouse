// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { SitrepGeneratorPageVM } from '../viewmodels/SitrepGeneratorPageVM.js';
import { readDataFile } from './dataFile.js';
import { sanitise } from '../../iapgenerator/lib/richText.js';

// Every value invented.
describe('SITREP data file', () => {
  const fill = (vm) => {
    Object.entries(vm.details).forEach(([key, o]) => o(key === 'noFurther' ? true : `demo ${key}`));
    vm.hqs.add({ Id: 1, Name: 'Demo Zone', EntityTypeId: 2 });
    vm.charts[0].ticked(false);
    // Links are stored as the sanitiser leaves them.
    vm.bom(sanitise('<ul><li><a href="https://www.bom.gov.au/demo">Demo warning</a></li></ul>'));
    vm.hazards([{ title: 'Demo', level: 'Advice', action: 'Stay informed', url: 'https://hazardwatch.gov.au/a' }]);
    vm.sections.flatMap((s) => s.blocks).forEach((b) => b.html(`<p>${b.title}</p>`));
    vm.sections[1].blocks[1].include(false);
    vm.sections[2].addBlock();
    vm.sections[2].added()[0].heading('Demo heading');
    vm.sections[2].added()[0].html('<p>Demo own.</p>');
  };

  it('brings back everything the user can set', async () => {
    let saved;
    const first = new SitrepGeneratorPageVM({ download: (name, content) => (saved = content) });
    fill(first);
    first.save();

    const second = new SitrepGeneratorPageVM({ hqName: 'Other HQ', now: new Date('2026-01-01T00:00:00') });
    await second.openFile({ name: 'demo.sitrep.json', text: async () => saved });
    expect(second.report()).toEqual(first.report());
    expect(second.bom()).toContain('Demo warning');
    expect(second.hazards()).toHaveLength(1);
    expect(second.sections[1].blocks[1].include()).toBe(false);
    expect(second.sections[2].added()[0].heading()).toBe('Demo heading');
    expect(second.charts.map((c) => c.ticked())).toEqual([false, true, false, false, false, false]);
    expect(second.unsaved()).toBe(false);
  });

  it('sanitises rich text and refuses other files', () => {
    const file = JSON.stringify({
      app: 'lighthouse-sitrep',
      version: 1,
      details: {},
      hqs: [],
      fields: { Execution: '<p onclick="x()">Demo<script>x()</script></p>' },
    });
    expect(readDataFile(file).fields.Execution).not.toMatch(/onclick|script/);
    expect(readDataFile('{"app":"lighthouse-iap"}')).toBeNull();
    expect(readDataFile('nonsense')).toBeNull();
  });

  it('brings a field saved under its old title across', () => {
    const old = JSON.stringify({
      app: 'lighthouse-sitrep',
      version: 1,
      details: {},
      hqs: [],
      fields: { 'Supporting Agencies': '<p>Demo agency.</p>' },
      include: { 'Supporting Agencies': true },
    });
    const read = readDataFile(old);
    const title = 'Supporting Agency resource info / other misc resourcing info';
    expect([read.fields[title], read.include[title]]).toEqual(['<p>Demo agency.</p>', true]);
  });
});
