/* eslint-disable @typescript-eslint/no-this-alias */
import ko from "knockout";
import { assetCapabilityName, assetCapabilityCode } from "./asset_icon.js";
import { showAlert } from "./windowAlert.js";
import { escapeHtml } from "../../../shared/feedHtml.js";
import { taskingStatusLabel } from "../utils/taskingHintGroups.js";
import { statusColorClass } from "../models/Tasking.js";
import { describeBeaconError, isUncertainFailure } from "../utils/beaconError.js";
import { STATUS_COMMANDS, parseMinutes, splitFollowUp, planStatusChange, estimatePreview, statusDraft } from "../utils/spotlightStatusCommand.js";
import { hasList, splitLists } from "../utils/spotlightList.js";

function safeStr(v) {
    if (v == null) return "";
    try { return String(ko.unwrap(v) ?? ""); } catch { return String(v); }
}

function joinLower(...parts) {
    return parts
        .flatMap(p => (Array.isArray(p) ? p : [p]))
        .map(safeStr)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

function joinUpper(...parts) {
    return parts
        .flatMap(p => (Array.isArray(p) ? p : [p]))
        .map(safeStr)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase();
}

function buildTeamSearchText(t) {
    const members = (() => {
        try {
            const arr = ko.unwrap(t.members) || [];
            return arr.map(m => `${m?.Person?.FirstName ?? ""} ${m?.Person?.LastName ?? ""}`.trim());
        } catch { return []; }
    })();

    const assets = (() => {
        try {
            const arr = ko.unwrap(t.assets) || [];
            return arr.map(a => `${a?.name ?? ""} ${a?.markerLabel ?? ""}`.trim());
        } catch { return []; }
    })();

    return joinLower(
        assets,
        t.callsign,
        t.assignedTo()?.code,
        t.assignedTo()?.name,
        t.teamLeader,
        members,
    );
}

function buildJobSearchText(j) {
    const tagNames = (() => { try { return j.tagsCsv?.(); } catch { return ""; } })();
    const addr = (() => { try { return j.address?.prettyAddress?.(); } catch { return ""; } })();

    return joinLower(
        j.id, j.identifier,
        j.typeName, j.type,
        j.statusName,
        (() => { try { return j.entityAssignedTo?.code?.(); } catch { return ""; } })(),
        (() => { try { return j.entityAssignedTo?.name?.(); } catch { return ""; } })(),
        j.lga,
        addr,
        j.contactFirstName, j.contactLastName, j.contactPhoneNumber,
        j.callerFirstName, j.callerLastName, j.callerPhoneNumber,
        tagNames,
        j.situationOnScene
    );
}

function decorateResults(items, tokens) {
    const toks = (tokens || []).map(t => t.toLowerCase()).filter(Boolean);
    return items.map((r) => ({
        ...r,
        badgeClass: r.badgeClass || "bg-secondary",
        pills: r.pills || [],
        primaryHtml: highlightMatch(r.primary || '', toks),
        secondaryHtml: highlightMatch(r.secondary || '', toks),
        isActive: ko.observable(false),
    }));
}

function parseTokens(input) {
    if (!input) return [];

    const tokens = [];
    const re = /"([^"]+)"|(\S+)/g;
    let m;

    while ((m = re.exec(input)) !== null) {
        tokens.push(m[1] ?? m[2]);
    }

    return tokens;
}

const _escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const _escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Word-boundary aware matching.
 * Alpha tokens use \b prefix so "tree" won't match inside "street".
 * Numeric tokens use plain indexOf (so "123" still finds "J-00123").
 */
function scoreMatch(haystackLower, needleLower) {
    if (!needleLower) return 0;

    if (/^\d+$/.test(needleLower)) {
        // Numeric token — plain substring
        const idx = haystackLower.indexOf(needleLower);
        if (idx === -1) return null;
        return (idx === 0 ? 1000 : 0) - idx;
    }

    // Word-boundary match
    const rx = new RegExp('\\b' + _escapeRx(needleLower), 'i');
    const m = rx.exec(haystackLower);
    if (!m) return null;
    const idx = m.index;
    return (idx === 0 ? 1000 : 0) - idx;
}

/**
 * Wrap matched portions of `text` in <strong> tags for display.
 * `tokens` is an array of raw search tokens (lowercase).
 */
function highlightMatch(text, tokens) {
    if (!text || !tokens || !tokens.length) return _escapeHtml(text || '');
    let html = _escapeHtml(text);
    for (const tok of tokens) {
        if (!tok) continue;
        // Simpler: just bold the token itself wherever it appears at a word boundary
        const rx2 = new RegExp('(' + (/^\d+$/.test(tok) ? _escapeRx(tok) : '\\b' + _escapeRx(tok)) + ')', 'ig');
        html = html.replace(rx2, '<strong>$1</strong>');
    }
    return html;
}

function uniqById(items, getId) {
    const out = [];
    const seen = new Set();
    for (const x of items || []) {
        const id = getId(x);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push(x);
    }
    return out;
}

function safeId(vm) {
    try { return String(vm?.id?.() ?? vm?.id ?? ""); } catch { return ""; }
}

function getTaskedJobsForTeam(teamVm) {
    const ts = ko.unwrap(teamVm?.taskings) ? ko.unwrap(teamVm.taskings) : (teamVm?.taskings?.() || []);
    const jobs = (ts || []).map(t => {
        try { return ko.unwrap(t?.job) || t?.job?.() || t?.job || null; } catch { return null; }
    }).filter(Boolean);
    return uniqById(jobs, safeId);
}

function getTaskedTeamsForJob(jobVm) {
    const ts = ko.unwrap(jobVm?.taskings) ? ko.unwrap(jobVm.taskings) : (jobVm?.taskings?.() || []);
    const teams = (ts || []).map(t => {
        try { return ko.unwrap(t?.team) || t?.team || null; } catch { return null; }
    }).filter(Boolean);
    return uniqById(teams, safeId);
}


/**
 * The team's first tasking on the incident that passes `accepts`, or null.
 * Taskings live on both the team and the incident.
 */
export function findTasking(teamVm, jobVm, accepts) {
    const teamId = safeId(teamVm);
    const jobId = safeId(jobVm);
    if (!teamId || !jobId) return null;
    const all = [...(ko.unwrap(teamVm?.taskings) || []), ...(ko.unwrap(jobVm?.taskings) || [])];
    return all.find((ts) => {
        try {
            return safeId(ko.unwrap(ts?.team)) === teamId
                && safeId(ko.unwrap(ts?.job)) === jobId
                && accepts(ts);
        } catch { return false; }
    }) || null;
}

// A finished, called off or removed tasking doesn't stop the team being tasked again.
const isOnIncident = (teamVm, jobVm) => !!findTasking(teamVm, jobVm,
    ts => !["Complete", "CalledOff", "Untasked"].includes(safeStr(ts.currentStatus)));

const findStatusCommand = (name) => STATUS_COMMANDS.find(c => c.name === name);

/** The status of the team's tasking on the incident, as a suggestion's badge. */
function taskingStatusBadge(teamVm, jobVm) {
    const tasking = findTasking(teamVm, jobVm, t => !t.cannotUpdateStatus())
        || findTasking(teamVm, jobVm, () => true);
    const status = tasking ? safeStr(tasking.currentStatus) : "";
    return {
        badge: taskingStatusLabel(status) || "Tasked",
        badgeClass: statusColorClass(status || "Tasked"),
    };
}

/**
 * The two ways to run `task`, as rows to pick from the keyboard: task, or task
 * and then message the team. `pairs` is every {team, job} to be tasked.
 */
function taskRows(pairs) {
    const names = (side, field) => [...new Set(pairs.map(p => safeStr(p[side][field])))].join(", ");
    const what = `${names("job", "identifier")} → ${names("team", "callsign")}`;
    const incidents = new Set(pairs.map(p => p.job)).size;
    const count = incidents === 1 ? "" : `${incidents} incidents · `;
    return [
        { sms: false, badge: "Task", badgeClass: "bg-primary", primary: `Task ${what}`,
            secondary: `${count}Task now` },
        { sms: true, badge: "Task & SMS", badgeClass: "bg-info text-dark", primary: `Task & SMS ${what}`,
            secondary: `${count}Task now, then open the message dialog` },
    ].map(({ sms, ...row }) => ({ kind: "Execute", ref: { cmd: "task", pairs, sms }, ...row, applyText: null }));
}

const TASK_HINT = "Press Enter to task, or ↓ for Task & SMS.";

/**
 * The same for several teams on one incident: their shared status, or "Mixed
 * statuses" with a pill saying where each team is up to.
 */
