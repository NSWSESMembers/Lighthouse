import { describe, it, expect } from 'vitest';
import {
    DEFAULT_TEAM_ROW_THRESHOLDS as D, setTeamRowThreshold, teamRowClass, validTeamRowThresholds,
} from './teamRowColour.js';

describe('teamRowClass', () => {
    it.each([[0, 'white'], [1, 'green'], [2, 'green'], [3, 'yellow'], [4, 'red'], [9, 'red']])(
        'defaults: %i -> %s', (n, c) => expect(teamRowClass(n)).toBe(`row-team-${c}`));
    it.each([[1, 'white'], [2, 'green'], [5, 'yellow'], [7, 'yellow'], [8, 'red']])(
        'custom: %i -> %s', (n, c) => expect(teamRowClass(n, { green: 2, yellow: 5, red: 8 })).toBe(`row-team-${c}`));
});

describe('setTeamRowThreshold', () => {
    it.each([
        ['red', '6', { green: 1, yellow: 3, red: 6 }],
        ['green', 5, { green: 5, yellow: 6, red: 7 }],
        ['red', 2, { green: 1, yellow: 2, red: 3 }],
        ['yellow', 4, { green: 1, yellow: 4, red: 5 }],
        ['green', 0, { green: 1, yellow: 3, red: 4 }],
        ['green', 99, { green: 18, yellow: 19, red: 20 }],
        ['red', '', D],
        ['red', 'abc', D],
    ])('%s to %s', (colour, value, expected) => {
        const out = setTeamRowThreshold(D, colour, value);
        expect(out).toEqual(expected);
        expect(validTeamRowThresholds(out)).toBe(true);
    });
});

describe('validTeamRowThresholds', () => {
    it.each([
        [undefined], [null], [{ green: 1, yellow: 3 }], [{ green: '1', yellow: 3, red: 4 }],
        [{ green: 0, yellow: 3, red: 4 }], [{ green: 3, yellow: 3, red: 4 }], [{ green: 1, yellow: 3, red: 21 }],
    ])('rejects %o', (t) => expect(validTeamRowThresholds(t)).toBe(false));
});
