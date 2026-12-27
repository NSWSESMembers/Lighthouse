// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import ko from 'knockout';
import { taskingHintGroups } from './taskingHintGroups.js';

const NOW = new Date('2026-10-15T10:00:00').getTime();

const tasking = (callsign, status, time) => ({
    currentStatus: ko.observable(status),
    currentStatusTime: ko.observable(time),
    team: callsign ? { callsign: ko.observable(callsign) } : null,
});

describe('taskingHintGroups', () => {
    it('orders headings by tasking progress, unknown statuses last', () => {
        const groups = taskingHintGroups([
            tasking('A', 'Mystery', null),
            tasking('B', 'Untasked', null),
            tasking('C', 'CalledOff', null),
            tasking('D', 'Complete', null),
            tasking('E', 'Offsite', null),
            tasking('F', 'Onsite', null),
            tasking('G', 'Enroute', null),
            tasking('H', 'Tasked', null),
        ], NOW);
        expect(groups.map(g => g.label)).toEqual(
            ['Tasked', 'En route', 'On site', 'Off site', 'Complete', 'Called off', 'Untasked', 'Mystery']);
        expect(groups[0].colorClass).toBe('bg-primary text-white');
    });

    it('lists the longest-standing team first, with its age', () => {
        const [group] = taskingHintGroups([
            tasking('NEW', 'Enroute', '2026-10-15T09:56:00'),
            tasking('NOTIME', 'Enroute', null),
            tasking('OLD', 'Enroute', '2026-10-15T07:55:00'),
        ], NOW);
        expect(group.rows).toEqual([
            { callsign: 'OLD', ago: '2h 5m ago' },
            { callsign: 'NEW', ago: '4m ago' },
            { callsign: 'NOTIME', ago: '-' },
        ]);
    });

    it('copes with a tasking whose team has not resolved', () => {
        const [group] = taskingHintGroups([tasking(null, 'Tasked', null)], NOW);
        expect(group.rows[0].callsign).toBe('Unknown team');
    });

    it('returns nothing for no taskings', () => {
        expect(taskingHintGroups([], NOW)).toEqual([]);
    });
});
