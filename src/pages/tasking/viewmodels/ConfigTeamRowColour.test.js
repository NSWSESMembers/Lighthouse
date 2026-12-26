// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { ConfigVM } from './Config.js';
import { taskingConfigKey } from '../utils/taskingConfigStorage.js';

const KEY = taskingConfigKey('train');
const makeConfig = () => new ConfigVM({}, {
    beaconEnvironment: 'train',
    entity: () => Promise.resolve(null),
    entitiesChildren: () => Promise.resolve([]),
    entitiesSearch: () => Promise.resolve([]),
    fetchAllSectors: () => {},
});

beforeEach(() => localStorage.clear());

describe('Config: team row colour thresholds', () => {
    it('saves a change straight away and restores it', () => {
        const c = makeConfig();
        expect(c.teamRowThresholds()).toEqual({ green: 1, yellow: 3, red: 4 });
        c.teamRowRedFrom('6');
        expect(JSON.parse(localStorage.getItem(KEY)).teamRowThresholds).toEqual({ green: 1, yellow: 3, red: 6 });
        expect(makeConfig().teamRowRedFrom()).toBe(6);
    });

    it('ignores a bad saved value', () => {
        makeConfig().save();
        const cfg = JSON.parse(localStorage.getItem(KEY));
        localStorage.setItem(KEY, JSON.stringify({ ...cfg, teamRowThresholds: { green: 5, yellow: 2, red: 1 } }));
        expect(makeConfig().teamRowThresholds()).toEqual({ green: 1, yellow: 3, red: 4 });
    });

    it('resets to the defaults', () => {
        const c = makeConfig();
        c.teamRowGreenFrom(5);
        c.resetTeamRowThresholds();
        expect(c.teamRowThresholds()).toEqual({ green: 1, yellow: 3, red: 4 });
    });
});
