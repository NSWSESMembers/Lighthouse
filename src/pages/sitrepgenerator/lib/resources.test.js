// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { resourceLines, withResourceLines } from './resources.js';
import { SitrepGeneratorPageVM } from '../viewmodels/SitrepGeneratorPageVM.js';

// Every team invented.
const team = (type, ...people) => ({ TeamType: { Name: type }, Members: people.map((Id) => ({ Person: { Id } })) });
const teams = [team('Field', 1, 2), team('Field', 2, 3), team('Operations', 4), team('Operations', 4, 5), team('Aviation', 9)];

describe('SES Resources fetch', () => {
  it('totals the field teams and members, counting people once', () => {
    expect(resourceLines(teams)).toEqual(['2 active SES Field Teams with 3 members.']);
    expect(resourceLines(teams, 7)[0]).toBe(
      '2 active SES Field Teams with 3 members (total of 7 SES members were active in the field during the reporting period).',
    );
    expect(resourceLines([], 1)).toEqual([
      '0 active SES Field Teams with 0 members (total of 1 SES member was active in the field during the reporting period).',
    ]);
  });

  it('writes nothing with no field members', () => {
    expect(resourceLines([team('Field', 1), team('Operations')])).toEqual(['1 active SES Field Team with 1 member.']);
    expect(resourceLines([team('Field')])).toEqual([]);
  });

  it('bullets the lines, replacing those fetched before and keeping what was typed', () => {
    const once = withResourceLines('<p>Demo note.</p>', resourceLines(teams));
    expect(withResourceLines(once, resourceLines([], 4))).toBe(
      `<ul><li>${resourceLines([], 4)[0]}</li></ul><p>Demo note.</p>`,
    );
    expect(withResourceLines(once, [])).toBe('<p>Demo note.</p>');
    expect(withResourceLines('', [])).toBe('');
    // the wording an older file holds
    expect(withResourceLines('<ul><li>5 active SES Field Teams (9 members).</li></ul>', [])).toBe('');
  });

  it('asks Beacon for the activated teams of every included headquarters', async () => {
    const search = vi.fn(async () => ({ results: teams }));
    const csv = 'Parent HQ,HQ,Member Code,External/Internal,Incident Type/NIT Type\nDemo Zone,Demo Unit,90001,Internal,Storm\n';
    const report = vi.fn(async () => ({ ok: true, text: async () => csv }));
    const vm = new SitrepGeneratorPageVM({
      params: { host: 'h', userId: '1', source: 'https://beacon.example' }, client: { team: { search } }, fetch: report,
    });
    vm.hqs.add({ Id: 1, Name: 'Demo Unit' });
    vm.hqs.add({ Id: 2, Name: 'Other Unit' });
    await vm.setToken('t');
    await vm.fetchResources();
    expect(vm.fetchNotice()).toBe(true);
    const [units, , , ctx] = search.mock.calls[0];
    expect([units, ctx.statusTypes]).toEqual([[{ Id: '1' }, { Id: '2' }], [3]]);
    const resources = vm.sections[2].blocks[0];
    expect(resources.html()).toContain('2 active SES Field Teams with 3 members (total of 1 SES member was');
    expect(resources.problem()).toBe('');

    const [url, request] = report.mock.calls[0];
    expect([url, request.credentials, JSON.parse(request.body).EntityIds]).toEqual(
      ['https://beacon.example/Reports/MemberActivity', 'include', [1, 2]],
    );

    // without the report, the teams are still written
    report.mockResolvedValueOnce({ ok: false, status: 500 });
    await vm.fetchResources();
    expect(vm.resourcesError()).toContain('Member Activity report');
    expect(resources.html()).toContain('2 active SES Field Teams with 3 members.');

    search.mockRejectedValueOnce(new Error('demo'));
    await vm.fetchResources();
    expect(vm.resourcesError()).toBe('Couldn’t get the teams from Beacon.');
    expect(resources.html()).toContain('2 active SES Field Teams');
  });
});
