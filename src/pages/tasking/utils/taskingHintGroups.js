import { TASKING_STEPS, formatTimeAgo, statusColorClass } from "../models/Tasking.js";

export const STATUS_ORDER = [
    ...TASKING_STEPS,
    { key: "CalledOff", label: "Called off" },
    { key: "Untasked", label: "Untasked" },
];

/** "En route" for "Enroute"; a status we don't know is shown as it is. */
export function taskingStatusLabel(status) {
    return STATUS_ORDER.find(s => s.key === status)?.label || status;
}

/**
 * An incident's taskings grouped by status, for the hint on its Status cell.
 * Everything is read with peek(), so building it subscribes to nothing.
 * Returns [{ label, colorClass, rows: [{ callsign, ago }] }] in tasking order,
 * unknown statuses last, longest-ago first within each.
 */
export function taskingHintGroups(taskings, now = Date.now()) {
    const byStatus = new Map();
    for (const t of taskings) {
        const status = t.currentStatus.peek() || "Unknown";
        const time = t.currentStatusTime.peek();
        const since = time ? new Date(time).getTime() : NaN;
        if (!byStatus.has(status)) byStatus.set(status, []);
        byStatus.get(status).push({
            callsign: t.team?.callsign.peek() || "Unknown team",
            since: Number.isNaN(since) ? null : since,
        });
    }

    const rank = (status) => {
        const i = STATUS_ORDER.findIndex(s => s.key === status);
        return i === -1 ? STATUS_ORDER.length : i;
    };

    return [...byStatus.keys()]
        .sort((a, b) => rank(a) - rank(b))
        .map(status => ({
            label: taskingStatusLabel(status),
            colorClass: statusColorClass(status),
            rows: byStatus.get(status)
                // unknown times go last
                .sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || 0)
                .map(({ callsign, since }) => ({
                    callsign,
                    ago: formatTimeAgo(since === null ? null : Math.max(0, Math.floor((now - since) / 1000))),
                })),
        }));
}

// what gives way first when the hint has no room for every tasking
const HIDE_FIRST = ["Untasked", "Called off", "Complete"];

/**
 * The groups flattened to at most `max` rows for the hint. Untasked, then
 * called off, then complete make way (longest ago first); if that isn't
 * enough, rows go from the end of the list.
 * Returns { rows: [{ callsign, ago, label, colorClass }], hidden }.
 */
export function hintRows(groups, max) {
    const rows = groups.flatMap(({ label, colorClass, rows }) =>
        rows.map(r => ({ ...r, label, colorClass })));
    let excess = Math.max(0, rows.length - max);
    const drop = new Set();
    for (const label of HIDE_FIRST) {
        for (const row of rows.filter(r => r.label === label).slice(0, excess)) {
            drop.add(row);
            excess--;
        }
    }
    const kept = rows.filter(r => !drop.has(r));
    const shown = kept.slice(0, kept.length - excess);
    return { rows: shown, hidden: rows.length - shown.length };
}
