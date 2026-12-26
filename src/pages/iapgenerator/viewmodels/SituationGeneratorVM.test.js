// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { IapGeneratorPageVM } from './IapGeneratorPageVM.js';

// Every value invented.
const params = { host: 'https://beacon.test', userId: '17', hqIds: ['9001'] };
const report = [
  { Name: 'New', Count: 2 },
  { Name: 'Complete', Count: 4 },
  { Name: 'Storm', Count: 5 },
  { Name: 'FR', Count: 1 },
];
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup(summary = vi.fn(async () => report)) {
  const vm = new IapGeneratorPageVM({ params, client: { job: { summary } }, now: new Date('2026-10-15T09:30:00') });
  vm.details.location('Demo City');
  vm.details.number('EV-0001');
  vm.templateCards[0].choose();
  vm.details.type('Severe Thunderstorm');
  const block = vm.sections[0].blocks()[0];
  return { vm, summary, block };
}

describe('Situation generator', () => {
  it('is offered on the Storm template only', () => {
    const { vm, block } = setup();
    expect(block.generator).toBe('situation');
    vm.blankCard.choose();
    expect(vm.sections[0].blocks()[0].generator).toBeNull();
  });

  it('counts the HQ’s incidents for the last 24 hours and inserts the wording', async () => {
    const { vm, summary, block } = setup();
    vm.openGenerator(block);
    expect(vm.generator().waiting()).toBe(true);
    vm.setToken('tok');
    await flush();
    const [unit, start, , ctx] = summary.mock.calls[0];
    expect(unit).toEqual([{ Id: '9001' }]);
    expect(start).toEqual(new Date('2026-10-14T09:30:00'));
    expect(ctx.token).toBe('tok');

    vm.generator().insert();
    expect(vm.generator()).toBeNull();
    expect(block.html()).toBe(
      'A Severe Thunderstorm is impacting the Demo City area, resulting in an increase in operational activity. ' +
        'Since 09:30 on 14th October, 6 incidents have been received in the Demo City area. ' +
        'This includes 5 storm incidents and 1 flood rescue.',
    );
  });

  it('leaves the numbers out of a forecast unless ticked', async () => {
    const { vm, block } = setup();
    vm.setToken('tok');
    vm.openGenerator(block);
    await flush();
    const generator = vm.generator();
    generator.timing('forecast');
    await flush();
    expect(generator.includeStats()).toBe(false);
    expect(generator.text()).not.toContain('Since');
    generator.includeStats(true);
    expect(generator.text()).toContain('6 incidents have been received');
    generator.timing('impacting');
    await flush();
    expect(generator.includeStats()).toBe(true);
  });

  it('does not choose an event type for the Storm template', () => {
    const vm = new IapGeneratorPageVM();
    vm.templateCards[0].choose();
    expect(vm.details.type()).toBeFalsy();
  });

  it('reports a failed load and keeps the weather sentence', async () => {
    const { vm, block } = setup(vi.fn(async () => Promise.reject(Object.assign(new Error('x'), { status: 401 }))));
    vm.setToken('tok');
    vm.openGenerator(block);
    await flush();
    expect(vm.generator().error()).toContain('401');
    expect(vm.generator().text()).not.toContain('Since');
  });
});
