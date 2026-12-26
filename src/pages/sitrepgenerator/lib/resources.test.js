// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { resourceLines, withResourceLines } from './resources.js';
import { SitrepGeneratorPageVM } from '../viewmodels/SitrepGeneratorPageVM.js';

// Every team invented.
const team = (type, ...people) => ({ TeamType: { Name: type }, Members: people.map((Id) => ({ Person: { Id } })) });
const teams = [team('Field', 1, 2), team('Field', 2, 3), team('Operations', 4), team('Operations', 4, 5), team('Aviation', 9)];

describe('SES Resources fetch', () => {
  it('totals the field teams and members, and the IMT personnel, counting people once', () => {
    expect(resourceLines(teams)).toEqual(['2 active SES Field Teams (3 members).', '2 active SES IMT Personnel.']);
  });

  it('writes nothing for a kind with no active members', () => {
    expect(resourceLines([team('Field', 1), team('Operations')])).toEqual(['1 active SES Field Team (1 member).']);
    expect(resourceLines([team('Field')])).toEqual([]);
  });

  it('bullets the lines, replacing those fetched before and keeping what was typed', () => {
    const once = withResourceLines('<p>Demo note.</p>', resourceLines(teams));
    expect(withResourceLines(once, ['5 active SES Field Teams (9 members).'])).toBe(
      '<ul><li>5 active SES Field Teams (9 members).</li></ul><p>Demo note.</p>',
    );
    expect(withResourceLines(once, [])).toBe('<p>Demo note.</p>');
    expect(withResourceLines('', [])).toBe('');
  });

  it('asks Beacon for the activated teams of every included headquarters', async () => {
    const search = vi.fn(async () => ({ results: teams }));
    const vm = new SitrepGeneratorPageVM({ params: { host: 'h', userId: '1' }, client: { team: { search } } });
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    vm.hqs.add({ Id: 2, Name: 'Other Unit' });
    await vm.setToken('t');
    await vm.fetchResources();
    const [units, , , ctx] = search.mock.calls[0];
    expect([units, ctx.statusTypes]).toEqual([[{ Id: '1' }, { Id: '2' }], [3]]);
    const resources = vm.sections[2].blocks[0];
    expect(resources.html()).toContain('2 active SES Field Teams (3 members).');
    expect(resources.problem()).toBe('');

    search.mockRejectedValueOnce(new Error('demo'));
    await vm.fetchResources();
    expect(vm.resourcesError()).toBe('Couldn’t get the teams from Beacon.');
    expect(resources.html()).toContain('2 active SES Field Teams');
  });
});
