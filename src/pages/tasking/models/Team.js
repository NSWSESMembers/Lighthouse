/* eslint-disable @typescript-eslint/no-this-alias */
import ko from "knockout";
import moment from "moment";

import { Entity } from "./Entity.js";
import { Sector } from "./Sector.js";
import { primaryEtaTasking } from "./Tasking.js";

import { openURLInBeacon } from '../utils/chromeRunTime.js';

import { Enum } from '../utils/enum.js';

import { loadSharedMapping, saveSharedMapping, pushSharedDefault, fetchSharedDefaults } from '../utils/defaultAssetSync.js';
import { getSingleFetchCooldownMs } from '../signalr/pushMode.js';
import { teamCapabilityCounts } from '../utils/teamCapabilities.js';
import { DEFAULT_TEAM_ROW_THRESHOLDS, teamRowClass } from '../utils/teamRowColour.js';

// Shared across all Team instances — single localStorage key
const _capKey = 'lh_showCapabilities';
const _showCapabilities = ko.observable(localStorage.getItem(_capKey) === 'true');
_showCapabilities.subscribe(v => localStorage.setItem(_capKey, v ? 'true' : 'false'));

// Team Capabilities box collapsed, likewise shared by every team card
const _capBoxKey = 'lh_teamCapabilitiesCollapsed';
const _capabilitiesCollapsed = ko.observable(localStorage.getItem(_capBoxKey) === 'true');
_capabilitiesCollapsed.subscribe(v => localStorage.setItem(_capBoxKey, v ? 'true' : 'false'));

// ── Default-asset persistence (shared across all teams) ──
// Uses the shared mapping (lh_sharedDefaultAssets) backed by Lambda/S3.
// An asset can only be the default for one team.

/**
 * Bumped whenever any team's default-asset changes so that all
 * `defaultAsset` computeds in every Team re-evaluate.
 * Can also be bumped externally after a shared-defaults fetch.
 * @type {ko.Observable<number>}
 */
const _defaultAssetTick = ko.observable(0);

// Team status (Enum.TeamStatusType Name) -> short form for a narrow Team Register.
const STATUS_SHORT = { Standby: 'Stby', OnAlert: 'Alert', Activated: 'Act', Rest: 'Rest', StoodDown: 'Down' };

// Hours Activated at which the time-in-status pill turns yellow, then red
// (the same limits as Team Summary).
const ACTIVATED_WARN_HOURS = 10;
const ACTIVATED_LATE_HOURS = 12;

/** Allow main.js to force re-evaluation after a shared-defaults fetch. */
export function bumpDefaultAssetTick() {
    _defaultAssetTick(_defaultAssetTick() + 1);
}

/**
 * Set the default asset for a team.  Enforces the constraint that an
 * asset may only be default for one team — if the same asset was
 * previously claimed by another team, that mapping is removed.
 *
 * @param {string} teamId
 * @param {string|null} assetId  Pass `null` to clear.
 */
/**
 * The Beacon API URL, set once via `setDefaultAssetApiUrl()` so that
 * shared pushes are namespaced correctly.
 * @type {string|null}
 */
let _apiUrl = null;

/** Called once from main.js after params are resolved. */
export function setDefaultAssetApiUrl(url) { _apiUrl = url; }

/** Async getter for the current Beacon access token, e.g. `() => getToken()`. */
let _getToken = null;

/** Called once from main.js after params are resolved. */
export function setDefaultAssetTokenGetter(getTokenFn) { _getToken = getTokenFn; }

function _setDefaultAsset(teamId, assetId) {
    const map = loadSharedMapping();

    // Remove any existing mapping pointing to this asset (one-asset-one-team)
    if (assetId != null) {
        for (const [tid, aid] of Object.entries(map)) {
            if (String(aid) === String(assetId)) {
                delete map[tid];
            }
        }
    }

    if (assetId != null) {
        map[String(teamId)] = String(assetId);
    } else {
        delete map[String(teamId)];
    }

    saveSharedMapping(map);
    _defaultAssetTick(_defaultAssetTick() + 1);

    // Push to Lambda / S3 backend so other browsers pick it up (fire-and-forget)
    if (_apiUrl && _getToken) {
        Promise.resolve(_getToken()).then((token) => pushSharedDefault(_apiUrl, teamId, assetId, token));
    }
}

