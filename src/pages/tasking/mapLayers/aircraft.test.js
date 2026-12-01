// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { aircraftEventLabel, aircraftHeading, aircraftRego, isHelicopter, leaderLength } from './aircraft.js';

describe('aircraftEventLabel', () => {
  it('names the tracker events', () => {
    expect(aircraftEventLabel('EVT_TAKEOFF')).toBe('Take-off');
    expect(aircraftEventLabel('EVT_ENGINEOFF')).toBe('Engine off');
  });

  it('spells out codes it does not know', () => {
    expect(aircraftEventLabel('EVT_PUMP_OFF')).toBe('Pump off');
  });

  it('has nothing for a routine position report or no event', () => {
    expect(aircraftEventLabel('EVT_STANDARD')).toBeNull();
    expect(aircraftEventLabel(undefined)).toBeNull();
  });
});

describe('isHelicopter', () => {
  it('goes by assetType', () => {
    expect(isHelicopter({ assetType: 'Helicopter' })).toBe(true);
    expect(isHelicopter({ assetType: 'Aircraft' })).toBe(false);
    expect(isHelicopter({})).toBe(false);
  });
});

describe('aircraftHeading', () => {
  it('is the track while moving with a fresh fix', () => {
    expect(aircraftHeading({ track: 135, speed: 210 }, false)).toBe(135);
  });

  it('is null when parked, drifting or stale', () => {
    expect(aircraftHeading({ track: 0, speed: 0 }, false)).toBeNull();
    expect(aircraftHeading({ track: 90, speed: 3 }, false)).toBeNull();
    expect(aircraftHeading({ track: 90, speed: 200 }, true)).toBeNull();
  });
});

describe('aircraftRego', () => {
  it('uses registration', () => {
    expect(aircraftRego({ registration: 'N131CG', label: 'B131 (N131CG)' })).toBe('N131CG');
  });

  it('falls back to a VH rego in the label', () => {
    expect(aircraftRego({ label: 'FB 295 VH FHS Example Helicopters' })).toBe('VH-FHS');
    expect(aircraftRego({ label: 'HT276 VH  NVS Example' })).toBe('VH-NVS');
  });

  it('is empty when there is none', () => {
    expect(aircraftRego({ label: 'Fire Spotter 265' })).toBe('');
  });
});

describe('leaderLength', () => {
  it('grows with speed, within limits', () => {
    expect(leaderLength(0)).toBe(12);
    expect(leaderLength(210)).toBe(26);
    expect(leaderLength(5000)).toBe(40);
    expect(leaderLength(undefined)).toBe(12);
  });
});
