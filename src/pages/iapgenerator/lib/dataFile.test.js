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
    // Saved through details, sections, objectives and templateId; the rest is
    // only the state of the screen. A new observable belongs in one or other.
    const saved = ['objectives', 'templateId'];
    const screenOnly = [
      'step', 'chosenId', 'pendingId', 'tried', 'savedText', 'token', 'generator', 'previewMode', 'exported',
      'exporting',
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
            settable(block[key]()[0]).forEach((column) => block[key]()[0][column](`${key}-${column}-${i}`));
          } else if (key === 'include') block.include(i % 2 === 0);
          else block[key](`${key}-${i}`);
        });
    });

    const again = new IapGeneratorPageVM();
    await again.openFile({ name: 'a.iap.json', text: async () => fileOf(vm) });
    expect(again.plan()).toEqual(vm.plan());
  });

  it('gives an older file’s blocks what the template has gained since', () => {
    const old = JSON.parse(fileOf(storm()));
    const [situation, , , , command] = old.sections;
    delete command[0].personnel;
    delete situation[0].generator;
    command[0].html = 'My own wording';

    const read = readDataFile(JSON.stringify(old));
    expect(read.sections[4][0].personnel).toEqual([{ role: '', name: '', phone: '' }]);
    expect(read.sections[4][0].html).toBe('My own wording');
    expect(read.sections[0][0].generator).toBe('situation');
  });
});
