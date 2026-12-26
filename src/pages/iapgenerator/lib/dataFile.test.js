// @vitest-environment jsdom
/*
  Guards Save draft / Load from file. If one of these fails after adding
  something to the page, save and load it (and see that older files still
  load) rather than loosening the test.
*/
import { describe, it, expect } from 'vitest';
import ko from 'knockout';
import { IapGeneratorPageVM } from '../viewmodels/IapGeneratorPageVM.js';
import { dataFileText, readDataFile } from './dataFile.js';
import { findTemplate } from './templates.js';

const storm = () => {
  const vm = new IapGeneratorPageVM();
  vm.templateCards[0].choose();
  return vm;
};
const fileOf = (vm) => dataFileText({ ...vm.plan(), templateId: 'storm' });
const blocksOf = (vm) => vm.sections.flatMap((s) => s.blocks());
/** The names of an object's settable observables. */
const settable = (object) =>
  Object.keys(object).filter((key) => ko.isWriteableObservable(object[key]));

describe('the data file', () => {
  it('knows whether each setting on the page is saved', () => {
    // Saved through details, sections, objectives, settings and templateId; the rest is
    // only the state of the screen. A new observable belongs in one or other.
    const saved = ['objectives', 'settings', 'templateId'];
    const screenOnly = [
      'step', 'chosenId', 'pendingId', 'tried', 'savedText', 'token', 'generator', 'previewMode', 'exported',
      'exporting', 'exportTried', 'presetsOpen', 'warnings',
    ];
    expect(settable(storm()).sort()).toEqual([...saved, ...screenOnly].sort());
  });

  it('brings back everything set on every block', async () => {
    const vm = storm();
    Object.entries(vm.details).forEach(([key, value]) => value(`x-${key}`));
    vm.sections[0].addBlock();
    blocksOf(vm).forEach((block, i) => {
      settable(block)
        .filter((key) => key !== 'focus')
        .forEach((key) => {
          // Lists of rows: fill every column of a row.
          if (Array.isArray(block[key]())) {
            if (!block[key]().length) block[key].add();
            settable(block[key]()[0]).forEach((column) => block[key]()[0][column](`${key}-${column}-${i}`));
          } else if (key === 'include') block.include(i % 2 === 0);
          else if (key === 'genericLinks') block.genericLinks(true);
          else block[key](`${key}-${i}`);
        });
    });

    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => fileOf(vm) });
    expect(again.plan()).toEqual(vm.plan());
  });

  it('brings back the template’s settings', async () => {
    const template = findTemplate('storm');
    template.settings.push(
      { key: 'area', label: 'Area', type: 'text', value: '' },
      { key: 'flag', label: 'Flag', type: 'checkbox', value: false },
    );
    try {
      const vm = storm();
      vm.settings()[0].value('North');
      vm.settings()[1].value(true);
      const again = new IapGeneratorPageVM();
      await again.openFile({ name: 'a.iap.json', text: async () => fileOf(vm) });
      expect(again.plan().settings).toEqual({ area: 'North', flag: true });
    } finally {
      template.settings.length = 0;
    }
  });

  it('renames a block saved under its old title, and gives it the links tick', () => {
    const old = JSON.parse(fileOf(storm()));
    const warnings = old.sections[0][3];
    warnings.title = 'Warnings Current';
    delete warnings.genericLinks;

    const read = readDataFile(JSON.stringify(old));
    expect(read.sections[0][3].title).toBe('Current Warnings');
    expect(read.sections[0][3].genericLinks).toBe(false);
  });

  it('joins the settings wording an earlier file kept apart back onto its block', () => {
    const old = JSON.parse(fileOf(storm()));
    Object.assign(old.sections[4][1], { html: '<p>Mine.</p>', extra: '<p>Theirs.</p>', wording: 'Command' });

    const [, command] = readDataFile(JSON.stringify(old)).sections[4];
    expect(command.html).toBe('<p>Mine.</p><p>Theirs.</p>');
    expect(command).not.toHaveProperty('extra');
  });

  it('gives an older file’s blocks what the template has gained since', () => {
    const old = JSON.parse(fileOf(storm()));
    const [situation, , , , command] = old.sections;
    delete command[0].personnel;
    delete situation[0].generator;
    command[0].html = 'My own wording';

    const read = readDataFile(JSON.stringify(old));
    expect(read.sections[4][0].personnel).toEqual([{ role: 'Incident Controller', name: '', phone: '' }]);
    expect(read.sections[4][0].html).toBe('My own wording');
    expect(read.sections[0][0].generator).toBe('situation');
  });
});
