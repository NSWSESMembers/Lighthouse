// Team Register row colour by tasking load. Each threshold is the number of
// taskings a colour starts from; below `green` the row is white.

const COLOURS = ['green', 'yellow', 'red'];

export const DEFAULT_TEAM_ROW_THRESHOLDS = Object.freeze({ green: 1, yellow: 3, red: 4 });
// Highest `red`; the others stop one and two short so all three stay apart.
export const TEAM_ROW_THRESHOLD_MAX = 20;

/** Whether a saved or shared value is usable: whole numbers, in range, in order. */
export function validTeamRowThresholds(t) {
    if (!t || !COLOURS.every(c => Number.isInteger(t[c]))) return false;
    return t.green >= 1 && t.green < t.yellow && t.yellow < t.red && t.red <= TEAM_ROW_THRESHOLD_MAX;
}

/**
 * `thresholds` with one colour changed, moving the others only as far as
 * needed to keep green < yellow < red. Not a number: unchanged.
 */
export function setTeamRowThreshold(thresholds, colour, value) {
    const n = Math.round(Number(value));
    const at = COLOURS.indexOf(colour);
    if (at < 0 || value === '' || value == null || !Number.isFinite(n)) return { ...thresholds };
    const last = COLOURS.length - 1;
    const values = COLOURS.map(c => thresholds[c]);
    values[at] = Math.min(Math.max(n, 1 + at), TEAM_ROW_THRESHOLD_MAX - (last - at));
    for (let i = at + 1; i <= last; i++) values[i] = Math.max(values[i], values[i - 1] + 1);
    for (let i = at - 1; i >= 0; i--) values[i] = Math.min(values[i], values[i + 1] - 1);
    return Object.fromEntries(COLOURS.map((c, i) => [c, values[i]]));
}

/** Row class for a team with `count` taskings. */
export function teamRowClass(count, thresholds = DEFAULT_TEAM_ROW_THRESHOLDS) {
    if (count >= thresholds.red) return 'row-team-red';
    if (count >= thresholds.yellow) return 'row-team-yellow';
    if (count >= thresholds.green) return 'row-team-green';
    return 'row-team-white';
}
