import { describe, it, expect } from 'vitest';
import moment from 'moment';
import { radioLogTime } from './radioLogTime.js';

const now = new Date(2026, 11, 27, 10, 21, 30);

describe('radioLogTime', () => {
  it('returns the field time in local time with its offset', () => {
    const { timeLogged } = radioLogTime('27/12/2026 09:00', now);
    expect(timeLogged).toBe(moment(new Date(2026, 11, 27, 9, 0)).format());
    expect(timeLogged).toMatch(/^2026-12-27T09:00:00[+-]\d{2}:\d{2}$/);
  });

  it('accepts the current minute', () => {
    expect(radioLogTime('27/12/2026 10:21', now).timeLogged).toBeDefined();
  });

  it.each(['', '  ', undefined, '27/12/2026', '31/02/2026 09:00', '27/12/2026 25:00', '2026-12-27 09:00'])(
    'rejects %j',
    (text) => expect(radioLogTime(text, now).error).toMatch(/DD\/MM\/YYYY/),
  );

  it('rejects a future time', () => {
    expect(radioLogTime('27/12/2026 10:22', now).error).toMatch(/future/);
  });
});
