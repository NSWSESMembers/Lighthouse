/**
 * The rules behind Spotlight's tasking status commands (enroute, onsite,
 * offsite, complete, calloff): what may be done to a tasking, and the draft to
 * give Tasking.buildStatusChange. What's allowed comes from the same
 * Tasking computeds the row status menu uses.
 */
import moment from "moment";
import { TASKING_STEPS } from "../models/Tasking.js";

const MAX_ESTIMATE_MINUTES = 1440;
const INPUT_TIME = "YYYY-MM-DDTHH:mm";

export const STATUS_COMMANDS = [
    { name: "enroute", key: "Enroute", label: "En route", estimate: "eta", syntax: "enroute <team> <incident> [minutes]", description: "Set a team En route; minutes sets an optional ETA" },
    { name: "onsite", key: "Onsite", label: "On site", estimate: "etc", syntax: "onsite <team> <incident> [minutes]", description: "Set a team On site; minutes sets an optional ETC" },
    { name: "offsite", key: "Offsite", label: "Off site", syntax: "offsite <team> <incident>", description: "Set a team Off site" },
    { name: "complete", key: "Complete", label: "Complete", syntax: "complete <team> <incident>", description: "Complete a team's tasking in Beacon" },
    { name: "calloff", key: "CallOff", label: "Call off", syntax: "calloff <team> <incident>", description: "Call a team off an incident" },
];

/**
 * Takes a trailing "? radio" off a command: open a radio log afterwards. It
 * takes no arguments, the command's own team and incident are used.
 * @returns {{tokens: string[], radio: boolean, suffix: string, error: ?string}}
 */
export function splitFollowUp(tokens) {
    const at = tokens.findIndex((t, i) => i > 0 && t.startsWith("?"));
    if (at === -1) return { tokens, radio: false, suffix: "", error: null };
    const rest = tokens.slice(at);
    const radio = rest.length === 2 && rest[0] === "?" && rest[1].toLowerCase() === "radio";
    return {
        tokens: tokens.slice(0, at),
        radio,
        suffix: rest.join(" "),
        error: radio ? null : "To open a radio log afterwards, finish with: ? radio",
    };
}

/**
 * Reads the minutes typed after the team and incident: a bare whole number.
 * @param {string[]} rest  whatever follows the two of them
 * @returns {{minutes: ?number, suffix: string, error: ?string}}
 */
export function parseMinutes(rest) {
    if (!rest.length) return { minutes: null, suffix: "", error: null };
    const minutes = rest.length === 1 && /^\d+$/.test(rest[0]) ? Number(rest[0]) : null;
    const valid = minutes !== null && minutes >= 1 && minutes <= MAX_ESTIMATE_MINUTES;
    return {
        minutes: valid ? minutes : null,
        suffix: rest.join(" "),
        error: valid ? null : `Type just the minutes after the incident (1 to ${MAX_ESTIMATE_MINUTES}), e.g. 20.`,
    };
}

/**
 * What `command` would do to a tasking, or null if it can't act on it.
 * `kind` is "forward", "correction" (going back), "estimate" (already in that
 * status: only the ETA/ETC changes, once minutes are given), "calloff" or
 * "complete".
 */
export function planStatusChange(tasking, command) {
    if (command.key === "CallOff") return tasking.canCalloff() ? { kind: "calloff" } : null;

    const option = tasking.statusOptions().find(o => o.key === command.key);
    if (option?.enabled) return { kind: command.key === "Complete" ? "complete" : "forward" };

    const correction = tasking.correctionEntries().find(e => e.key === command.key);
    if (correction) return { kind: "correction", correction };

    if (command.estimate && !tasking.cannotUpdateStatus() && tasking.currentStatus() === command.key) {
        return { kind: "estimate" };
    }
    return null;
}

/** "10:20 (+20m)" for the result row. */
export function estimatePreview(minutes, now = moment()) {
    return `${moment(now).add(minutes, "minutes").format("HH:mm")} (+${minutes}m)`;
}

/** The buildStatusChange draft for a "forward", "correction" or "estimate" plan. */
export function statusDraft(tasking, command, plan, minutes, now = moment()) {
    const at = moment(now).seconds(0).milliseconds(0);
    const valid = (t) => !!t && moment(t).isValid();
    const draft = { newStatus: command.key, time: at.format(INPUT_TIME) };
    let estimate = minutes ? at.clone().add(minutes, "minutes").format(INPUT_TIME) : null;

    if (plan.kind === "estimate") {
        // keep the time the team reached this status
        draft.time = tasking.currentStatusTime();
    } else if (plan.kind === "correction") {
        // as the status menu does: the earlier status as it was
        const enroute = command.key === "Enroute";
        const reached = enroute ? tasking.enroute() : tasking.onsite();
        const previous = enroute ? tasking.enrouteEstimatedCompletion() : tasking.onsiteEstimatedCompletion();
        if (valid(reached)) draft.time = moment(reached).format(INPUT_TIME);
        if (!estimate && valid(previous)) estimate = moment(previous).format(INPUT_TIME);
        const from = TASKING_STEPS[tasking.stepIndex()]?.label;
        draft.description = `Status corrected from ${from} to ${command.label} (Lighthouse)`;
    }

    if (command.estimate) draft[command.estimate] = estimate;
    return draft;
}