function teamsStatusBadge(teams, jobVm) {
    const each = teams.map(team => ({ team, ...taskingStatusBadge(team, jobVm) }));
    const [{ badge, badgeClass }] = each;
    if (each.every(x => x.badge === badge)) return { badge, badgeClass };
    return {
        badge: "Mixed statuses",
        badgeClass: "spotlight-badge-mixed",
        pills: each.map(x => ({ text: `${safeStr(x.team.callsign)} - ${x.badge}`, css: x.badgeClass })),
    };
}

/**
 * Trackable assets whose callsign, PSN radio ID or satellite ID contains
 * `query` (case and spaces ignored), callsigns starting with it first, then
 * alphabetical. Used by the `find` command.
 */
export function findAssetsByCallsign(assets, query, limit = 20) {
    const norm = (v) => safeStr(v).toLowerCase().replace(/\s+/g, "");
    const q = norm(query);
    if (!q) return [];
    return (assets || [])
        .map((a) => ({ a, name: norm(a.name) }))
        .filter(({ a, name }) => name.includes(q)
            || norm(a.radioId).includes(q)
            || norm(a.satelliteId).includes(q))
        .sort((x, y) => (y.name.startsWith(q) - x.name.startsWith(q)) || x.name.localeCompare(y.name))
        .slice(0, limit)
        .map(({ a }) => a);
}

// The status commands that can change several teams on one incident at once.
const TAKES_LIST = ["enroute", "onsite", "offsite", "calloff"];

/**
 * Every Spotlight command, in cheatsheet order. Drives command autocomplete
 * and the help panel, so add new commands here.
 */
export const SPOTLIGHT_COMMANDS = [
    { name: "task", syntax: "task <team> <incident>", description: "Task a team to an incident (either order); commas take several of each" },
    { name: "radio", syntax: "radio <team|incident> [incident|team]", description: "Create a radio log for a team, an incident, or both" },
    { name: "log", syntax: "log <incident>", description: "Create an ops log entry against an incident" },
    { name: "msg", syntax: "msg <team>", description: "Send an SMS to a team" },
    ...STATUS_COMMANDS.map(({ name, syntax, description }) => ({ name, syntax, description: `${description} (either order)${TAKES_LIST.includes(name) ? "; commas take several teams" : ""}` })),
    { name: "find", syntax: "find <callsign>", description: "Find any asset by callsign, PSN ID or satellite ID and zoom to it" },
];

