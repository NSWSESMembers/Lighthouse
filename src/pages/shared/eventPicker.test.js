import { describe, it, expect, vi, afterEach } from 'vitest';
import ko from 'knockout';
import { eventPicker } from './eventPicker.js';

// Every value invented.
describe('eventPicker', () => {
  afterEach(() => vi.useRealTimers());

  const make = (search, recent = async () => []) => {
    const value = ko.observable('');
    const choose = vi.fn();
    return { value, choose, picker: eventPicker({ search, recent, value, choose }) };
  };

  it('keeps what is typed, searches after a pause and hands over the chosen event', async () => {
    vi.useFakeTimers();
    const search = vi.fn(async () => [{ Id: 1, Identifier: '9/0001', Name: 'Demo Storm' }]);
    const { value, choose, picker } = make(search);
    picker.query('9/');
    expect(value()).toBe('9/');
    await vi.advanceTimersByTimeAsync(300);
    expect(search).toHaveBeenCalledWith('9/');
    expect(picker.results().map((r) => r.label)).toEqual(['9/0001 — Demo Storm']);
    picker.onKeydown(null, { key: 'ArrowDown' });
    picker.onKeydown(null, { key: 'Enter' });
    expect(choose).toHaveBeenCalledWith({ number: '9/0001', name: 'Demo Storm' });
    expect(picker.results()).toEqual([]);
  });

  it('keeps a number of the user’s own on Enter and on leaving the box', async () => {
    vi.useFakeTimers();
    const search = async () => [{ Id: 1, Identifier: '9/0001', Name: 'Demo Storm' }];
    const { value, choose, picker } = make(search);
    picker.query('not-real');
    await vi.advanceTimersByTimeAsync(300);
    picker.onKeydown(null, { key: 'Enter' });
    expect(picker.results()).toEqual([]);
    picker.onBlur();
    expect(value()).toBe('not-real');
    expect(choose).not.toHaveBeenCalled();
  });

  it('lists the newest events on a click, and again once the box is cleared', async () => {
    const recent = vi.fn(async () => [{ Id: 2, Identifier: '9/0002', Name: 'Demo Flood' }]);
    const { picker } = make(async () => [], recent);
    picker.open();
    await Promise.resolve();
    expect(picker.results().map((r) => r.label)).toEqual(['9/0002 — Demo Flood']);
    picker.open();
    expect(recent).toHaveBeenCalledTimes(1);
    picker.query('z');
    picker.query('');
    await Promise.resolve();
    expect(picker.results()).toHaveLength(1);
  });

  it('says when nothing is found, and when Beacon can’t be searched', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const search = vi.fn().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('500'));
    const { picker } = make(search);
    picker.query('zz');
    await vi.advanceTimersByTimeAsync(300);
    expect(picker.message()).toContain('No event found');
    picker.query('zzz');
    await vi.advanceTimersByTimeAsync(300);
    expect(picker.message()).toContain('Couldn’t search Beacon');
  });
});
