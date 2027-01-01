import { describe, it, expect } from 'vitest';
import { eventNumberProblem, hiddenEventNumber, shownEventNumber } from './eventNumber.js';
import { EVENT_NUMBER } from '../../../../lambda/sitrep-v2/validate.mjs';

describe('event numbers', () => {
  it('takes a blank one or Integer/Integer, and nothing else', () => {
    ['', '26/2627', '156/2627', ' 26/2627 '].forEach((n) => expect([n, eventNumberProblem(n)]).toEqual([n, '']));
    ['EV-1', '26-2627', '26/', '/2627', '26/26/27', 'Sample Name', `${'1'.repeat(30)}/27`].forEach((n) =>
      expect([n, eventNumberProblem(n) === '']).toEqual([n, false]),
    );
  });

  it('makes up numbers the Lambda takes, different each time, and never shows them', () => {
    const [a, b] = [hiddenEventNumber(), hiddenEventNumber()];
    expect(a).not.toBe(b);
    expect([EVENT_NUMBER.test(a), shownEventNumber(a)]).toEqual([true, '']);
    expect(shownEventNumber('26/2627')).toBe('26/2627');
  });
});
