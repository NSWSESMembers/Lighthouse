import { describe, it, expect, vi } from 'vitest';
import ko from 'knockout';
import { TeamTimeline } from './TeamTimeline.js';

const team = (id, callsign) => ({ id: () => id, callsign: () => callsign });
const row = (Name, TimeStamp, TimeLogged = TimeStamp) => ({ Name, TimeStamp, TimeLogged });
const parent = (fetchHistoryForTeam) => ({ fetchHistoryForTeam, relativeUpdateTick30s: ko.observable(0) });
const names = (vm) => vm.timelineBuckets().map((b) => b.history.map((h) => h.name()));

describe('TeamTimeline', () => {
  it('lists newest first, grouped by minute', async () => {
    const vm = new TeamTimeline(parent(async () => [
      row('activated', '2026-10-15T09:56:05'),
      row('tasked', '2026-10-15T09:57:10'),
      row('member added', '2026-10-15T09:56:20'),
      row('no stamp', null, '2026-10-15T09:00:00'),
    ]));

    await vm.openForTeam(team(1, 'DEM01'));

    expect(vm.callsign()).toBe('DEM01');
    expect(names(vm)).toEqual([['tasked'], ['member added', 'activated'], ['no stamp']]);
    expect(vm.showEmpty()).toBe(false);
  });

  it('says when there is no history', async () => {
    const vm = new TeamTimeline(parent(async () => []));
    await vm.openForTeam(team(1, 'DEM01'));
    expect(vm.showEmpty()).toBe(true);
  });

  it('drops a late reply for a team that is no longer open', async () => {
    const replies = {};
    const vm = new TeamTimeline(parent((id) => new Promise((resolve) => { replies[id] = resolve; })));

    const first = vm.openForTeam(team(1, 'DEM01'));
    const second = vm.openForTeam(team(2, 'DEM02'));
    replies[2]([row('second team', '2026-10-15T10:00:00')]);
    await second;
    replies[1]([row('first team', '2026-10-15T11:00:00')]);
    await first;

    expect(names(vm)).toEqual([['second team']]);
    expect(vm.loading()).toBe(false);
  });

  it('shows a failed load, but keeps the list when a background refresh fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetch = vi.fn().mockRejectedValueOnce(new Error('401'));
    const vm = new TeamTimeline(parent(fetch));

    await vm.openForTeam(team(1, 'DEM01'));
    expect(vm.failed()).toBe(true);
    expect(vm.showEmpty()).toBe(false);

    fetch.mockResolvedValueOnce([row('activated', '2026-10-15T09:00:00')]).mockRejectedValueOnce(new Error('offline'));
    await vm.openForTeam(team(1, 'DEM01'));
    await vm.refresh({ silent: true });
    expect(vm.failed()).toBe(false);
    expect(names(vm)).toEqual([['activated']]);
  });
});
