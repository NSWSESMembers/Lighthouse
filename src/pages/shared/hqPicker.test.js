import { describe, it, expect, vi, afterEach } from 'vitest';
import { hqPicker } from './hqPicker.js';

// Every value invented.
const zone = { Id: 1, Name: 'Demo Zone', EntityTypeId: 2, HeadquartersStatusTypeId: 1 };
const unit = { Id: 2, Name: 'Demo Unit', EntityTypeId: 1, HeadquartersStatusTypeId: 1 };

describe('hqPicker', () => {
  afterEach(() => vi.useRealTimers());

  it('searches as it is typed and adds several headquarters, each once', async () => {
    vi.useFakeTimers();
    const search = vi.fn(async () => [zone, unit, { Id: 3, Name: 'Demo Council' }]);
    const picker = hqPicker({ search });
    picker.query('demo');
    await vi.runAllTimersAsync();
    expect(picker.results().map((r) => r.name)).toEqual(['Demo Zone', 'Demo Unit']);
    picker.results()[0].choose();
    picker.results()[1].choose();
    picker.results()[1].choose();
    expect(picker.selected().map((hq) => [hq.name, hq.isZone()])).toEqual([['Demo Zone', true], ['Demo Unit', false]]);
    expect(picker.results()[0].added()).toBe(true);
    picker.selected()[0].remove();
    expect(picker.count()).toBe(1);
  });

  it('adds the headquarters under a zone, keeping the zone', async () => {
    const children = vi.fn(async () => [unit, { Id: 4, Name: 'Demo Two', EntityTypeId: 1 }]);
    const picker = hqPicker({ children });
    picker.add(unit);
    picker.add(zone);
    await picker.selected()[1].expand();
    expect(children).toHaveBeenCalledWith('1');
    expect(picker.selected().map((hq) => hq.name)).toEqual(['Demo Unit', 'Demo Zone', 'Demo Two']);
  });

  it('says when a zone’s headquarters couldn’t be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const picker = hqPicker({ children: async () => Promise.reject(new Error('no')) });
    picker.add(zone);
    await picker.selected()[0].expand();
    expect(picker.error()).toContain('Demo Zone');
    vi.restoreAllMocks();
  });
});
