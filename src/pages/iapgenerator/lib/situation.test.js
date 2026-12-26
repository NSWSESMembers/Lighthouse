import { describe, it, expect } from 'vitest';
import { statsSentences, topTypes, weatherSentence } from './situation.js';

describe('weatherSentence', () => {
  it('names the event type and location', () => {
    expect(weatherSentence({ type: 'Severe Thunderstorm', location: 'Demo City' })).toBe(
      'A Severe Thunderstorm is impacting the Demo City area, resulting in an increase in operational activity.',
    );
    expect(weatherSentence({ type: 'Severe Weather', location: 'Demo City', timing: 'forecast' })).toBe(
      'The Bureau of Meteorology forecasts that a Severe Weather event will impact the Demo City area. ' +
        'This has the potential to increase operational activity.',
    );
    expect(weatherSentence({ type: 'Severe Thunderstorm', location: 'Demo City', timing: 'impacted' })).toBe(
      'A Severe Thunderstorm has impacted the Demo City area, resulting in an increase in operational activity.',
    );
  });
});

describe('topTypes', () => {
  it('takes the three most common', () => {
    expect(topTypes({ Storm: 9, Support: 3, 'Flood Misc': 5, RCR: 1, New: 40 })).toEqual([
      ['Storm', 9],
      ['Flood Misc', 5],
      ['Support', 3],
    ]);
  });

  it('gives flood rescues third place when they would miss out', () => {
    expect(topTypes({ Storm: 9, Support: 3, 'Flood Misc': 5, FR: 1 }).map(([n]) => n)).toEqual([
      'Storm',
      'Flood Misc',
      'FR',
    ]);
  });
});

describe('statsSentences', () => {
  const args = { startDate: '2026-10-15', startTime: '06:00', location: 'Demo City' };

  it('writes the numbers', () => {
    expect(statsSentences({ ...args, stats: { total: 8, counts: { Storm: 5, FR: 1, 'Flood Misc': 2 } } })).toBe(
      'Since 06:00 on 15th October, 8 incidents have been received in the Demo City area. ' +
        'This includes 5 storm incidents, 2 flood miscellaneous incidents and 1 flood rescue.',
    );
  });

  it('names a lone type in the first sentence', () => {
    expect(statsSentences({ ...args, stats: { total: 5, counts: { Storm: 5 } } })).toBe(
      'Since 06:00 on 15th October, 5 storm incidents have been received in the Demo City area.',
    );
    expect(statsSentences({ ...args, stats: { total: 1, counts: { FR: 1 } } })).toBe(
      'Since 06:00 on 15th October, 1 flood rescue has been received in the Demo City area.',
    );
  });

  it('keeps the total when some incidents are of no listed type', () => {
    expect(statsSentences({ ...args, stats: { total: 7, counts: { Storm: 5 } } })).toContain(
      '7 incidents have been received in the Demo City area. This includes 5 storm incidents.',
    );
  });

  it('says so when there are none', () => {
    expect(statsSentences({ ...args, stats: { total: 0, counts: {} } })).toBe(
      'Since 06:00 on 15th October, no incidents have been received in the Demo City area.',
    );
  });
});