export function Team(data = {}, deps = {}) {


    /// TEAMS MIGHT NOT HAVE A CURRENTSTATUS IF THEY WERE CREATED FROM TASKING ONLY
    /// THERES ENOUGH GUARDS AROUND THIS NOW TO PREVENT ISSUES


    const self = this;
    self.lastTaskingDataUpdate = new Date();

    // Cooldown between single-team on-demand fetches (refreshData/
    // fetchTasking), whether triggered by expand/popup-open or by a push
    // already having delivered fresh data -- tighter when SignalR push is
    // disabled, see pushMode.js.
    // Bumped by updateFromJson on every merge regardless of source (push or
    // fetch) -- lets refreshData() skip a redundant expand/popup-open
    // refetch right after a push already delivered fresh data.
    self.lastDataUpdate = new Date();

    const {
        upsertTasking,
        getTeamTasking,
        fetchTeamById,
        makeTeamLink = () => '#',
        flyToAsset = () => { },
        teamTaskStatusFilter = () => [],
        teamRowThresholds = () => DEFAULT_TEAM_ROW_THRESHOLDS,
        currentlyOpenMapPopup = () => null,
        openRadioLogModal = () => { },
        openSMSTeamModal = () => { },
        openTeamHistory = () => { },
        relativeUpdateTick = () => 0,
        isTeamPinned = () => false,
        toggleTeamPinned = () => false,
        saveTaskingSequence = () => Promise.resolve(),
    } = deps;

    self.isFilteredIn = ko.observable(false);

    // capabilities visibility (shared singleton)
    self.showCapabilities = _showCapabilities;
    self.toggleCapabilities = function () { _showCapabilities(!_showCapabilities()); };
    self.capabilitiesCollapsed = _capabilitiesCollapsed;
    self.toggleCapabilitiesCollapsed = function () { _capabilitiesCollapsed(!_capabilitiesCollapsed()); };
    // a string, because the attr binding drops an attribute whose value is false
    self.capabilitiesAriaExpanded = ko.pureComputed(() => String(!_capabilitiesCollapsed()));

    // pinning
    self.isPinned = ko.pureComputed(() => {
        try { return !!isTeamPinned(self.id()); } catch (e) { return false; }
    });

    self.togglePinned = function (_, e) {
        try { toggleTeamPinned(self.id()); } catch (err) { /* ignore */ }
        if (e) { e.stopPropagation?.(); e.preventDefault?.(); }
        return false;
    };


    self.id = ko.observable(data.Id ?? null);
    self.callsign = ko.observable(data.Callsign ?? "");
    self.assignedTo = ko.observable(new Entity(data.AssignedTo || data.CreatedAt)); //safety code for beacon bug
    self.teamStatusType = ko.observable(data.TeamStatusType || null); // {Id,Name,Description}
    self.isDeleted = ko.observable(data.IsDeleted === true);
    self.teamType = ko.observable(data.TeamType || null); // {Id,Name} -- Field / Operations / Aviation
    self.sector = ko.observable(new Sector(data.Sector || {}));
    self.members = ko.observableArray(data.Members);
    self.taskedJobCount = ko.observable(data.TaskedJobCount || 0);
    self.teamLeader = ko.computed(function () {
        const leader = ko.unwrap(self.members).find(m => m.TeamLeader === true);
        return leader ? `${leader.Person.FirstName} ${leader.Person.LastName}` : '-';
    });


    self.membersSorted = ko.pureComputed(() => {
        const members = ko.unwrap(self.members);
        return members.sort((a, b) => {
            if (a.TeamLeader && !b.TeamLeader) return -1;
            if (!a.TeamLeader && b.TeamLeader) return 1;
            return 0;
        });
    })

    // Register column: leader first, e.g. "Alex Nguyen + 4".
    self.membersSummary = ko.pureComputed(() => {
        const [first, ...others] = self.membersSorted();
        if (!first) return '-';
        const name = `${first.Person.FirstName} ${first.Person.LastName}`;
        return others.length ? `${name} + ${others.length}` : name;
    });

    self.capabilityCounts = ko.pureComputed(() => teamCapabilityCounts(ko.unwrap(self.members)));

    self.statusDate = ko.observable((data.TeamStatusStartDate) ? new Date(data.TeamStatusStartDate) : null);

    // Whole hours in the current status, null if Beacon sent no date. The
    // computeds built on it are strings, so the page only changes when they do.
    const statusHours = ko.pureComputed(() => {
        relativeUpdateTick();
        const since = self.statusDate();
        return since ? Math.max(0, Math.floor((Date.now() - since.getTime()) / 3600000)) : null;
    });
    self.statusAgeLabel = ko.pureComputed(() => {
        const hours = statusHours();
        if (hours === null) return '';
        return hours < 1 ? '<1h' : `${hours}h`;
    });
    self.statusAgeClass = ko.pureComputed(() => {
        const hours = statusHours();
        if (self.teamStatusType()?.Name !== 'Activated' || hours === null) return '';
        if (hours >= ACTIVATED_LATE_HOURS) return 'eta-chip--late';
        return hours >= ACTIVATED_WARN_HOURS ? 'eta-chip--soon' : '';
    });
    self.statusAgeTitle = ko.pureComputed(() => {
        const since = self.statusDate();
        const name = self.teamStatusType()?.Name || 'In this status';
        return since ? `${name} since ${moment(since).format('DD/MM/YYYY HH:mm')}` : '';
    });

    self.popUpIsOpen = ko.observable(false);
    self.rowHasFocus = ko.observable(false);

    self.trackableAssets = ko.observableArray([]);

    // When this team first gets multiple assets, fetch its shared default
    // mapping so the correct asset is selected without waiting for the
    // next refresh cycle.
    let _hadMultipleAssets = false;
    self.trackableAssets.subscribe(assets => {
        if (assets.length > 1 && !_hadMultipleAssets && _apiUrl) {
            _hadMultipleAssets = true;
            Promise.resolve(_getToken?.())
                .then(token => fetchSharedDefaults(_apiUrl, [String(self.id())], token))
                .then(() => _defaultAssetTick(_defaultAssetTick() + 1))
                .catch(() => { /* im not empty i promise */ });
        } else if (assets.length <= 1) {
            _hadMultipleAssets = false;
        }
    });

    self.trackableAssetsWithMultipleTeams = ko.pureComputed(() => {
        return self.trackableAssets().filter(a => a.matchingTeamsInView().length > 1);
    });

    /**
     * The user-chosen default asset for this team, or falls back to the
     * first trackable asset.  Returns `null` if no assets exist.
     * @type {ko.PureComputed<Asset|null>}
     */
    self.defaultAsset = ko.pureComputed(() => {
        _defaultAssetTick();                        // re-evaluate when any default changes
        const assets = self.trackableAssets();
        if (!assets || assets.length === 0) return null;
        if (assets.length === 1) return assets[0];

        const teamId = String(self.id());

        // Check shared (Lambda/S3-backed) mapping
        const sharedMap = loadSharedMapping();
        const sharedId = sharedMap[teamId];
        if (sharedId != null) {
            const found = assets.find(a => String(ko.unwrap(a.id)) === String(sharedId));
            if (found) return found;
        }

        return assets[0]; // fallback
    });

    /**
     * Returns true if the given asset is the current default for this team.
     * @param {Asset} asset
     * @returns {boolean}
     */
    self.isDefaultAsset = function (asset) {
        return self.defaultAsset() === asset;
    };

    /**
     * Returns true if the given asset is NOT the current default for this team.
     * Used in secure-binding templates where inline negation is unavailable.
     * @param {Asset} asset
     * @returns {boolean}
     */
    self.isNotDefaultAsset = function (asset) {
        return self.defaultAsset() !== asset;
    };

    /**
     * Computed array of wrapper objects for the template foreach that exposes
     * per-asset `isDefault` / `isNotDefault` observables.  This avoids
     * function-call-with-arguments in secure-binding data-bind expressions.
     * @type {ko.PureComputed<Array<{asset: Asset, isDefault: boolean, isNotDefault: boolean}>>}
     */
    self.trackableAssetEntries = ko.pureComputed(() => {
        const def = self.defaultAsset();
        return self.trackableAssets().map(a => ({
            asset: a,
            isDefault: a === def,
            isNotDefault: a !== def,
        }));
    });

    /**
     * Set (or toggle off) the default asset for this team.
     * Accepts either an Asset or an entry wrapper `{asset}` from trackableAssetEntries.
     * @param {Asset|{asset: Asset}} assetOrEntry
     */
    self.setDefaultAsset = function (assetOrEntry) {
        const asset = assetOrEntry && assetOrEntry.asset ? assetOrEntry.asset : assetOrEntry;
        const currentDefault = self.defaultAsset();
        if (currentDefault === asset && self.trackableAssets().length > 1) {
            // Clicking the current default clears it (reverts to [0] fallback)
            _setDefaultAsset(String(self.id()), null);
        } else {
            _setDefaultAsset(String(self.id()), String(ko.unwrap(asset.id)));
        }
    };

    self.toggleAndExpand = function (_, e) {
        // The Actions menu's toggle has to let the click bubble for Bootstrap.
        if (e?.target?.closest?.('.team-actions-menu')) return;
        const wasExpanded = self.expanded();
        self.expanded(!wasExpanded);

        // If we just collapsed, no scroll
        if (wasExpanded) return;

        // The expanded subscriber already calls fetchTasking(), so only
        // refresh team data and shared-default mapping here.
        self.refreshData();

        if (_apiUrl && (self.trackableAssets?.() || []).length > 1) {
            Promise.resolve(_getToken?.())
                .then(token => fetchSharedDefaults(_apiUrl, [String(self.id())], token))
                .then(() => _defaultAssetTick(_defaultAssetTick() + 1))
                .catch(() => {/* im not empty i promise */});
        }

        scrollToThisInTable();

    };

    self.mouseEnterButton = function () {
        self.rowHasFocus(true);
    }
    self.mouseLeaveButton = function () {
        self.rowHasFocus(false);
    }

    self.refreshData = async function (opts = {}) {
        const force = opts.force === true;
        if (!force && Date.now() - self.lastDataUpdate.getTime() < getSingleFetchCooldownMs()) {
            console.log(`[Team ${self.id.peek()}] refreshData throttled — last refreshed ${Date.now() - self.lastDataUpdate.getTime()}ms ago`);
            return;
        }
        self.taskingLoading(true);
        try {
            await fetchTeamById(self.id());
        } finally {
            self.taskingLoading(false);
        }
    };


    self.refreshDataAndTasking = function (opts = {}) {
        self.fetchTasking(opts);
        self.refreshData(opts);

        // If this team has multiple assets, refresh shared default mapping
        if (_apiUrl && (self.trackableAssets?.() || []).length > 1) {
            Promise.resolve(_getToken?.())
                .then(token => fetchSharedDefaults(_apiUrl, [String(self.id())], token))
                .then(() => _defaultAssetTick(_defaultAssetTick() + 1))
                .catch(() => {/* im not empty i promise */});
        }
    }

    self.focusAndExpandInList = function () {
        self.expand();
        scrollToThisInTable();
    };


    function scrollToThisInTable() {
        setTimeout(() => {
            const row = document.querySelector(
                `tr.team-row[data-team-id="${self.id()}"]`
            );
            if (!row) return;

            // Scroll container is the top pane
            const container = document.querySelector('#paneTop .table-responsive');
            if (!container) {
                row.scrollIntoView({ behavior: "smooth", block: "start" });
                return;
            }

            // Sticky header height
            const table = row.closest("table");
            const thead = table ? table.querySelector("thead") : null;
            const headerHeight = thead
                ? thead.getBoundingClientRect().height
                : 0;

            const containerRect = container.getBoundingClientRect();
            const rowRect = row.getBoundingClientRect();
            const padding = 2;

            // Where we *want* the row: just under the header
            let target =
                container.scrollTop +
                (rowRect.top - containerRect.top) -
                headerHeight -
                padding;

            // Only clamp to >= 0; don't clamp to maxScroll here
            if (target < 0) target = 0;


            container.scrollTo({
                top: target,
                behavior: "smooth",
            });
        }, 150);
    }


    self.onPopupOpen = function () {
        self.popUpIsOpen(true);
        if (self.rowHasFocus()) return;
        self.focusAndExpandInList();
    };

    self.onPopupClose = function () {
        self.popUpIsOpen(false);
        if (self.rowHasFocus()) return;
        self.collapse();
    };

    self.trackableAndIsFiltered = ko.pureComputed(() => {
        return self.isFilteredIn() && self.trackableAssets().length > 0;
    });

    self.trackableAssetsOrError = ko.pureComputed(() => {
        return !self.trackableAssets().length ? 'Unable to match team to a radio asset' : 'Zoom to'
    })

    self.expanded = ko.observable(false);


    self.taskingLoading = ko.observable(true);
    self.taskings = ko.observableArray([]);

    self.statusName = ko.pureComputed(() => {
        return (self.teamStatusType() && self.teamStatusType().Name);
    })

    // Short form for the Team Register when the list is narrow.
    self.statusShort = ko.pureComputed(() => STATUS_SHORT[self.statusName()] || self.statusName());

    self.activeTaskingsCount = ko.pureComputed(() => {
        return self.filteredTaskings() && self.filteredTaskings().length || 0;
    })

    self.hiddenTaskingCount = ko.pureComputed(() => {
        return self.taskings().length - self.filteredTaskings().length;
    })



    self.currentTaskingSummary = ko.pureComputed(() => {
        const typeCounts = {};
        const frCategoryCounts = {};

        self.filteredTaskings().forEach(t => {
            const typeKey = t.job.type?.();
            typeCounts[typeKey] = (typeCounts[typeKey] || 0) + 1;

            // If type is FR, track category counts
            if (typeKey === "FR") {
                const category = t.job.categoriesName?.().replaceAll('Category', 'C');
                if (category) {
                    frCategoryCounts[category] = (frCategoryCounts[category] || 0) + 1;
                }
            }
        });

        const entries = Object.entries(typeCounts).map(([type, count]) => {
            if (type === "FR" && Object.keys(frCategoryCounts).length > 0) {
                const categoryBreakdown = Object.entries(frCategoryCounts)
                    .map(([cat, catCount]) => `${cat}: ${catCount}`)
                    .join(', ');
                return `${type}: ${count} (${categoryBreakdown})`;
            }
            return `${type}: ${count}`;
        });

        return entries.length ? entries.join(', ') : '';
    });

    self.filteredTaskings = ko.pureComputed(() => {

        return ko.utils.arrayFilter(this.taskings(), ts => {
            if (teamTaskStatusFilter().includes(ts.currentStatus())) {
                return true;
            }
            return false;
        }).sort((a, b) => {
            const seqA = a.sequence();
            const seqB = b.sequence();
            if (seqA !== seqB) return seqA - seqB;
            return new Date(b.currentStatusTime()) - new Date(a.currentStatusTime());
        });
    });

    // The listed tasking whose ETA/ETC matters most (soonest ETA, else
    // soonest ETC) and its etaInfo -- drives the chip on the team row.
    self.etaTasking = ko.pureComputed(() => primaryEtaTasking(self.filteredTaskings()));
    self.etaInfo = ko.pureComputed(() => {
        const t = self.etaTasking();
        return t ? t.etaInfo() : null;
    });
    self.etaTitle = ko.pureComputed(() => {
        const t = self.etaTasking();
        return t ? `${t.job.identifier()}: ${t.etaInfo().title}` : '';
    });

    // ── Reorder mode ──
    self.reorderMode = ko.observable(false);
    self.reorderList = ko.observableArray([]);
    self.reorderSaving = ko.observable(false);

    self.displayedTaskings = ko.pureComputed(() =>
        self.reorderMode() ? self.reorderList() : self.filteredTaskings()
    );

    self.enterReorderMode = function () {
        // snapshot the current filtered taskings into a mutable array
        self.reorderList(self.filteredTaskings().slice());
        self.reorderMode(true);
    };

    self.cancelReorderMode = function () {
        self.reorderMode(false);
        self.reorderList([]);
    };

    self.moveTaskingUp = function (tasking) {
        const arr = self.reorderList();
        const idx = arr.indexOf(tasking);
        if (idx <= 0) return;
        arr.splice(idx, 1);
        arr.splice(idx - 1, 0, tasking);
        self.reorderList(arr);
    };

    self.moveTaskingDown = function (tasking) {
        const arr = self.reorderList();
        const idx = arr.indexOf(tasking);
        if (idx < 0 || idx >= arr.length - 1) return;
        arr.splice(idx, 1);
        arr.splice(idx + 1, 0, tasking);
        self.reorderList(arr);
    };

    self.saveReorder = async function () {
        const sequences = self.reorderList().map((ts, i) => ({
            taskingId: ts.id(),
            sequence: i
        }));
        self.reorderSaving(true);
        try {
            await saveTaskingSequence(sequences);
            // Update local sequence values to match new order
            sequences.forEach(({ taskingId, sequence }) => {
                const ts = self.taskings().find(t => t.id() === taskingId);
                if (ts) ts.sequence(sequence);
            });
            self.reorderMode(false);
            self.reorderList([]);
        } catch (e) {
            console.error("Failed to save tasking sequence:", e);
        } finally {
            self.reorderSaving(false);
        }
    };

    self.taskingRowColour = ko.pureComputed(() => teamRowClass(self.taskedJobCount(), teamRowThresholds()));

    //url to open in beacon
    self.teamLink = ko.pureComputed(() => makeTeamLink(self.id()));

    self.openBeaconEditTeam = (ev) => {
        const url = self.teamLink();
        console.log("Opening job in Beacon:", url);
        openURLInBeacon(url);
        ev?.preventDefault?.();
    };


    self.toggle = () => self.expanded(!self.expanded());
    self.expand = () => self.expanded(true);
    self.collapse = () => self.expanded(false);
    self.expanded.subscribe(function (isExpanded) {
        if (isExpanded) {
            self.fetchTasking();
        }
    });

    self.updateStatusById = function (statusId) {
        // TeamStatusType is a plain object keyed by name, not an array --
        // .some() would either throw or (if it somehow ran) return a
        // boolean, not the matching entry.
        const status = Object.values(Enum.TeamStatusType).find(s => s.Id === statusId);
        if (status) {
            self.teamStatusType(status);
        }
    }

    self._lastFetchTaskingTime = 0;

    self.fetchTasking = function (opts = {}) {
        if (!getTeamTasking || !upsertTasking) return;
        const force = opts.force === true;
        const now = Date.now();
        // Gate against both direct fetches AND bulk/batch updates
        const lastFetch = self._lastFetchTaskingTime || 0;
        const lastData = self.lastTaskingDataUpdate?.getTime?.() ?? 0;
        const lastRefresh = Math.max(lastFetch, lastData);
        if (!force && now - lastRefresh < getSingleFetchCooldownMs()) {
            console.log(`[Team ${self.id.peek()}] fetchTasking throttled — last refreshed ${now - lastRefresh}ms ago`);
            self.taskingLoading(false); // clear loading state since data is already fresh
            return;
        }
        self._lastFetchTaskingTime = now;
        self.taskingLoading(true);
        getTeamTasking(self.id.peek())
            .then(tasking => {
                (tasking?.results || []).forEach(t =>
                    upsertTasking(t, { teamContext: self })
                );
            })
            .finally(() => self.taskingLoading(false));
    };

    self.addTaskingFromPayload = function (taskingJson) {
        return upsertTasking && upsertTasking(taskingJson, { teamContext: self });
    };

    self.findTaskingById = function (taskingId) {
        const arr = this.taskings && ko.unwrap(this.taskings);
        if (!arr) return undefined;
        return arr.find(t => t.id && t.id() === taskingId);
    }

    self.addTaskingIfNotExists = function (job) {
        const existsLocally = self.taskings().some(x => x.id() === job.id());
        if (!existsLocally) self.taskings.push(job);
    };


    self.upsertTaskingFromPayload = function (vm, taskingJson) {
        const t = vm.upsertTaskingFromPayload(taskingJson, { teamContext: self });
        // ensure it's listed under this team locally
        const existsLocally = self.taskings().some(x => x.id() === t.id());
        if (!existsLocally) self.taskings.push(t);
    };

    self.markerFocus = function () {
        if (self.isFilteredIn() === false) return;

        const assets = self.trackableAssets();
        // Nothing to fly to, so no asset popup opens to expand the team
        // (onPopupOpen) -- expand it in the list directly.
        if (!assets || assets.length === 0) {
            self.focusAndExpandInList();
            return;
        }
        // Start at the starred (default) asset, then cycle through the rest.
        const def = self.defaultAsset();
        const order = def ? [def, ...assets.filter(a => a !== def)] : assets;
        const op = currentlyOpenMapPopup();
        let nextIdx = 0;

        if (op && op.kind === 'asset') {
            const curIdx = order.findIndex(a => a.id() === op.id);
            if (curIdx !== -1) {
                nextIdx = (curIdx + 1) % order.length;
            }
        }

        const asset = order[nextIdx];
        if (!asset) return;

        flyToAsset(asset);
    };

    self.flyToAsset = function (asset) {
        flyToAsset(asset);
    }

    self.openRadioLogModal = function () {
        openRadioLogModal(self);
    };

    self.openHistory = function () {
        openTeamHistory(self);
    };

    //allow the team to call this with no tasking.
    self.sendSMS = function () {
        openSMSTeamModal(self);
    }

    self.sendSMSwithTasking = function (tasking) {
        openSMSTeamModal(self, tasking);
    }

    Team.prototype.updateFromJson = function (d = {}) {
        this.lastDataUpdate = new Date();
        if (d.Id !== undefined && d.Id !== this.id()) this.id(d.Id);
        if (d.TaskedJobCount !== undefined && d.TaskedJobCount !== this.taskedJobCount()) this.taskedJobCount(d.TaskedJobCount);
        if (d.Callsign !== undefined && d.Callsign !== this.callsign()) this.callsign(d.Callsign);
        if (d.IsDeleted !== undefined) this.isDeleted(d.IsDeleted === true);
        if (d.TeamStatusType !== undefined) {
            let status = d.TeamStatusType;
            if (status && status.Name === undefined && status.Id != null) {
                // Some pushes (e.g. teamCreated/teamUpdated) send a reduced
                // {Id} object rather than the full {Id,Name,Description} --
                // resolve the full entry from the static enum instead of
                // storing the partial object, which would leave
                // teamStatusType().Name (and therefore status display) blank.
                status = Object.values(Enum.TeamStatusType).find(s => s.Id === status.Id) || status;
            }
            const cur = this.teamStatusType();
            if (!cur || cur.Id !== status?.Id) this.teamStatusType(status);
        }
        if (d.TeamType !== undefined) {
            let type = d.TeamType;
            if (type && type.Name === undefined && type.Id != null) {
                // Reduced {Id} objects (some pushes) -- resolve the full entry.
                type = Object.values(Enum.TeamType).find(t => t.Id === type.Id) || type;
            }
            const cur = this.teamType();
            if (!cur || cur.Id !== type?.Id) this.teamType(type);
        }
        if (d.Members !== undefined) {
            // Members is an array of objects — compare by length + leader/person ids
            const prev = this.members() || [];
            const next = d.Members || [];
            const changed = prev.length !== next.length ||
                next.some((m, i) => m.Person?.Id !== prev[i]?.Person?.Id || m.TeamLeader !== prev[i]?.TeamLeader);
            if (changed) this.members(next);
        }
        if (d.AssignedTo !== undefined && d.CreatedAt !== undefined) {
            const cur = this.assignedTo();
            const src = d.AssignedTo || d.CreatedAt;
            if (!cur || cur.id?.() !== src?.Id) this.assignedTo(new Entity(src));
        }
        if (d.Sector !== undefined) {
            if (d.Sector === null) {
                if (this.sector().id?.()) this.sector(new Sector({}));
            } else {
                this.sector().updateFromJson(d.Sector);
            }
        }
        if (d.statusId !== undefined) this.updateStatusById(d.statusId);
        if (d.TeamStatusStartDate !== undefined) {
            const newDate = d.TeamStatusStartDate ? new Date(d.TeamStatusStartDate) : null;
            if (this.statusDate()?.getTime() !== newDate?.getTime()) this.statusDate(newDate);
        }
    }
}