// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ko from 'knockout';
import moment from 'moment';
import { findAssetsByCallsign, findTasking, SpotlightSearchVM } from './spotlightSearch.js';
import { Tasking } from '../models/Tasking.js';
import { showAlert } from './windowAlert.js';

vi.mock('./windowAlert.js', () => ({ showAlert: vi.fn() }));

const asset = (name, { radioId = '', satelliteId = '' } = {}) => ({
    name: ko.observable(name),
    radioId: ko.observable(radioId),
    satelliteId: ko.observable(satelliteId),
});

const names = (list) => list.map((a) => a.name());

describe('findAssetsByCallsign', () => {
    const assets = [asset('DEM12'), asset('XDEM1'), asset('DEM1'), asset('BOAT3', { radioId: 9900123, satelliteId: '0-990077' })];

    it('matches callsigns containing the query, ignoring case and spaces, starts-with first', () => {
        expect(names(findAssetsByCallsign(assets, 'dem1'))).toEqual(['DEM1', 'DEM12', 'XDEM1']);
        expect(names(findAssetsByCallsign(assets, 'DEM 12'))).toEqual(['DEM12']);
    });

    it('matches PSN radio IDs and satellite IDs', () => {
        expect(names(findAssetsByCallsign(assets, '9900123'))).toEqual(['BOAT3']);
        expect(names(findAssetsByCallsign(assets, '990077'))).toEqual(['BOAT3']);
    });

    it('returns nothing for an empty query or no match, and respects the limit', () => {
        expect(findAssetsByCallsign(assets, '  ')).toEqual([]);
        expect(findAssetsByCallsign(assets, 'zzz')).toEqual([]);
        expect(findAssetsByCallsign(assets, 'dem', 2)).toHaveLength(2);
    });
});

describe('findTasking', () => {
    const vm = (id) => ({ id: ko.observable(id) });
    const tasking = (team, job, ok) => ({ team, job: ko.observable(job), ok });

    it("finds the team's first acceptable tasking on the incident, from either side", () => {
        const team = vm(1), job = vm(10), other = vm(11);
        const done = tasking(team, job, false);
        const live = tasking(team, job, true);
        team.taskings = ko.observableArray([tasking(team, other, true), done]);
        job.taskings = ko.observableArray([done, live]);
        expect(findTasking(team, job, (x) => x.ok)).toBe(live);
        expect(findTasking(team, job, () => false)).toBeNull();
        expect(findTasking(team, null, () => true)).toBeNull();
    });
});

