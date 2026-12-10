// Merges refresh requests per key (e.g. one job's taskings) so a burst of
// triggers -- our own status change landing plus its SignalR push, or several
// pushes in a row -- makes one request instead of one each.
//
//  - A request while nothing is pending arms a timer; requests before it fires
//    join it (the fetch starts after them, so it sees their changes).
//  - A request while a fetch is already in flight can't join it (that fetch may
//    have read the data before the change), so it queues exactly one more run
//    after it, however many requests arrive meanwhile.
//
// run() may return a promise; the key counts as in flight until it settles.
export function createRefreshScheduler({ delayMs = 400, setTimer = setTimeout } = {}) {
    const entries = new Map(); // key -> { timer, inFlight, again, run }

    function arm(key, e) {
        if (e.timer) return;
        e.timer = setTimer(() => start(key, e), delayMs);
    }

    function start(key, e) {
        e.timer = null;
        e.inFlight = true;
        Promise.resolve()
            .then(() => e.run())
            .catch(() => { /* the fetch reports its own errors */ })
            .finally(() => {
                e.inFlight = false;
                if (e.again) {
                    e.again = false;
                    arm(key, e);
                } else {
                    entries.delete(key);
                }
            });
    }

    return {
        request(key, run) {
            let e = entries.get(key);
            if (!e) {
                e = { timer: null, inFlight: false, again: false, run };
                entries.set(key, e);
            }
            e.run = run;
            if (e.inFlight) {
                e.again = true;
                return;
            }
            arm(key, e);
        },
        // For tests.
        isPending(key) {
            return entries.has(key);
        },
    };
}
