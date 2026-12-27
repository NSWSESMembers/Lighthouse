/* eslint-disable @typescript-eslint/no-this-alias */
import ko from "knockout";
import moment from "moment";
import { tabDormancy } from "../utils/tabDormancy.js";
import { HistoryEntry } from "../models/HistoryEntry.js";

// The Team History popup: one team's history as a timeline, newest first.
export function TeamTimeline(parentVm) {
    const self = this;

    self.team = ko.observable(null);
    self.callsign = ko.observable("");
    self.entries = ko.observableArray([]);
    self.loading = ko.observable(false);
    self.failed = ko.observable(false);

    let refreshTimer = null;
    // Bumped on every open, so a slow reply for the last team is dropped.
    let generation = 0;
    let inFlight = false;

    const timeOf = (entry) => entry.timeStampRaw() || entry.timeLoggedRaw();
    const valueOf = (entry) => (timeOf(entry) ? moment(timeOf(entry)).valueOf() : 0);

    // Entries grouped by minute, like the incident timeline.
    self.timelineBuckets = ko.pureComputed(() => {
        const buckets = new Map();
        self.entries()
            .filter(timeOf)
            .sort((a, b) => valueOf(b) - valueOf(a))
            .forEach((entry) => {
                const latest = moment(timeOf(entry));
                const key = latest.clone().startOf("minute").valueOf();
                if (!buckets.has(key)) {
                    buckets.set(key, {
                        label: latest.format("DD/MM/YYYY HH:mm"),
                        rel: ko.pureComputed(() => {
                            parentVm.relativeUpdateTick30s();
                            return latest.fromNow();
                        }),
                        history: [],
                    });
                }
                buckets.get(key).history.push(entry);
            });
        return Array.from(buckets.values());
    });

    self.showEmpty = ko.pureComputed(
        () => !self.loading() && !self.failed() && self.timelineBuckets().length === 0
    );

    self.refresh = async function ({ silent = false } = {}) {
        const team = self.team();
        if (!team || (silent && inFlight)) return;
        const mine = generation;

        inFlight = true;
        if (!silent) self.loading(true);
        try {
            const rows = await parentVm.fetchHistoryForTeam(team.id());
            if (mine !== generation) return;
            const deps = { relativeUpdateTick: parentVm.relativeUpdateTick30s };
            self.entries((rows || []).map((row) => new HistoryEntry(row, deps)));
            self.failed(false);
        } catch (err) {
            console.error("Failed to fetch history for team:", err);
            if (mine !== generation) return;
            // A failed background refresh leaves what's already shown.
            if (!silent) self.failed(true);
        } finally {
            if (mine === generation) {
                inFlight = false;
                self.loading(false);
            }
        }
    };

    self.openForTeam = function (team) {
        generation++;
        inFlight = false;
        self.team(team);
        self.callsign(team.callsign());
        self.entries([]);
        self.failed(false);
        return self.refresh();
    };

    self.stopAutoRefresh = function () {
        if (refreshTimer) {
            clearInterval(refreshTimer);
            refreshTimer = null;
        }
    };

    self.startAutoRefresh = function () {
        self.stopAutoRefresh();
        refreshTimer = setInterval(() => {
            if (tabDormancy.isDormant()) return;
            self.refresh({ silent: true });
        }, 1000 * 30);
    };
}