describe('Spotlight status commands', () => {
    let rootVm, team, job, tasking, spotlight;

    function setup(data) {
        team = {
            id: ko.observable(1), callsign: ko.observable('DEM14'), statusName: ko.observable('Activated'),
            assignedTo: ko.observable({ code: ko.observable('DEM'), name: ko.observable('Demo') }),
            members: ko.observableArray([]), taskings: ko.observableArray([]),
        };
        job = {
            id: ko.observable(10), identifier: ko.observable('2610-1210'), statusName: ko.observable('Tasked'),
            typeShort: ko.observable('Storm'), categoriesNameNumberDash: ko.observable(''),
            entityAssignedTo: { code: ko.observable('DEM'), name: ko.observable('Demo') },
            taskings: ko.observableArray([]),
        };
        tasking = new Tasking({ Id: 5, ...data });
        tasking.team = team;
        tasking.job = ko.observable(job);
        tasking.job.id = job.id;
        tasking.openCompletionInBeacon = vi.fn();
        team.taskings.push(tasking);
        job.taskings.push(tasking);
        rootVm = {
            _closeSpotlight: vi.fn(), attachCallOffModal: vi.fn(),
            openRadioOpsLogModal: vi.fn(), showConfirmTaskingModal: vi.fn(),
            applyTaskingStatusChange: vi.fn(async () => ({})), reloadJobTaskings: vi.fn(async () => true),
        };
        spotlight = new SpotlightSearchVM({ rootVm, getTeams: () => [team], getJobs: () => [job] });
        spotlight.rebuildIndex();
    }

    // types a query and presses Enter, as fast as a person can
    const enter = () => spotlight.onInputKeyDown(null, { key: 'Enter', preventDefault() {} });
    const run = (query) => { spotlight.query(query); enter(); };
    const sent = () => rootVm.applyTaskingStatusChange.mock.calls[0];
    const minutesFromNow = (time) => moment(time).diff(moment().seconds(0).milliseconds(0), 'minutes');

    beforeEach(() => vi.mocked(showAlert).mockClear());

    it('sends En route with an ETA, team and incident in either order', () => {
        for (const query of ['enroute dem14 2610-1210 20', 'enroute 2610-1210 dem14 20']) {
            setup({ CurrentStatus: 'Tasked' });
            run(query);
            const [t, action, payload] = sent();
            expect([t, action]).toEqual([tasking, 'Enroute']);
            expect(minutesFromNow(payload.estimatedCompletion)).toBe(20);
            expect(rootVm._closeSpotlight).toHaveBeenCalled();
        }
    });

    it('sends On site with no estimate when none is typed', () => {
        setup({ CurrentStatus: 'Enroute' });
        run('onsite dem14 2610-1210');
        expect(sent()[1]).toBe('Onsite');
        expect(sent()[2].estimatedCompletion).toBeNull();
    });

    it.each([
        'enroute dem14 2610-1210 eta 20',
        'enroute dem14 2610-1210 +20',
        'enroute dem14 2610-1210 eta',
        'enroute dem14 2610-1210 0',
        'enroute dem14 2610-1210 1441',
        'enroute dem14 2610-1210 20 30',
        'offsite dem14 2610-1210 20',
    ])('does not send "%s"', (query) => {
        setup({ CurrentStatus: 'Tasked' });
        run(query);
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
        expect(spotlight.commandStage()).toBe('error');
    });

    it('shows a chip for the optional ETC, filled once minutes are typed', () => {
        setup({ CurrentStatus: 'Tasked' });
        const type = (query) => { spotlight.query(query); spotlight.rebuildIndex(); };
        type('onsite');
        expect(spotlight.minutesChip()).toBe('ETC mins (optional)');
        expect(spotlight.commandHint()).toContain('onsite <team> <incident> [minutes]');
        type('onsite dem14 2610-1210 45');
        expect(spotlight.minutesChip()).toMatch(/^ETC \d\d:\d\d \(\+45m\)$/);
        type('offsite dem14');
        expect(spotlight.minutesChip()).toBe('');
    });

    it.each([['Enroute', 'En route'], ['Onsite', 'On site']])('badges a suggestion with its tasking status (%s)', (status, label) => {
        setup({ CurrentStatus: status });
        // radio lists its one-sided "Radio Log" row above the suggestions
        for (const [query, row] of [['offsite dem14', 0], ['offsite 2610-1210', 0], ['radio dem14', 1]]) {
            spotlight.query(query);
            spotlight.rebuildIndex();
            expect(spotlight.results()[row].badge).toBe(label);
        }
    });

    it('changes only the ETC for a team already on site, keeping its status time', () => {
        setup({ CurrentStatus: 'Onsite', CurrentStatusTime: '2026-10-15T09:00:00' });
        run('onsite dem14 2610-1210');
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
        run('onsite dem14 2610-1210 45');
        expect(minutesFromNow(sent()[2].estimatedCompletion)).toBe(45);
        expect(sent()[2].timeLogged).toContain('2026-10-15T09:00:00');
    });

    it('needs a second Enter to go back a status, restoring its time', () => {
        setup({ CurrentStatus: 'Onsite', Enroute: '2026-10-15T08:30:00', CurrentStatusTime: '2026-10-15T09:00:00' });
        run('enroute dem14 2610-1210');
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
        expect(spotlight.commandHint()).toContain('Press Enter again');
        enter();
        expect(sent()[2].timeLogged).toContain('2026-10-15T08:30:00');
        expect(sent()[2].description).toBe('Status corrected from On site to En route (Lighthouse)');
        expect(sent()[2].overrideFutureStatuses).toBe(5);
    });

    it('cancels the confirmation when the text changes', () => {
        setup({ CurrentStatus: 'Onsite' });
        run('enroute dem14 2610-1210');
        run('enroute dem14 2610-1210 5');
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
    });

    it('opens the dialog for calloff and Beacon for complete, sending nothing', () => {
        setup({ CurrentStatus: 'Tasked' });
        run('calloff dem14 2610-1210');
        expect(rootVm.attachCallOffModal).toHaveBeenCalledWith(tasking, {});
        run('complete dem14 2610-1210');
        expect(tasking.openCompletionInBeacon).toHaveBeenCalled();
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
    });

    it('offers nothing for a finished tasking', () => {
        setup({ CurrentStatus: 'CalledOff' });
        run('offsite dem14 2610-1210');
        expect(spotlight.commandStage()).toBe('error');
        expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
    });

    it('reports a refused change', async () => {
        setup({ CurrentStatus: 'Tasked' });
        rootVm.applyTaskingStatusChange.mockRejectedValue({ name: 'BeaconApiError', status: 400, body: '"No <b>"' });
        run('offsite dem14 2610-1210');
        await vi.waitFor(() => expect(showAlert).toHaveBeenCalled());
        expect(vi.mocked(showAlert).mock.calls[0]).toEqual([expect.stringContaining('No &#60;b&#62;'), 'danger', 8000]);
        expect(rootVm.reloadJobTaskings).not.toHaveBeenCalled();
    });

    describe('? radio', () => {
        const radio = () => rootVm.openRadioOpsLogModal.mock.calls[0]?.[0];
        const both = () => ({ job, teamCallsign: 'DEM14' });

        it('opens the log for the same team and incident once the status is in Beacon', async () => {
            setup({ CurrentStatus: 'Tasked' });
            run('enroute dem14 2610-1210 15 ? radio');
            await vi.waitFor(() => expect(radio()).toEqual(both()));
            expect(minutesFromNow(sent()[2].estimatedCompletion)).toBe(15);
        });

        it('opens no log when Beacon refuses the status', async () => {
            setup({ CurrentStatus: 'Tasked' });
            rootVm.applyTaskingStatusChange.mockRejectedValue({ name: 'BeaconApiError', status: 400, body: '"No"' });
            run('onsite dem14 2610-1210 ? radio');
            await vi.waitFor(() => expect(showAlert).toHaveBeenCalled());
            expect(radio()).toBeUndefined();
        });

        it('opens the log after the Beacon completion tab', () => {
            setup({ CurrentStatus: 'Tasked' });
            run('complete dem14 2610-1210 ? radio');
            expect(tasking.openCompletionInBeacon).toHaveBeenCalled();
            expect(radio()).toEqual(both());
        });

        it('calls off through the dialog, then opens the log', async () => {
            setup({ CurrentStatus: 'Tasked' });
            run('calloff dem14 2610-1210 ? radio');
            expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
            await rootVm.attachCallOffModal.mock.calls[0][1].send('Not needed');
            expect(sent()[1]).toBe('CallOff');
            expect(radio()).toEqual(both());
        });

        it('opens the log only once the tasking is confirmed', () => {
            setup({ CurrentStatus: 'CalledOff' });
            run('task dem14 2610-1210 ? radio');
            const [, , options] = rootVm.showConfirmTaskingModal.mock.calls[0];
            expect(radio()).toBeUndefined();
            options.onTasked();
            expect(radio()).toEqual(both());
        });

        it.each([
            'onsite dem14 2610-1210 ? radoi',
            'onsite dem14 2610-1210 ?',
            'onsite dem14 2610-1210 ? radio now',
            'task dem14 2610-1210 ? sms',
        ])('does nothing for "%s"', (query) => {
            setup({ CurrentStatus: 'Tasked' });
            run(query);
            expect(rootVm.applyTaskingStatusChange).not.toHaveBeenCalled();
            expect(rootVm.showConfirmTaskingModal).not.toHaveBeenCalled();
            expect(spotlight.commandStage()).toBe('error');
        });

        it('keeps the suffix when a suggestion is picked', () => {
            setup({ CurrentStatus: 'Tasked' });
            spotlight.query('onsite dem14 ? radio');
            spotlight.rebuildIndex();
            expect(spotlight.results()[0].applyText).toMatch(/2610-1210 \? radio$/);
        });
    });

    describe('radio with one side', () => {
        it.each([
            ['radio dem14', () => ({ job: null, teamCallsign: 'DEM14' })],
            ['radio 2610-1210', () => ({ job, teamCallsign: '' })],
            ['radio dem14 2610-1210', () => ({ job, teamCallsign: 'DEM14' })],
        ])('opens the log for "%s"', (query, expected) => {
            setup({ CurrentStatus: 'Tasked' });
            run(query);
            expect(rootVm.openRadioOpsLogModal).toHaveBeenCalledWith(expected());
        });

        it('lets the highlighted suggestion be picked instead', () => {
            setup({ CurrentStatus: 'Tasked' });
            spotlight.query('radio dem14');
            spotlight.rebuildIndex();
            spotlight.onInputKeyDown(null, { key: 'ArrowDown', preventDefault() {} });
            enter();
            expect(rootVm.openRadioOpsLogModal).not.toHaveBeenCalled();
            expect(spotlight.query()).toContain('2610-1210');
        });
    });
});
