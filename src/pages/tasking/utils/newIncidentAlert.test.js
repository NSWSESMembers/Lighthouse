import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALERT_GAP_MS, DEFAULT_PRIORITY_TONES, createNewIncidentAlerter, playTone } from './newIncidentAlert.js';

let nextId = 0;
const job = ({ priority = 'General', status = 'New', pending = false } = {}) => {
    const id = ++nextId;
    return {
        id: () => id,
        statusName: () => status,
        priorityName: () => priority,
        awaitingFullData: () => pending,
    };
};
const general = () => job();
const rescue = () => job({ priority: 'Rescue' });

describe('playTone', () => {
    it('plays the tone’s file at the chosen volume', () => {
        const played = [];
        vi.stubGlobal('Audio', class {
            constructor(src) {
                this.src = src;
            }
            play() {
                played.push([this.src, this.volume]);
            }
        });
        playTone('general');
        playTone('emergency', 40);
        playTone('general', 250);
        vi.unstubAllGlobals();
        expect(played).toEqual([['sounds/General.wav', 1], ['sounds/Emergency.wav', 0.4], ['sounds/General.wav', 1]]);
    });
});

describe('createNewIncidentAlerter', () => {
    let play, on, time, tones, alerter, jobs;
    const load = (query = 'a') => {
        alerter.fetching(query);
        alerter.fetched(query, jobs);
    };
    const arrive = (...added) => {
        jobs.push(...added);
        alerter.check(jobs);
    };
    const later = (ms) => (time += ms);

    beforeEach(() => {
        play = vi.fn();
        on = true;
        time = 1000;
        jobs = [];
        tones = { ...DEFAULT_PRIORITY_TONES };
        alerter = createNewIncidentAlerter({ enabled: () => on, toneFor: (p) => tones[p], play, now: () => time });
    });

    it('is silent for what is there when LAD loads', () => {
        alerter.fetching('a');
        jobs.push(general(), rescue());
        alerter.check(jobs);
        alerter.fetched('a', jobs);
        alerter.check(jobs);
        expect(play).not.toHaveBeenCalled();
    });

    it('plays the tone chosen for the priority', () => {
        load();
        arrive(general());
        later(ALERT_GAP_MS);
        arrive(rescue());
        later(ALERT_GAP_MS);
        tones.Immediate = 'emergency';
        arrive(job({ priority: 'Immediate' }));
        expect(play.mock.calls).toEqual([['general'], ['emergency'], ['emergency']]);
    });

    it('is silent for a priority set to None, without starting the gap', () => {
        load();
        tones.General = 'none';
        arrive(general());
        expect(play).not.toHaveBeenCalled();
        arrive(job({ priority: 'Priority' }));
        expect(play.mock.calls).toEqual([['general']]);
    });

    it('only counts incidents that arrive as New, once each', () => {
        load();
        arrive(job({ status: 'Active' }));
        expect(play).not.toHaveBeenCalled();
        const first = general();
        arrive(first);
        later(ALERT_GAP_MS);
        alerter.check([]); // dropped
        alerter.check([first]); // and fetched again
        expect(play).toHaveBeenCalledTimes(1);
    });

    it('plays one tone for several at once, the emergency one if any is', () => {
        load();
        arrive(general(), rescue(), general());
        expect(play.mock.calls).toEqual([['emergency']]);
    });

    it('stays silent while the setting is off, and after it is turned on', () => {
        load();
        on = false;
        arrive(general());
        on = true;
        alerter.check(jobs);
        expect(play).not.toHaveBeenCalled();
    });

    it('is silent for what a changed query brings in', () => {
        load('a');
        alerter.fetching('b');
        arrive(general()); // a page of the new query's results
        alerter.fetched('b', jobs);
        expect(play).not.toHaveBeenCalled();
        arrive(general());
        expect(play).toHaveBeenCalledTimes(1);
    });

    it('waits for the latest query before making a sound', () => {
        alerter.fetching('a');
        alerter.fetching('b');
        alerter.fetched('a', jobs);
        arrive(general());
        expect(play).not.toHaveBeenCalled();
    });

    it('still sounds for one pushed in just before the first fetch landed', () => {
        alerter.fetching('a');
        const pushed = job({ pending: true });
        jobs.push(pushed);
        alerter.fetched('a', jobs);
        alerter.check([pushed]);
        expect(play).toHaveBeenCalledTimes(1);
    });

    describe('one alert every ten seconds', () => {
        it('drops a second one inside the gap, then carries on', () => {
            load();
            arrive(general());
            later(ALERT_GAP_MS - 1);
            arrive(general());
            expect(play).toHaveBeenCalledTimes(1);
            later(1);
            alerter.check(jobs); // the dropped one isn't played late
            expect(play).toHaveBeenCalledTimes(1);
            arrive(general());
            expect(play).toHaveBeenCalledTimes(2);
        });

        it('lets an emergency through after a general one, but not after another emergency', () => {
            load();
            arrive(general());
            later(1000);
            arrive(rescue());
            later(1000);
            arrive(rescue());
            arrive(general());
            expect(play.mock.calls).toEqual([['general'], ['emergency']]);
        });
    });
});
