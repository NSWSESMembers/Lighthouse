import { describe, it, expect } from 'vitest';
import { countFieldMembers, parseCsv } from './memberActivity.js';

// Every name and number invented.
const HEADER = 'Parent HQ,HQ,Member Code,External/Internal,Completion Notes,Incident Type/NIT Type';
const row = (hq, code, type, origin = 'Internal', parent = 'Demo Zone') => `${parent},${hq},${code},${origin},"Note, with ""quotes""\nand a second line",${type}`;
const csv = (...rows) => `\uFEFF${[HEADER, ...rows].join('\r\n')}\r\n`;

describe('Member Activity report', () => {
  it('reads quoted commas, quotes and line breaks', () => {
    expect(parseCsv('a,"b, ""c""\nd",\r\n')).toEqual([['a', 'b, "c"\nd', '']]);
  });

  it('counts each SES member of the included HQs once, for storm, flood and rescue work', () => {
    const report = csv(
      row('Demo Unit', '90001', 'Storm'),
      row('Demo Unit', '90001', 'Flood Misc'),
      row('Demo Unit', '90002', 'Riverine Flood'),
      row('Demo Unit', '90003', 'Road Crash Rescue'),
      row('Demo Unit', '90004', 'Training'),
      row('Demo Unit', '90005', 'Storm', 'External'),
      row('Other Unit', '90006', 'Storm'),
    );
    expect(countFieldMembers(report, ['demo unit'])).toBe(3);
  });

  it('matches a zone by Parent HQ', () => {
    expect(countFieldMembers(csv(row('Demo Unit', '90001', 'Storm'), row('Other Unit', '90002', 'Storm')), ['Demo Zone'])).toBe(2);
  });

  it('counts none for an empty report', () => {
    expect(countFieldMembers(csv(), ['Demo Unit'])).toBe(0);
  });

  it('refuses a sign-in page, and a report naming none of the HQs', () => {
    expect(() => countFieldMembers('<!DOCTYPE html><title>Sign in</title>', ['Demo Unit'])).toThrow('Not the Member Activity report');
    expect(() => countFieldMembers(csv(row('Other Unit', '90001', 'Storm')), ['Demo'])).toThrow('No report rows');
  });
});
