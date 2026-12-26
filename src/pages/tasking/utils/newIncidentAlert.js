/*
  The sound for a new incident. There are two tones, General and Emergency, and
  the user picks which incident priorities play each. Which incidents are new is
  decided here; see main.js for the wiring.
*/

export const ALERT_GAP_MS = 10 * 1000;

export const TONES = {
    general: 'sounds/General.wav',
    emergency: 'sounds/Emergency.wav',
};

/** Beacon's job priorities, most urgent first, and the tone each starts with. */
export const DEFAULT_PRIORITY_TONES = {
    Rescue: 'emergency',
    Immediate: 'general',
    Priority: 'general',
    General: 'general',
};

/** `volume` is a percentage of the computer's own volume. */
export function playTone(kind, volume = 100) {
    const audio = new Audio(TONES[kind]);
    audio.volume = Math.min(Math.max(volume, 0), 100) / 100;
    // Chrome blocks sound until the page has been clicked once.
    audio.play()?.catch((err) => console.warn('Could not play the incident alert sound', err));
}

/**
 * An incident is new the first time it shows up with status New. Those already
 * there when LAD loads, or brought in by changing what is fetched, are not: the
 * alerter is silent until that first fetch of a query has landed.
 *
 * @param {object} deps
 * @param {() => boolean} deps.enabled  is the setting on?
 * @param {(priority: string) => 'general'|'emergency'|'none'|undefined} deps.toneFor  the user's choice
 * @param {(kind: 'general'|'emergency') => void} [deps.play]
 * @param {() => number} [deps.now]
 */
export function createNewIncidentAlerter({ enabled, toneFor, play = playTone, now = Date.now }) {
    const seen = new Set();
    let asked = null; // the query of the latest fetch
    let armed = null; // the query whose incidents are all in `seen`
    let last = null; // {at, kind} of the last tone played

    function sound(kind) {
        const at = now();
        // An emergency is worth interrupting the gap after a general tone.
        const urgent = kind === 'emergency' && last?.kind === 'general';
        if (last && at - last.at < ALERT_GAP_MS && !urgent) return;
        last = { at, kind };
        play(kind);
    }

    return {
        /** A fetch is starting. `query` says what it asks for. */
        fetching(query) {
            asked = query;
        },
        /** A fetch landed, leaving `jobs` tracked. */
        fetched(query, jobs) {
            if (query !== asked || query === armed) return;
            // Still waiting on its full data means it has just been pushed: let it sound.
            jobs.filter((job) => !job.awaitingFullData?.()).forEach((job) => seen.add(job.id()));
            armed = query;
        },
        /** Call with the incidents passing the filters, each time they change. */
        check(jobs) {
            if (armed === null || armed !== asked) return;
            const fresh = jobs.filter((job) => !seen.has(job.id()));
            fresh.forEach((job) => seen.add(job.id()));
            const arrived = fresh.filter((job) => job.statusName() === 'New');
            if (!arrived.length || !enabled()) return;
            const tones = arrived.map((job) => toneFor(job.priorityName()));
            const kind = ['emergency', 'general'].find((tone) => tones.includes(tone));
            if (kind) sound(kind);
        },
    };
}