export function SpotlightSearchVM({ rootVm, getTeams, getJobs }) {
    const self = this;

    // Local shadow of decorateResults that auto-extracts highlight tokens from current query
    const _decorateResults = (items, explicitTokens) => {
        const raw = (self.query?.() || '').trim();
        const tokens = explicitTokens || parseTokens(raw);
        return decorateResults(items, tokens);
    };

    self.query = ko.observable("");
    self.clearQuery = () => self.query('');

    // Help modal (cheatsheet): the ? button, or ? typed into an empty input
    self.commands = SPOTLIGHT_COMMANDS;
    self.hotkeyLabel = ko.pureComputed(() => safeStr(rootVm.config?.spotlightHotkeyLabel?.()));
    self.openHelp = () => rootVm._openSpotlightHelp?.();

    // Cheatsheet row click: back to Spotlight with that command started
    self.useCommand = (c) => rootVm._closeSpotlightHelp?.(`${c.name} `);
    self.activeIndex = ko.observable(0);
    self.results = ko.observableArray([]);

    // command UI state
    self.isCommandMode = ko.observable(false);
    self.commandName = ko.observable("");
    self.commandStage = ko.observable(""); // "command" | "team" | "incident" | "ready" | "error"
    self.commandHint = ko.observable("");
    self.matchedTeam = ko.observable(null);
    self.matchedJob = ko.observable(null);
    // every one of them, when a comma list names more than one
    const matchedTeams = ko.observableArray([]);
    const matchedJobs = ko.observableArray([]);
    // the chip after the incident for commands that take optional minutes
    self.minutesChip = ko.observable("");
    self.minutesChipCss = ko.observable("");
    // the side radio can do without ("team"/"incident")
    self.optionalSide = ko.observable("");

    self.matchedTeamText = ko.pureComputed(() => {
        if (matchedTeams().length > 1) return matchedTeams().map(x => safeStr(x.callsign)).join(", ");
        const t = self.matchedTeam();
        if (!t) return "";
        return `${safeStr(t.callsign)} — ${safeStr(t.assignedTo?.()?.name?.())}`;
    });

    self.matchedJobText = ko.pureComputed(() => {
        if (matchedJobs().length > 1) return matchedJobs().map(x => safeStr(x.identifier)).join(", ");
        const j = self.matchedJob();
        if (!j) return "";
        return `${safeStr(j.identifier)} — ${safeStr(j.statusName)} — ${safeStr(j.typeShort)}${safeStr(j.categoriesNameNumberDash)}`;
    });

    // lightweight cache rebuilt when registries change
    let teamIndex = [];
    let jobIndex = [];

    self.positionText = ko.pureComputed(() => {
        const n = self.results().length;
        if (!n) return "";
        const max = n == 20 ? "20+" : n; //hacky but no one will ever count them
        return (self.activeIndex() + 1) + "/" + max;
    });

    function foldTeamTokens(tokens) {
        if (tokens.length < 2) return tokens;

        // try longest-first folding after command token
        for (let i = tokens.length; i > 1; i--) {
            const joined = tokens.slice(1, i).join(" ");
            const m = topMatchesForToken(joined);

            if (m.uniqueTeam) {
                return [tokens[0], joined, ...tokens.slice(i)];
            }
        }

        return tokens;
    }

    // What's picked from a suggestion goes in quoted, so spaces and commas in a
    // name never split it.
    function quote(s) {
        const v = safeStr(s).trim().replace(/"/g, "");
        return v && `"${v}"`;
    }

    function scrollActiveIntoView(idx) {
        const container = document.querySelector('#spotlightResults');
        if (!container) return;

        const el = container.querySelector(`[data-idx="${idx}"]`);
        if (!el) return;

        const cRect = container.getBoundingClientRect();
        const eRect = el.getBoundingClientRect();

        if (eRect.top < cRect.top) {
            el.scrollIntoView({ block: 'nearest' });
        } else if (eRect.bottom > cRect.bottom) {
            el.scrollIntoView({ block: 'nearest' });
        }
    }

    function setActiveByIndex(idx, { scroll = false } = {}) {
        const arr = self.results();
        const n = arr.length;
        if (!n) {
            self.activeIndex(0);
            return;
        }

        const clamped = Math.max(0, Math.min(n - 1, idx));
        self.activeIndex(clamped);

        for (let i = 0; i < n; i++) {
            arr[i].isActive(i === clamped);
        }

        if (scroll) scrollActiveIntoView(clamped);
    }

    self.isActiveIndex = function (indexFn) {
        try {
            const idx = typeof indexFn === "function" ? indexFn() : Number(indexFn);
            return idx === self.activeIndex();
        } catch (e) {
            return false;
        }
    };

    function rebuildIndex() {
        const teams = getTeams() || [];
        const jobs = getJobs() || [];

        teamIndex = teams.map(t => {
            const members = ko.unwrap(t.members) || [];
            const memberNames = members.map(m => `${m?.Person?.FirstName ?? ""} ${m?.Person?.LastName ?? ""}`.trim());
            const callsign = safeStr(t.callsign);
            const callsignLower = callsign.toLowerCase();

            return ({
                kind: "Team",
                ref: t,
                searchText: buildTeamSearchText(t),
                callsign,
                callsignLower,
                primary: `${callsign} - ${safeStr(t.assignedTo()?.name?.())} - ${safeStr(t.statusName)}`,
                secondary: memberNames.join(", ").trim()
            });
        });

        jobIndex = jobs.map(j => {
            const identifier = safeStr(j.identifier);
            const identifierLower = identifier.toLowerCase();
            return ({
                kind: "Incident",
                ref: j,
                searchText: buildJobSearchText(j),
                identifier,
                identifierLower,
                primary: `${identifier} - ${safeStr(j.typeShort)}${safeStr(j.categoriesNameNumberDash)} - ${safeStr(j.statusName)} - (${safeStr(j.entityAssignedTo?.name?.())})`,
                secondary: joinUpper(
                    (() => { try { return j.address?.prettyAddress?.(); } catch { return ""; } })(),
                    ".",
                    (() => { try { return j.situationOnScene?.(); } catch { return ""; } })()
                ).trim()
            });
        });
    }

    rebuildIndex();

    let timer = null;
    function scheduleSearch() {
        if (timer) clearTimeout(timer);
        timer = setTimeout(runSearch, 40);
    }

    function resetCommandState() {
        self.isCommandMode(false);
        self.commandName("");
        self.commandStage("");
        self.commandHint("");
        self.matchedTeam(null);
        self.matchedJob(null);
        matchedTeams([]);
        matchedJobs([]);
    }

    function setCommandState({ name, stage, hint, team, job, teams = [], jobs = [] }) {
        self.isCommandMode(true);
        self.commandName(name || "");
        self.commandStage(stage);
        self.commandHint(hint || "");
        self.matchedTeam(team || null);
        self.matchedJob(job || null);
        matchedTeams(teams);
        matchedJobs(jobs);
    }

    self.isOrderlessCommand = ko.pureComputed(() => {
        const c = (self.commandName() || "").toLowerCase();
        return c === "task" || c === "radio" || !!findStatusCommand(c);
    });

    self.commandNeedsOnlyJob = ko.pureComputed(() => {
        const c = (self.commandName() || "").toLowerCase();
        return c === "log";
    });

    self.commandNeedsOnlyTeam = ko.pureComputed(() => {
        const c = (self.commandName() || "").toLowerCase();
        return c === "msg";
    });

    function topMatchesForToken(tokenLower) {
        const teamMatches = [];
        const jobMatches = [];

        for (const t of teamIndex) {
            const s1 = scoreMatch(t.callsignLower, tokenLower);
            const s2 = scoreMatch(t.searchText, tokenLower);
            const score = Math.max(s1 ?? -999999, s2 ?? -999999);
            if (!tokenLower || score > -999999) teamMatches.push({ item: t, score: tokenLower ? score : 0 });
        }
        teamMatches.sort((a, b) => b.score - a.score);

        for (const j of jobIndex) {
            const s1 = scoreMatch(j.identifierLower, tokenLower);
            const s2 = scoreMatch(j.searchText, tokenLower);
            const score = Math.max(s1 ?? -999999, s2 ?? -999999);
            if (!tokenLower || score > -999999) jobMatches.push({ item: j, score: tokenLower ? score : 0 });
        }
        jobMatches.sort((a, b) => b.score - a.score);

        const uniqueTeam =
            tokenLower &&
                teamMatches.length &&
                teamMatches[0].item.callsignLower === tokenLower
                ? teamMatches[0].item.ref
                : (teamMatches.length === 1 && tokenLower ? teamMatches[0].item.ref : null);

        const uniqueJob =
            tokenLower &&
                jobMatches.length &&
                jobMatches[0].item.identifierLower === tokenLower
                ? jobMatches[0].item.ref
                : (jobMatches.length === 1 && tokenLower ? jobMatches[0].item.ref : null);

        return { teamMatches, jobMatches, uniqueTeam, uniqueJob };
    }

    function commandResultsForTask(raw) {
        const all = parseTokens(raw);
        if ((all[0] || "").toLowerCase() !== "task") return null;

        const followUp = splitFollowUp(all);
        const rows = taskResults(followUp.tokens);
        if (followUp.error && rows.some(r => r.kind === "Execute")) {
            setCommandState({ name: "task", stage: "error", hint: followUp.error, team: self.matchedTeam(), job: self.matchedJob() });
            return [];
        }
        return rows.map((r) => {
            if (r.kind !== "Execute") {
                return followUp.suffix && r.applyText
                    ? { ...r, applyText: `${r.applyText.trimEnd()} ${followUp.suffix}` }
                    : r;
            }
            if (!followUp.radio) return r;
            const note = " · then radio log";
            return { ...r, secondary: r.secondary + note, secondaryHtml: r.secondaryHtml + note, ref: { ...r.ref, radio: true } };
        });
    }

    function taskResults(typed) {
        const tokens = foldTeamTokens(typed);

        const aTok = (tokens[1] || "").toLowerCase();
        const bTok = (tokens[2] || "").toLowerCase();

        // No args yet → show teams by default (or you can show both groups)
        if (!tokens[1]) {
            setCommandState({
                name: "task",
                stage: "team",
                hint: "task <team> <incident> (either order) — select first argument",
                team: null,
                job: null
            });

            const { teamMatches } = topMatchesForToken("");
            return _decorateResults(
                teamMatches.slice(0, 15).map(({ item: t }) => ({
                    kind: "Team",
                    ref: t.ref,
                    primary: t.primary,
                    secondary: t.secondary,
                    badge: "Team",
                    applyText: `task ${quote(t.callsign)} `
                }))
            );
        }

        const A = topMatchesForToken(aTok);

        // If only 1 arg provided, decide what user is likely entering and suggest next.
        if (!tokens[2]) {
            const aIsTeam = !!A.uniqueTeam && !A.uniqueJob;
            const aIsJob = !!A.uniqueJob && !A.uniqueTeam;

            if (aIsTeam) {
                setCommandState({
                    name: "task",
                    stage: "incident",
                    hint: `Team matched (${safeStr(A.uniqueTeam.callsign)}). Now select an incident.`,
                    team: A.uniqueTeam,
                    job: null
                });

                const { jobMatches } = topMatchesForToken("");
                return _decorateResults(
                    jobMatches.filter(({ item: j }) => !isOnIncident(A.uniqueTeam, j.ref)).slice(0, 15).map(({ item: j }) => ({
                        kind: "Incident",
                        ref: j.ref,
                        primary: j.primary,
                        secondary: j.secondary,
                        badge: "Incident",
                        applyText: `task ${quote(A.uniqueTeam.callsign)} ${quote(j.identifier)}`
                    }))
                );
            }

            if (aIsJob) {
                setCommandState({
                    name: "task",
                    stage: "team",
                    hint: `Incident matched (${safeStr(A.uniqueJob.identifier)}). Now select a team.`,
                    team: null,
                    job: A.uniqueJob
                });

                const { teamMatches } = topMatchesForToken("");
                return _decorateResults(
                    teamMatches.filter(({ item: t }) => !isOnIncident(t.ref, A.uniqueJob)).slice(0, 15).map(({ item: t }) => ({
                        kind: "Team",
                        ref: t.ref,
                        primary: t.primary,
                        secondary: t.secondary,
                        badge: "Team",
                        applyText: `task ${quote(A.uniqueJob.identifier)} ${quote(t.callsign)}`
                    }))
                );
            }

            // Ambiguous first token → show both groups, top-ranked first
            setCommandState({
                name: "task",
                stage: "command",
                hint: "First argument ambiguous — pick team or incident",
                team: null,
                job: null
            });

            const teamRows = A.teamMatches.slice(0, 8).map(({ item: t }) => ({
                kind: "Team",
                ref: t.ref,
                primary: t.primary,
                secondary: t.secondary,
                badge: "Team",
                applyText: `task ${quote(t.callsign)} `
            }));

            const jobRows = A.jobMatches.slice(0, 8).map(({ item: j }) => ({
                kind: "Incident",
                ref: j.ref,
                primary: j.primary,
                secondary: j.secondary,
                badge: "Incident",
                applyText: `task ${quote(j.identifier)} `
            }));

            return _decorateResults(teamRows.concat(jobRows));
        }

        // Two args supplied: resolve both orders.
        const B = topMatchesForToken(bTok);

        const order1 = { team: A.uniqueTeam, job: B.uniqueJob }; // a=team, b=job
        const order2 = { team: B.uniqueTeam, job: A.uniqueJob }; // a=job, b=team

        const order1Ok = !!order1.team && !!order1.job;
        const order2Ok = !!order2.team && !!order2.job;

        const doubled = [order1, order2].find(p => p.team && p.job && isOnIncident(p.team, p.job));
        if (doubled) {
            const { team, job } = doubled;
            setCommandState({ name: "task", stage: "error", hint: `${safeStr(team.callsign)} is already tasked to ${safeStr(job.identifier)}.`, team, job });
            return [];
        }

        if (order1Ok && !order2Ok) {
            setCommandState({ name: "task", stage: "ready", hint: TASK_HINT, team: order1.team, job: order1.job });
            return _decorateResults(taskRows([order1]));
        }

        if (order2Ok && !order1Ok) {
            setCommandState({ name: "task", stage: "ready", hint: TASK_HINT, team: order2.team, job: order2.job });
            return _decorateResults(taskRows([order2]));
        }

        if (order1Ok && order2Ok) {
            // Very rare (token A matches both uniquely etc). Force explicit choice.
            setCommandState({
                name: "task",
                stage: "error",
                hint: "Both orders valid — choose the intended pairing below",
                team: null,
                job: null
            });

            return _decorateResults(taskRows([order1]).concat(taskRows([order2])));
        }

        // Not resolvable yet: show suggestions based on what's missing.
        // If A looks like team, suggest incidents filtered by bTok; else if A looks like incident, suggest teams; else show both.
        const aLooksTeam = A.teamMatches[0]?.score > (A.jobMatches[0]?.score ?? -1e9);
        const aLooksJob = A.jobMatches[0]?.score > (A.teamMatches[0]?.score ?? -1e9);

        if (aLooksTeam) {
            setCommandState({
                name: "task",
                stage: "incident",
                hint: "Select an incident (or refine incident token)",
                team: A.uniqueTeam || null,
                job: null
            });

            const rows = B.jobMatches.filter(({ item: j }) => !A.uniqueTeam || !isOnIncident(A.uniqueTeam, j.ref)).slice(0, 15).map(({ item: j }) => ({
                kind: "Incident",
                ref: j.ref,
                primary: j.primary,
                secondary: j.secondary,
                badge: "Incident",
                applyText: `task ${quote((A.uniqueTeam || A.teamMatches[0]?.item?.ref)?.callsign || "")} ${quote(j.identifier)}`.trim()
            }));

            return _decorateResults(rows);
        }

        if (aLooksJob) {
            setCommandState({
                name: "task",
                stage: "team",
                hint: "Select a team (or refine team token)",
                team: null,
                job: A.uniqueJob || null
            });

            const rows = B.teamMatches.filter(({ item: t }) => !A.uniqueJob || !isOnIncident(t.ref, A.uniqueJob)).slice(0, 15).map(({ item: t }) => ({
                kind: "Team",
                ref: t.ref,
                primary: t.primary,
                secondary: t.secondary,
                badge: "Team",
                applyText: `task ${quote((A.uniqueJob || A.jobMatches[0]?.item?.ref)?.identifier || "")} ${quote(t.callsign)}`.trim()
            }));

            return _decorateResults(rows);
        }

        setCommandState({
            name: "task",
            stage: "command",
            hint: "Both tokens ambiguous — pick team/incident from suggestions",
            team: null,
            job: null
        });

        const teamRows = B.teamMatches.slice(0, 8).map(({ item: t }) => ({
            kind: "Team",
            ref: t.ref,
            primary: t.primary,
            secondary: t.secondary,
            badge: "Team",
            applyText: `task ${quote(t.callsign)} ${tokens[2] || ""}`.trimEnd() + (tokens[2] ? "" : " ")
        }));

        const jobRows = B.jobMatches.slice(0, 8).map(({ item: j }) => ({
            kind: "Incident",
            ref: j.ref,
            primary: j.primary,
            secondary: j.secondary,
            badge: "Incident",
            applyText: `task ${quote(j.identifier)} ${tokens[2] || ""}`.trimEnd() + (tokens[2] ? "" : " ")
        }));

        return _decorateResults(teamRows.concat(jobRows));
    }

    function commandResultsForLog(raw) {
        const tokens = parseTokens(raw);
        const cmd = (tokens[0] || "").toLowerCase();
        if (cmd !== "log") return null;

        const aTok = (tokens[1] || "").toLowerCase();

        // No incident yet → show incident suggestions
        if (!tokens[1]) {
            setCommandState({
                name: "log",
                stage: "incident",
                hint: "log <incident> — select an incident",
                team: null,
                job: null
            });

            const { jobMatches } = topMatchesForToken("");
            return _decorateResults(
                jobMatches.slice(0, 15).map(({ item: j }) => ({
                    kind: "Incident",
                    ref: j.ref,
                    primary: j.primary,
                    secondary: j.secondary,
                    badge: "Incident",
                    applyText: `log ${quote(j.identifier)}`
                }))
            );
        }

        const A = topMatchesForToken(aTok);

        // Unique match → ready to run
        if (A.uniqueJob) {
            setCommandState({
                name: "log",
                stage: "ready",
                hint: "Press Enter to open Ops Log.",
                team: null,
                job: A.uniqueJob
            });

            return _decorateResults([{
                kind: "Execute",
                ref: { cmd: "log", job: A.uniqueJob },
                primary: `Ops Log — ${safeStr(A.uniqueJob.identifier)}`,
                secondary: "Open new Ops Log modal",
                badge: "Create Log",
                applyText: null
            }]);
        }

        // Not unique → show filtered incident suggestions
        setCommandState({
            name: "log",
            stage: "incident",
            hint: "Select an incident (or refine token)",
            team: null,
            job: null
        });

        return _decorateResults(
            A.jobMatches.slice(0, 15).map(({ item: j }) => ({
                kind: "Incident",
                ref: j.ref,
                primary: j.primary,
                secondary: j.secondary,
                badge: "Incident",
                applyText: `log ${quote(j.identifier)}`
            }))
        );
    }

    function commandResultsForMsg(raw) {
        const tokens = parseTokens(raw);
        const cmd = (tokens[0] || "").toLowerCase();
        if (cmd !== "msg") return null;

        // Callsigns can contain spaces, so the whole remainder is the team token
        const aTok = tokens.slice(1).join(" ").toLowerCase();

        const teamRow = (t) => ({
            kind: "Team",
            ref: t.ref,
            primary: t.primary,
            secondary: t.secondary,
            badge: "Team",
            applyText: `msg ${quote(t.callsign)}`
        });

        // No team yet → show team suggestions
        if (!aTok) {
            setCommandState({
                name: "msg",
                stage: "team",
                hint: "msg <team> — select a team",
                team: null,
                job: null
            });

            const { teamMatches } = topMatchesForToken("");
            return _decorateResults(teamMatches.slice(0, 15).map(({ item }) => teamRow(item)));
        }

        const A = topMatchesForToken(aTok);

        // Unique match → ready to run
        if (A.uniqueTeam) {
            setCommandState({
                name: "msg",
                stage: "ready",
                hint: "Press Enter to SMS the team.",
                team: A.uniqueTeam,
                job: null
            });

            return _decorateResults([{
                kind: "Execute",
                ref: { cmd: "msg", team: A.uniqueTeam },
                primary: `SMS — ${safeStr(A.uniqueTeam.callsign)}`,
                secondary: "Open Send SMS modal for the team",
                badge: "Send SMS",
                applyText: null
            }]);
        }

        // Not unique → show filtered team suggestions
        setCommandState({
            name: "msg",
            stage: "team",
            hint: "Select a team (or refine token)",
            team: null,
            job: null
        });

        return _decorateResults(A.teamMatches.slice(0, 15).map(({ item }) => teamRow(item)));
    }

    /**
     * Shared parser for commands that take a team and an incident in either
     * order (radio and the status commands). `jobsForTeam`/`teamsForJob` give
     * the other side's tasked matches, listed first; with `onlyTasked` nothing
     * else is offered. `noTaskedHint` explains an empty onlyTasked list;
     * `blockedHint(team, job)` returns a reason the pair can't run, or null.
     * `suffixes` allows what a status command takes after the pair (minutes,
     * "? radio"), and `estimate` ("eta"/"etc") names what the minutes set.
     * With `singleRow`, one side is enough to run the command.
     */
    function teamJobCommand(name, { readyHint, executeRow, jobsForTeam, teamsForJob, onlyTasked = false, noTaskedHint = () => "", blockedHint = () => null, estimate = null, suffixes = false, singleRow = null, usage = `${name} <team> <incident>` }) {
        // Tasked-first ordering; with onlyTasked the untasked rest is dropped
        const split = (items, preferred) => {
            const pref = [];
            const rest = [];
            for (const x of items) (preferred.has(safeId(x.ref)) ? pref : rest).push(x);
            return onlyTasked ? pref : pref.concat(rest);
        };

        const noTaskedState = (team, job) => setCommandState({
            name,
            stage: "error",
            hint: noTaskedHint(team, job),
            team,
            job
        });

        return function (raw) {
            let tokens = parseTokens(raw);
            const cmd = (tokens[0] || "").toLowerCase();
            if (cmd !== name) return null;
            const followUp = suffixes ? splitFollowUp(tokens) : { tokens, suffix: "" };
            tokens = foldTeamTokens(followUp.tokens);
            // anything after the team and incident (the optional minutes)
            const extra = suffixes ? parseMinutes(tokens.slice(3)) : { suffix: "" };
            const suffix = [extra.suffix, followUp.suffix].filter(Boolean).join(" ");
            if (estimate) {
                const label = estimate.toUpperCase();
                self.minutesChip(extra.minutes ? `${label} ${estimatePreview(extra.minutes)}` : `${label} mins (optional)`);
                self.minutesChipCss(extra.minutes ? "bg-success" : "spotlight-chip-optional");
            }
            // keep them when a suggestion rewrites the query
            const withSuffix = (rows) => rows.map((r) => r.applyText && suffix
                ? { ...r, applyText: `${r.applyText.trimEnd()} ${suffix}` }
                : r);
            const decorate = (rows) => _decorateResults(withSuffix(rows));

            const aTok = (tokens[1] || "").toLowerCase();
            const bTok = (tokens[2] || "").toLowerCase();

            // no args -> teams first (same UX as task)
            if (!tokens[1]) {
                setCommandState({
                    name,
                    stage: "team",
                    hint: `${usage} (either order) — select first argument`,
                    team: null,
                    job: null
                });

                const { teamMatches } = topMatchesForToken("");
                return decorate(
                    teamMatches.slice(0, 15).map(({ item: t }) => ({
                        kind: "Team",
                        ref: t.ref,
                        primary: t.primary,
                        secondary: t.secondary,
                        badge: "Team",
                        applyText: `${name} ${quote(t.callsign)} `
                    }))
                );
            }

            const A = topMatchesForToken(aTok);

            // the command can run with just this side: offer that first
            const oneSide = (team, job) => {
                self.optionalSide(team ? "incident" : "team");
                setCommandState({
                    name,
                    stage: "ready",
                    hint: `${readyHint} Or pick ${team ? "an incident" : "a team"}.`,
                    team,
                    job
                });
                return { kind: "Execute", ...singleRow(team, job), ref: { cmd: name, team, job }, applyText: null };
            };

            // one arg only -> decide likely side and show other-side suggestions with tasking-first ordering
            if (!tokens[2]) {
                const aIsTeam = !!A.uniqueTeam && !A.uniqueJob;
                const aIsJob = !!A.uniqueJob && !A.uniqueTeam;

                if (aIsTeam) {
                    const team = A.uniqueTeam;

                    setCommandState({
                        name,
                        stage: "incident",
                        hint: `Team matched (${safeStr(team.callsign)}). Now select an incident.`,
                        team,
                        job: null
                    });

                    const preferred = new Set(jobsForTeam(team, extra).map(j => safeId(j)));
                    const { jobMatches } = topMatchesForToken(""); // allow anything

                    const ordered = split(jobMatches.map(({ item }) => item), preferred);
                    if (!ordered.length && !singleRow) { noTaskedState(team, null); return []; }

                    const rows = ordered.slice(0, 20).map((j) => ({
                        kind: "Incident",
                        ref: j.ref,
                        primary: j.primary,
                        secondary: j.secondary,
                        ...(preferred.has(safeId(j.ref)) ? taskingStatusBadge(team, j.ref) : { badge: "Incident" }),
                        applyText: `${name} ${quote(team.callsign)} ${quote(j.identifier)}`
                    }));

                    return decorate(singleRow ? [oneSide(team, null), ...rows] : rows);
                }

                if (aIsJob) {

                    setCommandState({
                        name,
                        stage: "team",
                        hint: `Incident matched (${safeStr(A.uniqueJob.identifier)}). Now select a team.`,
                        team: null,
                        job: A.uniqueJob
                    });

                    const preferred = new Set(teamsForJob(A.uniqueJob, extra).map(t => safeId(t)));
                    const { teamMatches } = topMatchesForToken(""); // allow anything

                    const ordered = split(teamMatches.map(({ item }) => item), preferred);
                    if (!ordered.length && !singleRow) { noTaskedState(null, A.uniqueJob); return []; }

                    const rows = ordered.slice(0, 20).map((t) => ({
                        kind: "Team",
                        ref: t.ref,
                        primary: t.primary,
                        secondary: t.secondary,
                        ...(preferred.has(safeId(t.ref)) ? taskingStatusBadge(t.ref, A.uniqueJob) : { badge: "Team" }),
                        applyText: `${name} ${quote(A.uniqueJob.identifier)} ${quote(t.callsign)}`
                    }));

                    return decorate(singleRow ? [oneSide(null, A.uniqueJob), ...rows] : rows);
                }

                // ambiguous first token -> show both lists (no special ordering yet)
                setCommandState({
                    name,
                    stage: "command",
                    hint: "Pick a team or incident",
                    team: null,
                    job: null
                });

                const teamRows = A.teamMatches.slice(0, 8).map(({ item: t }) => ({
                    kind: "Team",
                    ref: t.ref,
                    primary: t.primary,
                    secondary: t.secondary,
                    badge: "Team",
                    applyText: `${name} ${quote(t.callsign)} `

                }));

                const jobRows = A.jobMatches.slice(0, 8).map(({ item: j }) => ({
                    kind: "Incident",
                    ref: j.ref,
                    primary: j.primary,
                    secondary: j.secondary,
                    badge: "Incident",
                    applyText: `${name} ${quote(j.identifier)} `

                }));

                return decorate(teamRows.concat(jobRows));
            }

            // two args -> resolve either order like task, execute when both unique
            const B = topMatchesForToken(bTok);

            const team = A.uniqueTeam || B.uniqueTeam || null;
            const job = A.uniqueJob || B.uniqueJob || null;

            if (team && job) {
                const blocked = blockedHint(team, job, extra) || followUp.error;
                if (blocked) {
                    setCommandState({ name, stage: "error", hint: blocked, team, job });
                    return [];
                }

                setCommandState({
                    name,
                    stage: "ready",
                    hint: typeof readyHint === "function" ? readyHint(team, job, extra) : readyHint,
                    team,
                    job
                });

                const row = executeRow(team, job, extra);
                return decorate([{
                    kind: "Execute",
                    ...row,
                    secondary: followUp.radio ? `${row.secondary} · then radio log` : row.secondary,
                    ref: { cmd: name, team, job, ...row.ref, ...(followUp.radio ? { radio: true } : {}) },
                    applyText: null
                }]);
            }

            // not resolvable yet -> whichever side is known, reorder suggestions with tasked-first
            if (team && !job) {
                setCommandState({
                    name,
                    stage: "incident",
                    hint: "Select an incident (tasked ones are shown first)",
                    team,
                    job: null
                });

                const preferred = new Set(jobsForTeam(team, extra).map(j => safeId(j)));
                const { jobMatches } = topMatchesForToken(bTok);

                return decorate(
                    split(jobMatches.map(({ item }) => item), preferred).slice(0, 20).map((j) => ({
                        kind: "Incident",
                        ref: j.ref,
                        primary: j.primary,
                        secondary: j.secondary,
                        ...(preferred.has(safeId(j.ref)) ? taskingStatusBadge(team, j.ref) : { badge: "Incident" }),
                        applyText: `${name} ${quote(team.callsign)} ${quote(j.identifier)}`
                    }))
                );
            }

            if (job && !team) {
                setCommandState({
                    name,
                    stage: "team",
                    hint: "Select a team (tasked ones are shown first)",
                    team: null,
                    job
                });

                const preferred = new Set(teamsForJob(job, extra).map(t => safeId(t)));
                const { teamMatches } = topMatchesForToken(bTok);

                return decorate(
                    split(teamMatches.map(({ item }) => item), preferred).slice(0, 20).map((t) => ({
                        kind: "Team",
                        ref: t.ref,
                        primary: t.primary,
                        secondary: t.secondary,
                        ...(preferred.has(safeId(t.ref)) ? taskingStatusBadge(t.ref, job) : { badge: "Team" }),
                        applyText: `${name} ${quote(job.identifier)} ${quote(t.callsign)}`
                    }))
                );
            }

            // still ambiguous -> show both token suggestions
            setCommandState({
                name,
                stage: "command",
                hint: "Both tokens ambiguous — pick team/incident",
                team: null,
                job: null
            });

            const teamRows = B.teamMatches.slice(0, 8).map(({ item: t }) => ({
                kind: "Team",
                ref: t.ref,
                primary: t.primary,
                secondary: t.secondary,
                badge: "Team",
                applyText: `${name} ${quote(t.callsign)} ${tokens[2] || ""}`.trimEnd() + (tokens[2] ? "" : " ")
            }));

            const jobRows = B.jobMatches.slice(0, 8).map(({ item: j }) => ({
                kind: "Incident",
                ref: j.ref,
                primary: j.primary,
                secondary: j.secondary,
                badge: "Incident",
                applyText: `${name} ${quote(j.identifier)} ${tokens[2] || ""}`.trimEnd() + (tokens[2] ? "" : " ")
            }));

            return decorate(teamRows.concat(jobRows));
        };
    }

    const commandResultsForRadio = teamJobCommand("radio", {
        readyHint: "Press Enter to open Radio Log.",
        singleRow: (team, job) => ({
            primary: `Radio Log — ${safeStr(team ? team.callsign : job.identifier)}`,
            secondary: team ? "No incident" : "No team",
            badge: "Create Log"
        }),
        executeRow: (team, job) => ({
            primary: `Radio Log — ${safeStr(team.callsign)} / ${safeStr(job.identifier)}`,
            secondary: "Open radio log modal",
            badge: "Create Log"
        }),
        jobsForTeam: getTaskedJobsForTeam,
        teamsForJob: getTaskedTeamsForJob
    });

    function statusCommand(command) {
        const { name, label, estimate } = command;
        const actionable = (ts) => !!planStatusChange(ts, command);
        const planFor = (team, job) => {
            const tasking = findTasking(team, job, actionable);
            return tasking ? { tasking, plan: planStatusChange(tasking, command) } : null;
        };

        return teamJobCommand(name, {
            estimate,
            suffixes: true,
            usage: `${name} <team> <incident>${estimate ? " [minutes]" : ""}`,
            onlyTasked: true,
            jobsForTeam: (team) => getTaskedJobsForTeam(team).filter(j => findTasking(team, j, actionable)),
            teamsForJob: (job) => getTaskedTeamsForJob(job).filter(t => findTasking(t, job, actionable)),
            noTaskedHint: (team, job) => team
                ? `${safeStr(team.callsign)} has no tasking that can be set ${label}.`
                : `${safeStr(job.identifier)} has no team that can be set ${label}.`,
            blockedHint: (team, job, extra) => {
                if (extra.suffix && !estimate) return `${name} only takes a team and an incident.`;
                if (extra.error) return extra.error;
                const found = planFor(team, job);
                if (!found) return `${safeStr(team.callsign)} has no tasking on ${safeStr(job.identifier)} that can be set ${label}.`;
                if (found.plan.kind === "estimate" && !extra.minutes) {
                    return `${safeStr(team.callsign)} is already ${label}. Type the minutes to change the ${estimate.toUpperCase()}.`;
                }
                return null;
            },
            readyHint: (team, job) => {
                const kind = planFor(team, job)?.plan.kind;
                if (kind === "calloff") return "Press Enter to call off the team.";
                if (kind === "complete") return "Press Enter to complete the tasking in Beacon.";
                if (kind === "correction") return "Going back a status: press Enter twice to confirm.";
                return "Press Enter to send to Beacon.";
            },
            executeRow: (team, job, extra) => {
                const { plan } = planFor(team, job);
                const eta = extra.minutes ? `${estimate.toUpperCase()} ${estimatePreview(extra.minutes)}` : "";
                let secondary;
                if (plan.kind === "calloff") secondary = "Open call off dialog";
                else if (plan.kind === "complete") secondary = "Open completion in Beacon";
                else if (plan.kind === "estimate") secondary = `Change ${eta}`;
                else if (plan.kind === "correction") {
                    secondary = [`Setting to ${label}`, eta].filter(Boolean).join(" · ");
                } else secondary = eta || (estimate ? `No ${estimate.toUpperCase()}` : "Set now");
                return {
                    primary: `${label} — ${safeStr(team.callsign)} / ${safeStr(job.identifier)}`,
                    secondary,
                    badge: `> ${label}`,
                    badgeClass: statusColorClass(command.key),
                    ref: { kind: plan.kind, minutes: extra.minutes }
                };
            }
        });
    }

    const statusCommandResults = STATUS_COMMANDS.map(statusCommand);

    /**
     * `task` and the status commands with a comma list: several teams and
     * incidents to task, or several teams on one incident to set a status.
     */
    function commandResultsForList(raw) {
        const name = (parseTokens(raw)[0] || "").toLowerCase().replace(/,+$/, "");
        const command = findStatusCommand(name);
        if ((name !== "task" && !command) || !hasList(raw)) return null;

        const { args, open, followUp } = splitLists(raw);
        const [first = [], second = [], ...rest] = args;
        const extra = command ? parseMinutes(rest.flat()) : { minutes: null, error: null };
        if (command?.estimate) {
            const label = command.estimate.toUpperCase();
            self.minutesChip(extra.minutes ? `${label} ${estimatePreview(extra.minutes)}` : `${label} mins (optional)`);
            self.minutesChipCss(extra.minutes ? "bg-success" : "spotlight-chip-optional");
        }

        const match = (item) => {
            const m = topMatchesForToken(item.toLowerCase());
            return { text: item, team: m.uniqueTeam, job: m.uniqueJob };
        };
        const lists = [first.map(match), second.map(match)];
        // either order: the first argument is the incidents if that's all that fits
        const fits = (list, side) => list.every(x => x[side]);
        const vote = (list) => list.reduce((n, x) => n + (x.team && !x.job ? 1 : 0) - (x.job && !x.team ? 1 : 0), 0);
        const flipped = vote(lists[0]) - vote(lists[1]) < 0;
        const sides = flipped ? ["job", "team"] : ["team", "job"];
        const picked = (side) => uniqById(lists[sides.indexOf(side)].map(x => x[side]).filter(Boolean), safeId);
        const teams = picked("team");
        const jobs = picked("job");
        const tokens = [name, ...first, ...second];

        const fail = (hint) => {
            setCommandState({ name, stage: "error", hint, team: teams[0], job: jobs[0], teams, jobs });
            return [];
        };

        if (command && !TAKES_LIST.includes(name)) return fail(`${name} takes one team and one incident at a time.`);
        if (command && lists[sides.indexOf("job")].length > 1) return fail(`${name} takes one incident, with one or more teams.`);
        const actionable = (ts) => !!planStatusChange(ts, command);
        // a team already in that status doesn't stop the others being set
        const isThere = (team, job) => !!findTasking(team, job,
            ts => !ts.cannotUpdateStatus() && ts.currentStatus() === command.key);
        const canJoin = (team, job) => !!findTasking(team, job, actionable) || isThere(team, job);

        // the item still to be matched: one that isn't, else the one about to be typed
        let slot = null;
        for (let i = 0; i < 2 && !slot; i++) {
            const at = lists[i].findIndex(x => !x[sides[i]]);
            if (at !== -1) slot = { i, at };
        }
        if (!slot && open) slot = { i: second.length ? 1 : 0, at: (second.length ? second : first).length };
        if (!slot && !second.length) slot = { i: 1, at: 0 };

        if (slot) {
            const side = sides[slot.i];
            const typed = (slot.i ? second : first)[slot.at] || "";
            const stage = side === "team" ? "team" : "incident";
            const matches = topMatchesForToken(typed.toLowerCase());
            const chosen = side === "team" ? teams : jobs;
            const found = (side === "team" ? matches.teamMatches : matches.jobMatches)
                .map(x => x.item)
                .filter(x => !chosen.includes(x.ref))
                // tasking several: nothing that any of the other side is already on
                .filter(x => command || (side === "team"
                    ? !jobs.some(j => isOnIncident(x.ref, j))
                    : !teams.some(t => isOnIncident(t, x.ref))))
                .filter(x => !command || (side === "team"
                    ? (jobs.length ? jobs : getTaskedJobsForTeam(x.ref)).some(j => canJoin(x.ref, j))
                    : (teams.length ? teams : getTaskedTeamsForJob(x.ref)).every(t => canJoin(t, x.ref))
                        && (teams.length ? teams : getTaskedTeamsForJob(x.ref)).some(t => findTasking(t, x.ref, actionable))))
                .slice(0, 15);
            if (!found.length) {
                return fail(typed
                    ? `No ${stage} to choose for "${typed}". Separate teams from incidents with a space.`
                    : command && side === "job"
                        ? "No incident has all of those teams tasked and ready for that status."
                        : command ? `No ${stage} to choose.`
                        : `No ${stage} to choose that isn't already tasked.`);
            }
            setCommandState({ name, stage, hint: `Select ${side === "team" ? "a team" : "an incident"}`, team: teams[0], job: jobs[0], teams, jobs });
            return _decorateResults(found.map((x) => {
                const next = [[...first], [...second]];
                next[slot.i][slot.at] = side === "team" ? x.callsign : x.identifier;
                const text = next.filter(l => l.length).map(l => l.map(quote).join(",")).join(" ");
                return {
                    kind: side === "team" ? "Team" : "Incident",
                    ref: x.ref,
                    primary: x.primary,
                    secondary: x.secondary,
                    badge: side === "team" ? "Team" : "Incident",
                    // setting a status: show where the taskings are up to
                    ...(command && side === "job" && teams.length ? teamsStatusBadge(teams, x.ref) : {}),
                    ...(command && side === "team" && jobs.length ? taskingStatusBadge(x.ref, jobs[0]) : {}),
                    applyText: [name, text, ...rest.flat(), followUp].filter(Boolean).join(" ") + (next[1].length ? "" : " "),
                };
            }), tokens);
        }

        // unreachable unless an argument mixes the two
        if (!fits(lists[0], sides[0]) || !fits(lists[1], sides[1])) return fail("Separate teams from incidents with a space.");
        if (followUp) return fail("? radio works with one team and one incident.");
        if (!command && rest.length) return fail("task only takes teams and incidents.");

        const teamNames = teams.map(t => safeStr(t.callsign)).join(", ");
        const jobNames = jobs.map(j => safeStr(j.identifier)).join(", ");

        if (!command) {
            const pairs = jobs.flatMap(job => teams.map(team => ({ team, job })));
            const doubled = pairs.find(p => isOnIncident(p.team, p.job));
            if (doubled) return fail(`${safeStr(doubled.team.callsign)} is already tasked to ${safeStr(doubled.job.identifier)}.`);
            setCommandState({ name, stage: "ready", hint: TASK_HINT, team: teams[0], job: jobs[0], teams, jobs });
            return _decorateResults(taskRows(pairs), tokens);
        }

        const job = jobs[0];
        const label = command.label;
        if (extra.suffix && !command.estimate) return fail(`${name} only takes teams and an incident.`);
        if (extra.error) return fail(extra.error);
        const plans = teams.map((team) => {
            const tasking = findTasking(team, job, actionable);
            let plan = tasking && planStatusChange(tasking, command);
            // already there: only the minutes would change anything
            if (plan?.kind === "estimate" && !extra.minutes) plan = null;
            return { team, plan, there: !plan && isThere(team, job) };
        });
        const unable = plans.find(p => !p.plan && !p.there);
        if (unable) return fail(`${safeStr(unable.team.callsign)} has no tasking on ${safeStr(job.identifier)} that can be set ${label}.`);
        const changing = plans.filter(p => p.plan);
        const skipped = plans.filter(p => p.there).map(p => safeStr(p.team.callsign)).join(", ");
        if (!changing.length) {
            return fail(command.estimate
                ? `${skipped} already ${label}. Type the minutes to change the ${command.estimate.toUpperCase()}.`
                : `${skipped} already ${label}.`);
        }

        const correction = changing.some(p => p.plan.kind === "correction");
        const eta = extra.minutes ? `${command.estimate.toUpperCase()} ${estimatePreview(extra.minutes)}` : "";
        let secondary = eta || (command.estimate ? `No ${command.estimate.toUpperCase()}` : "Set now");
        if (correction) secondary = [`Setting to ${label}`, eta].filter(Boolean).join(" · ");
        const calloff = changing.every(p => p.plan.kind === "calloff");
        if (calloff) secondary = "Open call off dialog";
        if (skipped) secondary += ` · ${skipped} already ${label}`;
        setCommandState({
            name,
            stage: "ready",
            hint: calloff ? "Press Enter to call off the teams."
                : correction ? "Going back a status: press Enter twice to confirm." : "Press Enter to send to Beacon.",
            team: teams[0], job, teams, jobs,
        });
        return _decorateResults([{
            kind: "Execute",
            ref: { cmd: name, teams: changing.map(p => p.team), job, kinds: changing.map(p => p.plan.kind), minutes: extra.minutes },
            // the same warning as while picking the incident
            pills: teamsStatusBadge(teams, job).pills,
            primary: `${label} — ${teamNames} / ${jobNames}`,
            secondary,
            badge: `> ${label}`,
            badgeClass: statusColorClass(command.key),
            applyText: null,
        }], tokens);
    }

    function commandResultsForFind(raw) {
        const tokens = parseTokens(raw);
        const cmd = (tokens[0] || "").toLowerCase();
        if (cmd !== "find") return null;

        const query = tokens.slice(1).join(" ");
        if (!query.trim()) {
            setCommandState({
                name: "find",
                stage: "asset",
                hint: "find <callsign> — type an asset's callsign, PSN ID or satellite ID",
                team: null,
                job: null
            });
            return [];
        }

        const matches = findAssetsByCallsign(rootVm.trackableAssets?.() || [], query);
        if (!matches.length) {
            setCommandState({
                name: "find",
                stage: "error",
                hint: `No trackable asset matches "${query}".`,
                team: null,
                job: null
            });
            return [];
        }

        setCommandState({
            name: "find",
            stage: "ready",
            hint: "Press Enter to zoom to the highlighted asset.",
            team: null,
            job: null
        });

        return _decorateResults(matches.map((a) => {
            const code = assetCapabilityCode(a);
            const capability = assetCapabilityName(a) + (code ? ` (${code})` : "");
            const radioId = safeStr(a.radioId);
            const seen = safeStr(a.lastSeenJustAgoText);
            return {
                kind: "Execute",
                ref: { cmd: "find", asset: a },
                primary: safeStr(a.name),
                secondary: [capability, safeStr(a.resourceType), safeStr(a.entity),
                    radioId ? `PSN ${radioId}` : "", seen ? `seen ${seen}` : ""].filter(Boolean).join(" · "),
                badge: code || "Asset",
                applyText: null
            };
        }), parseTokens(query));
    }

    // the query the results on screen were built from, and the one waiting on a
    // second Enter to confirm going back a status
    let searchedQuery = null;
    let confirmQuery = null;

    function runSearch() {
        const raw = (self.query() || "");
        clearTimeout(timer); // a pending debounce would only undo a confirm
        searchedQuery = raw;
        self.minutesChip("");
        self.optionalSide("");
        confirmQuery = null;

        // Autocomplete for partial command keywords
        const commandKeywords = SPOTLIGHT_COMMANDS.map(c => c.name);
        const q = raw.trim().toLowerCase();
        let autocompleteResults = [];
        if (q && !raw.includes(" ")) {
            const suggestions = [];
            for (const cmd of commandKeywords) {
                if (cmd.startsWith(q) && cmd !== q) {
                    suggestions.push({
                        kind: "Autocomplete",
                        ref: { cmd },
                        primary: `Complete command: ${cmd}`,
                        secondary: "Press Enter to autocomplete",
                        badge: "Command",
                        applyText: cmd + " "
                    });
                }
            }
            autocompleteResults = _decorateResults(suggestions);
        }

        const cmdResults =
            commandResultsForList(raw) ||
            commandResultsForTask(raw) ||
            commandResultsForLog(raw) ||
            commandResultsForRadio(raw) ||
            statusCommandResults.reduce((found, results) => found || results(raw), null) ||
            commandResultsForFind(raw) ||
            commandResultsForMsg(raw);

        if (cmdResults) {
            // Prepend autocomplete suggestions if present
            self.results(autocompleteResults.concat(cmdResults));
            setActiveByIndex(0);
            return;
        }

        resetCommandState();

        const scored = [];
        const searchTokens = parseTokens(q);

        const consider = (x) => {
            // Every token must match (AND logic), using word-boundary for alpha tokens
            let totalScore = 0;
            for (const tok of searchTokens) {
                const s = scoreMatch(x.searchText, tok.toLowerCase());
                if (s === null) return; // token not found → skip
                totalScore += s;
            }
            scored.push({ ...x, score: totalScore });
        };

        jobIndex.forEach(consider);
        teamIndex.forEach(consider);

        scored.sort((a, b) => b.score - a.score);

        const decorated = _decorateResults(scored.slice(0, 20), searchTokens);
        let finalResults = autocompleteResults.concat(decorated);

        // Add "no results" message if empty
        if (finalResults.length === 0 && q) {
            finalResults = _decorateResults([{
                kind: "No Results",
                ref: null,
                primary: "No results found",
                secondary: `Try searching for teams, incidents, or use commands: ${SPOTLIGHT_COMMANDS.map(c => c.name).join(", ")}. Type ? for help`,
                badge: "",
                applyText: null
            }]);
        }

        self.results(finalResults);

        // Reset scroll to top so the list doesn't jump around while typing
        const container = document.querySelector('#spotlightResults');
        if (container) container.scrollTop = 0;

        setActiveByIndex(0);
    }


    self.query.subscribe(scheduleSearch);

    // The Ops/Radio Log dialog, for a team, an incident or both. It finds the
    // tasking from the two, so the status change / Task Team options work too.
    function openRadio(teamVm, jobVm) {
        rootVm.openRadioOpsLogModal?.({ job: jobVm || null, teamCallsign: teamVm ? safeStr(teamVm.callsign) : "" });
    }

    // for a "? radio" that follows something with its own dialog or request
    function openRadioNext(teamVm, jobVm) {
        const open = () => openRadio(teamVm, jobVm);
        if (rootVm.afterModalsHidden) rootVm.afterModalsHidden(open);
        else open();
    }

    // no confirmation: picking the Task or Task & SMS row is the choice
    function executeTask({ pairs, sms, radio }) {
        rootVm._closeSpotlight?.();
        const [{ team, job }] = pairs; // "? radio" is only offered for one
        rootVm.taskTeams?.(pairs, { sms, ...(radio ? { onTasked: () => openRadioNext(team, job) } : {}) });
    }

    function executeLog(jobVm) {
        if (!jobVm) return;
        rootVm._closeSpotlight?.();
        rootVm.attachNewOpsLogModal?.(jobVm);
    }

    function executeFind(asset) {
        if (!asset) return;
        rootVm._closeSpotlight?.();
        rootVm.focusTrackableAsset?.(asset);
    }

    function executeMsg(teamVm) {
        if (!teamVm) return;
        rootVm._closeSpotlight?.();
        rootVm.attachSendSMSModal?.([], teamVm);
    }

    // resolves true once the change is in Beacon
    async function sendStatus(command, tasking, plan, draft) {
        const team = tasking.team;
        const job = ko.unwrap(tasking.job);
        const who = escapeHtml(`${safeStr(team.callsign)} on ${safeStr(job.identifier)}`);
        const { action, payload } = tasking.buildStatusChange(draft);
        const done = () => showAlert(plan.kind === "estimate"
            ? `${command.estimate.toUpperCase()} updated for ${who}.`
            : `${who} set ${command.label}.`, "success", 4000);

        try {
            await rootVm.applyTaskingStatusChange(tasking, action, payload);
            done();
            return true;
        } catch (err) {
            console.error("Spotlight status change failed:", err);
            // an estimate-only change leaves the status as it was, so a reload can't confirm it
            if (isUncertainFailure(err) && await rootVm.reloadJobTaskings?.(job)) {
                ko.tasks.runEarly();
                // Beacon's status name for a call off isn't the action's name
                const now = command.key === "CallOff" ? "CalledOff" : command.key;
                if (plan.kind !== "estimate" && tasking.currentStatus() === now) { done(); return true; }
            }
            showAlert(`Failed to set ${command.label} for ${who}: ${escapeHtml(describeBeaconError(err))}`, "danger", 8000);
            return false;
        }
    }

    function executeStatus({ cmd, team, job, kind, minutes, radio }) {
        const command = findStatusCommand(cmd);
        // checked again here: the team may have moved on since the row was shown
        const tasking = findTasking(team, job, ts => !!planStatusChange(ts, command));
        const plan = tasking && planStatusChange(tasking, command);
        if (!plan || plan.kind !== kind) {
            runSearch();
            return;
        }

        if (plan.kind === "correction" && confirmQuery !== self.query()) {
            confirmQuery = self.query();
            self.commandHint(`Press Enter again to set ${command.label}. This removes ${plan.correction.removes}.`);
            return;
        }

        rootVm._closeSpotlight?.();
        const thenRadio = (ok) => { if (ok && radio) openRadioNext(team, job); };

        if (plan.kind === "calloff") {
            // with a follow-up, send from here so we know whether it landed
            const send = async (reason) => thenRadio(await sendStatus(command, tasking, plan, { newStatus: "CallOff", reason }));
            rootVm.attachCallOffModal?.(tasking, radio ? { send } : {});
        } else if (plan.kind === "complete") {
            tasking.openCompletionInBeacon();
            thenRadio(true);
        } else {
            sendStatus(command, tasking, plan, statusDraft(tasking, command, plan, minutes)).then(thenRadio);
        }
    }

    // Several teams on one incident, one at a time so each reports for itself.
    async function executeStatusList({ cmd, teams, job, kinds, minutes }) {
        const command = findStatusCommand(cmd);
        const changes = teams.map((team) => {
            const tasking = findTasking(team, job, ts => !!planStatusChange(ts, command));
            return { tasking, plan: tasking && planStatusChange(tasking, command) };
        });
        if (changes.some((c, i) => c.plan?.kind !== kinds[i])) {
            runSearch();
            return;
        }

        if (kinds.includes("correction") && confirmQuery !== self.query()) {
            confirmQuery = self.query();
            const removes = changes
                .map((c, i) => c.plan.correction ? `${safeStr(teams[i].callsign)}: ${c.plan.correction.removes}` : "")
                .filter(Boolean).join("; ");
            self.commandHint(`Press Enter again to set ${command.label}. This removes ${removes}.`);
            return;
        }

        rootVm._closeSpotlight?.();
        const sendAll = async (draft) => {
            for (const { tasking, plan } of changes) await sendStatus(command, tasking, plan, draft(tasking, plan));
        };
        if (kinds.includes("calloff")) {
            // one dialog, one reason for all of them
            rootVm.attachCallOffModal?.(changes[0].tasking, {
                teams: teams.map(t => safeStr(t.callsign)).join(", "),
                send: (reason) => sendAll(() => ({ newStatus: "CallOff", reason })),
            });
            return;
        }
        await sendAll((tasking, plan) => statusDraft(tasking, command, plan, minutes));
    }

    function executeRadio(teamVm, jobVm) {
        if (!teamVm && !jobVm) return;
        rootVm._closeSpotlight?.();
        openRadio(teamVm, jobVm);
    }

    self.openResult = (r) => {
        if (!r) return;


            if (r.kind === "Autocomplete" && r.ref?.cmd) {
                self.query(r.ref.cmd + " ");
                return;
            }


        // Command-mode rows
        if (self.isCommandMode()) {
            if (r.kind === "Execute") {
                if (r.ref?.cmd === "log" && r.ref?.job) { executeLog(r.ref.job); return; }
                if (r.ref?.cmd === "find" && r.ref?.asset) { executeFind(r.ref.asset); return; }
                if (r.ref?.cmd === "msg" && r.ref?.team) { executeMsg(r.ref.team); return; }
                if (r.ref?.cmd === "radio") { executeRadio(r.ref.team, r.ref.job); return; }
                if (r.ref?.teams) { executeStatusList(r.ref); return; }
                if (r.ref?.pairs) { executeTask(r.ref); return; }
                if (findStatusCommand(r.ref?.cmd)) { executeStatus(r.ref); return; }
            }

            if (r.applyText) {
                self.query(r.applyText);
                // keep spotlight open; query subscription will refresh results
                return;
            }
            // Fallback: if clicking on Team/Incident result without applyText, still apply
            if (r.kind === "Team" && r.ref?.callsign) {
                self.query(`task ${quote(r.ref.callsign)} `);
                return;
            }
            if (r.kind === "Incident" && r.ref?.identifier) {
                const cmd = (self.commandName() || "").toLowerCase();

                if (cmd === "task") {
                    const t = self.matchedTeam();
                    const tcs = t?.callsign?.() || safeStr(t?.callsign) || "";
                    if (tcs) self.query(`task ${quote(tcs)} ${quote(r.ref.identifier)}`);
                    return;
                }

                if (cmd === "log") {
                    self.query(`log ${quote(r.ref.identifier)}`);
                    return;
                }

                return;
            }
            return;
        }

        // Normal-mode open
        if (!r?.ref) return;

        rootVm._closeSpotlight?.();

        if (r.kind === "Team") {
            r.ref.toggleAndExpand?.();
            r.ref.markerFocus?.();
        } else {
            r.ref.focusAndExpandInList?.();
        }
    };

    self.onInputKeyDown = (_, e) => {
        const key = e.key;

        if (key === "?" && !self.query()) {
            e.preventDefault();
            self.openHelp();
            return true;
        }

        if (key === "ArrowDown") {
            e.preventDefault();
            setActiveByIndex(self.activeIndex() + 1, { scroll: true });
            return true;
        }
        if (key === "ArrowUp") {
            e.preventDefault();
            setActiveByIndex(self.activeIndex() - 1, { scroll: true });
            return true;
        }
        if (key === "Enter") {
            e.preventDefault();

            // Enter can beat the debounced search; never act on stale results
            if ((self.query() || "") !== searchedQuery) runSearch();

            if (self.isCommandMode() && self.commandStage() === "ready") {
                const cmd = (self.commandName() || "").toLowerCase();

                if (cmd === "log") {
                    const j = self.matchedJob();
                    if (j) { executeLog(j); return true; }
                }

                if (findStatusCommand(cmd)) {
                    const row = self.results().find(r => r.kind === "Execute");
                    if (row) { self.openResult(row); return true; }
                }

                if (cmd === "msg") {
                    const t = self.matchedTeam();
                    if (t) { executeMsg(t); return true; }
                }

            }

            const r = self.results()[self.activeIndex()];
            if (r) self.openResult(r);
            return true;
        }

        if (key === "Escape") {
            e.preventDefault();
            rootVm._closeSpotlight?.();
            return true;
        }

        return true;
    };

    // called by root when new data arrives
    self.rebuildIndex = () => {
        const picked = self.activeIndex();
        const shown = searchedQuery;
        rebuildIndex();
        runSearch();
        // live data mustn't move the highlight off the row about to be run
        if (shown === searchedQuery) setActiveByIndex(picked);
    };
}
