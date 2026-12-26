import { describe, expect, it } from 'vitest';
import { readRivers, riverHtml, riverRows, riversIncomplete, timeText, writtenRivers } from './rivers.js';

const gauge = (over) => ({ gauge: 'Demo Bridge', time: '1200 Sat 25/12', level: '2.6', state: 'steady', ...over });
const river = (gauges, name = 'Demo River') => ({ name, gauges });

describe('river levels', () => {
  it('drops blank gauges and unused rivers', () => {
    const blank = { gauge: '', time: ' ', level: '', state: '' };
    expect(writtenRivers([river([gauge(), blank]), river([blank], '')])).toEqual([river([gauge()])]);
    expect(riverHtml([river([blank], '')])).toBe('');
  });

  it('writes a picked time the table’s way and wants every field', () => {
    expect(timeText('2026-12-25T12:00')).toBe('1200 Fri 25/12');
    expect(timeText('noon')).toBe('noon');
    expect(riversIncomplete([river([gauge()])])).toBe(false);
    expect(riversIncomplete([river([gauge({ state: ' ' })])])).toBe(true);
    expect(riversIncomplete([river([])])).toBe(true);
    expect(riversIncomplete([river([gauge()], '')])).toBe(true);
    expect(riversIncomplete([])).toBe(false);
  });

  it('flags nothing without a previous SITREP, and only changes with one', () => {
    const now = [river([gauge({ level: '3.1' })])];
    expect(riverRows(now)[0].gauges[0].map((c) => c.isNew)).toEqual([false, false, false, false]);
    const rows = riverRows(now, [river([gauge()])]);
    expect(rows[0].name.isNew).toBe(false);
    expect(rows[0].gauges[0].map((c) => c.isNew)).toEqual([false, false, true, false]);
  });

  it('flags a new river whole, escapes text and reads loose files', () => {
    const rows = riverRows([river([gauge()], 'Other River')], [river([gauge()])]);
    expect(rows[0].name.isNew).toBe(true);
    expect(rows[0].gauges[0].every((c) => c.isNew)).toBe(true);
    expect(riverHtml([river([gauge({ gauge: '<b>' })])])).not.toContain('<b>');
    expect(readRivers(undefined)).toEqual([]);
    expect(readRivers([{ name: 'A', gauges: [{ level: 2 }] }])[0].gauges[0]).toEqual({ gauge: '', time: '', level: '2', state: '' });
  });
});
