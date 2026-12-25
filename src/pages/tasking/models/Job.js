/* eslint-disable @typescript-eslint/no-this-alias */
import ko, { observable } from "knockout";
import moment from "moment";
import { Entity } from "./Entity.js";
import { Address } from "./Address.js";
import { Tag } from "./Tag.js";
import { Sector } from "./Sector.js";
import { primaryEtaTasking } from "./Tasking.js";
import { UnacceptedNotification } from "./UnacceptedNotification.js";
import { openURLInBeacon } from '../utils/chromeRunTime.js';
import { jobsToUI } from "../utils/jobTypesToUI.js";

import { InstantTaskViewModel } from '../viewmodels/InstantTask.js';

import { Enum } from "../utils/enum.js";
import { getSingleFetchCooldownMs } from "../signalr/pushMode.js";

// Incident status (Enum.JobStatusType Name) -> short form for a narrow Incident Register.
const STATUS_SHORT = {
    Active: 'Act', Tasked: 'Tskd', Acknowledged: 'Ack', Referred: 'Ref', Complete: 'Comp',
    Finalised: 'Fin', Cancelled: 'Canc', Rejected: 'Rej', New: 'New',
};

// The bulk search's lean model (ViewModelType=2) carries combined
// CallerName/CallerNumber/ContactName/ContactNumber where the full model has
// split First/Last/PhoneNumber fields. Map lean payloads onto the full field
// names. A name already held split (from a full GET) is left alone when it
// joins to the same value, so lean polls don't flip it to "Jane Smith" + "".
export function splitLeanContactFields(d, job = null) {
    if (!['CallerName', 'CallerNumber', 'ContactName', 'ContactNumber'].some(k => d[k] !== undefined)) return d;
    const out = { ...d };
    for (const [P, p] of [['Caller', 'caller'], ['Contact', 'contact']]) {
        const name = d[`${P}Name`];
        if (name !== undefined && d[`${P}FirstName`] === undefined) {
            const held = job ? [job[`${p}FirstName`](), job[`${p}LastName`]()].filter(Boolean).join(' ') : null;
            if (held !== (name || '')) {
                out[`${P}FirstName`] = name || '';
                out[`${P}LastName`] = '';
            }
        }
        const number = d[`${P}Number`];
        if (number !== undefined && d[`${P}PhoneNumber`] === undefined) out[`${P}PhoneNumber`] = number;
    }
    return out;
}

export function Job(data = {}, deps = {}) {
    const self = this;
    data = splitLeanContactFields(data);

    // ---- injected adapters (all optional, safe defaults) ----
    const {
        makeJobLink = (_id) => "#",
        fetchJobTasking = (_jobId, cb) => cb(null),
        fetchJobById = (_jobId, cb) => cb(null),
        flyToJob = (_job, _opts) => {/* noop */ },
        attachAndFillTimelineModal = (_job) => { /* noop */ },
        fetchUnacknowledgedJobNotifications = async (_job) => ([]),
        acknowledgeUnacceptedNotification = async (_notificationId) => ({}),
        relativeUpdateTick = null,
        notifySuccess = (_message) => undefined,
        notifyError = (_message) => undefined,
        drawJobTargetRing = (_job) => { /* noop */ },
        fetchUnresolvedActionsLog = async (_job) => { /* noop */ },
        fetchSuppliersForJob = async (_jobId) => ([]),
        openJobStatusConfirmModal = (_job, _newStatus) => { /* noop */ },
        map = null,
        filteredTeams = ko.observableArray([]),
        config = null,
        isIncidentPinned = () => false,
        toggleIncidentPinned = () => false,
        fetchIcemsIncident = async (_icemsId) => (null),
    } = deps;

    self.isFilteredIn = ko.observable(false);
    // Set while a job built from a push notification (no type, sector or
    // address yet) waits for its first full GET. The config filters let a
    // job with unknown type/sector through, so without this it showed up --
    // and fired the New/ungeocoded alerts -- for the length of that fetch,
    // then vanished once the real type/sector put it out of filter.
    self.awaitingFullData = ko.observable(false);

    // pinning
    self.isPinned = ko.pureComputed(() => {
        try { return !!isIncidentPinned(self.id()); } catch (e) { return false; }
    });

    self.togglePinned = function (_, e) {
        try { toggleIncidentPinned(self.id()); } catch (err) { /* ignore */ }
        if (e) { e.stopPropagation?.(); e.preventDefault?.(); }
        return false;
    };


    // raw
    self.id = ko.observable(data.Id ?? null);
    self.identifier = ko.observable(data.Identifier ?? "");
    self.typeId = ko.observable(data.TypeId ?? null);
    self.type = ko.observable(data.Type ?? "");

    self.callerFirstName = ko.observable(data.CallerFirstName ?? "");
    self.callerLastName = ko.observable(data.CallerLastName ?? "");
    self.callerPhoneNumber = ko.observable(data.CallerPhoneNumber ?? "-");

    self.contactFirstName = ko.observable(data.ContactFirstName ?? "");
    self.contactLastName = ko.observable(data.ContactLastName ?? "");
    self.contactPhoneNumber = ko.observable(data.ContactPhoneNumber ?? "-");

    self.permissionToEnterPremises = ko.observable(!!data.PermissionToEnterPremises);
    self.howToEnterPremises = ko.observable(data.HowToEnterPremises ?? null);
    self.jobReceived = ko.observable(data.JobReceived ?? null);
    // Some sources (e.g. the jobCreated/jobUpdated push notification) only
    // carry JobPriorityTypeId/JobStatusTypeId, not the full object -- same
    // fallback updateFromJson uses below, so a job constructed straight
    // from one of those isn't left with a blank status/priority (which
    // would otherwise fail jobMatchesConfigFilters' status check).
    self.jobPriorityType = ko.observable(data.JobPriorityType || _resolveEnumById(Enum.JobPriorityType, data.JobPriorityTypeId) || null); // {Id,Name,Description}
    self.jobStatusType = ko.observable(data.JobStatusType || _resolveEnumById(Enum.JobStatusType, data.JobStatusTypeId) || null);     // {Id,Name,Description}
    self.jobType = ko.observable(data.JobType || null);                 // {Id,Name,...}
    self.entityAssignedTo = new Entity(data.EntityAssignedTo || {});
    self.lga = ko.observable(data.LGA ?? "");
    self.address = new Address(data.Address || {});
    self.tags = ko.observableArray((data.Tags || []).map(t => new Tag(t)));
    self.taskingCategory = ko.observable(data.TaskingCategory ?? 0);
    self.situationOnScene = ko.observable(data.SituationOnScene ?? "");
    self.eventId = ko.observable(data.EventId ?? null);
    self.printCount = ko.observable(data.PrintCount ?? 0);
    self.actionRequiredTags = ko.observableArray(
        (data.ActionRequiredTags || [])
            .filter(t => t.TagGroupId === 27)
            .map(t => new Tag(t))
    ).extend({ rateLimit: 500 });
    self.categories = ko.observableArray((data.Categories || []).filter(c => (c?.Id ?? 0) >= 9)); //ditch pscu categories
    self.inFrao = ko.observable(!!data.InFrao);
    self.imageCount = ko.observable(data.ImageCount ?? 0);
    self.icemsIncidentIdentifier = ko.observable(data.ICEMSIncidentIdentifier);
    self.expanded = ko.observable(false);
    self.toggle = () => self.expanded(!self.expanded());
    self.expand = () => self.expanded(true);
    self.collapse = () => self.expanded(false);
    self.taskingLoading = ko.observable(false);
    self.dataLoading = ko.observable(false);
    self.contactCalled = ko.observable((data.ContactCalled !== undefined) ? data.ContactCalled : false);
    self.opsLogEntriesLoading = ko.observable(false);
    self.opsLogEntries = ko.observableArray([]);

    self.unacceptedNotifications = ko.observableArray([]);

    self.hasUnacceptedNotifications = ko.pureComputed(() => {
        return Array.isArray(self.unacceptedNotifications()) && self.unacceptedNotifications().length > 0;
    });

    // ---- ICEMS agencies involved ----
    self._icemsAgenciesRaw = ko.observableArray([]);

    // Unlike _findEnumDescription below, returns undefined (not a placeholder)
    // on no match -- callers use this to decide whether to overwrite an
    // existing value at all, so a fake "Unknown" entry would be worse than
    // just leaving the previous value in place.
    function _resolveEnumById(enumObj, id) {
        if (id == null) return undefined;
        for (const key in enumObj) {
            if (enumObj[key].Id === id) return enumObj[key];
        }
        return undefined;
    }

    function _findEnumDescription(enumObj, id) {
        for (const key in enumObj) {
            if (enumObj[key].Id === id) return enumObj[key];
        }
        return { Description: 'Unknown' };
    }

    function _agencyDisplayName(agency) {
        if (agency.ResourceStatusId && agency.AgencyStatusId !== Enum.IncidentAgenciesInvolvedStatus.Closed.Id) {
            return _findEnumDescription(Enum.ResourceStatus, agency.ResourceStatusId).Description;
        }
        return _findEnumDescription(Enum.IncidentAgenciesInvolvedStatus, agency.AgencyStatusId).Description;
    }


    function _resourceBadgeClass(resourceStatusId) {
        switch (resourceStatusId) {
            case 1: return 'bg-primary';         // En Route
            case 2: return 'bg-secondary';       // Left Scene
            case 3: return 'bg-light text-dark'; // No Status Available
            case 4: return 'bg-success';         // On Scene
            case 5: return 'bg-info text-dark';  // Will Attend
            case 6: return 'bg-danger';          // Will Not Attend
            default: return 'bg-light text-dark';
        }
    }

    function _agencyBadgeClass(agency) {
        // Use ResourceStatus if present and not Closed, else AgencyStatus
        if (agency.ResourceStatusId && agency.AgencyStatusId !== Enum.IncidentAgenciesInvolvedStatus.Closed.Id) {
            return _resourceBadgeClass(agency.ResourceStatusId);
        }
        // fallback to agency status coloring
        switch (agency.AgencyStatusId) {
            case 1: return 'bg-warning text-dark';   // Requested
            case 2: return 'bg-info text-dark';      // Acknowledged
            case 3: return 'bg-success';             // Responded
            case 4: return 'bg-secondary';           // Closed
            case 5: return 'bg-danger';              // Timeout
            case 6: return 'bg-warning text-dark';   // SentRSQ
            case 7: return 'bg-success';             // RespondedRSQ
            case 8: return 'bg-danger';              // TimeoutRSQ
            case 9: return 'bg-warning text-dark';   // SentIUM
            case 10: return 'bg-success';            // RespondedIUM
            case 11: return 'bg-danger';             // TimeoutIUM
            default: return 'bg-light text-dark';
        }
    }

    function _agencyIcon(agencyName) {
        switch ((agencyName || '').toUpperCase()) {
            case 'NSWPF':  return 'fas fa-piggy-bank';        // Police
            case 'NSWSES': return 'fas fa-carrot';             // SES
            case 'ASNSW':  return 'fas fa-ambulance';          // Ambulance
            case 'FRNSW':  return 'fas fa-fire-extinguisher';  // Fire & Rescue
            case 'NSWRFS': return 'fas fa-fire-alt';           // Rural Fire Service
            default:       return 'fas fa-building';           // Fallback
        }
    }

    /** Pre-decorated agencies array for KSB-safe template binding */
    self.icemsAgencies = ko.pureComputed(() => {
        return self._icemsAgenciesRaw().map(a => ({
            name:        a.Name,
            statusLabel: _agencyDisplayName(a),
            badgeClass:  _agencyBadgeClass(a),
            iconClass:   _agencyIcon(a.Name),
        }));
    });

    self.instantTask = new InstantTaskViewModel({ job: self, map: map, filteredTeams: filteredTeams, config: config });


    //refs to other obs
    self.marker = null;  // will hold the L.Marker instance
    self.taskings = ko.observableArray(); //array of taskings
    self.sector = ko.observable(new Sector(data.Sector || {}));
    // The lean bulk search and tasking payloads carry no Sector at all, so an
    // empty sector() may just mean "not loaded yet". Only a payload with the
    // key (full GET, Sector:null when unassigned) makes it known.
    self.sectorKnown = ko.observable(data.Sector !== undefined);
    self.suppliers = ko.observableArray([]);

    // computed
    self.jobLink = ko.pureComputed(() => makeJobLink(self.id()));
    self.priorityName = ko.pureComputed(() => (self.jobPriorityType() && self.jobPriorityType().Name) || "");
    self.priorityId = ko.pureComputed(() => (self.jobPriorityType() && self.jobPriorityType().Id) || null);
    self.statusName = ko.pureComputed(() => (self.jobStatusType() && self.jobStatusType().Name) || "");
    self.statusId = ko.pureComputed(() => (self.jobStatusType() && self.jobStatusType().Id) || null);
    self.statusNameAndCount = ko.pureComputed(() => statusWithCount(self.statusName()));
    // Short form for the Incident Register when the list is narrow.
    self.statusShortAndCount = ko.pureComputed(() => statusWithCount(STATUS_SHORT[self.statusName()] || self.statusName()));

    function statusWithCount(label) {
        const statusName = self.statusName();
        if (statusName === "Active" || statusName === "Tasked") {
            const activeOnly = deps.config?.taskingCountActiveOnly?.();
            const taskings = self.taskings();
            const count = activeOnly
                ? taskings.filter(t => {
                    const s = t.currentStatus?.();
                    return s === "Tasked" || s === "Enroute" || s === "Onsite";
                  }).length
                : taskings.length;
            return `${label} (${count})`;
        }
        return label;
    }


    //possible status actions for this job
    self.statusOptions = ko.pureComputed(() => ([
        { key: "Acknowledge", label: "Acknowledge", enabled: self.canAcknowledgeJob },
        { key: "Reopen", label: "Reopen", enabled: self.canReopenJob },
        { key: "Complete", label: "Complete", enabled: self.canCompleteJob },
        { key: "Reject", label: "Reject", enabled: self.canRejectJob },
        { key: "Cancel", label: "Cancel", enabled: self.canCancelJob }
    ]));


    //actions we can take
    self.canCompleteJob = ko.pureComputed(() => {
        return self.statusId() !== Enum.JobStatusType.Finalised.Id && self.statusId() !== Enum.JobStatusType.Cancelled.Id && self.statusId() !== Enum.JobStatusType.Complete.Id && self.statusId() !== Enum.JobStatusType.Rejected.Id && self.statusId() !== Enum.JobStatusType.Referred.Id && (!self.taskings() || self.taskings().length == 0 || self.taskings().every(task => task.currentStatusId() === Enum.JobTeamStatusType.Complete.Id || task.currentStatusId() === Enum.JobTeamStatusType.CalledOff.Id || task.currentStatusId() === Enum.JobTeamStatusType.Untasked.Id)) && (!self.suppliers() || self.suppliers().length == 0 || self.suppliers().every((supplier) => { return supplier.Status.Id === Enum.JobSupplierStatusType.Complete.Id || supplier.Status.Id === Enum.JobSupplierStatusType.Cancelled.Id }));
    })

    self.canRejectJob = ko.pureComputed(() => {
        return (self.statusId() === Enum.JobStatusType.New.Id || self.statusId() === Enum.JobStatusType.Active.Id);
    })

    self.canAcknowledgeJob = ko.pureComputed(() => {
        return (self.statusId() === Enum.JobStatusType.New.Id || self.statusId() === Enum.JobStatusType.Rejected.Id);
    })

    self.canTaskJob = ko.pureComputed(() => {
        return self.statusId() !== Enum.JobStatusType.Finalised.Id && self.statusId() !== Enum.JobStatusType.Cancelled.Id && self.statusId() !== Enum.JobStatusType.Complete.Id && self.statusId() !== Enum.JobStatusType.Rejected.Id;
    })

    self.canCancelJob = ko.pureComputed(() => {
        return self.statusId() !== Enum.JobStatusType.Cancelled.Id && self.statusId() !== Enum.JobStatusType.Finalised.Id && self.statusId() !== Enum.JobStatusType.Referred.Id && (self.statusId() !== Enum.JobStatusType.Rejected.Id || (self.statusId() === Enum.JobStatusType.Rejected.Id && self.priorityId() === Enum.JobPriorityType.Rescue.Id)) && (!self.taskings() || self.taskings().length == 0 || self.taskings().every(task => task.currentStatusId() === Enum.JobTeamStatusType.Complete.Id || task.currentStatusId() === Enum.JobTeamStatusType.CalledOff.Id || task.currentStatusId() === Enum.JobTeamStatusType.Untasked.Id));
    })

    self.canReopenJob = ko.pureComputed(() => {
        return (self.statusId() === Enum.JobStatusType.Finalised.Id || self.statusId() === Enum.JobStatusType.Cancelled.Id || self.statusId() === Enum.JobStatusType.Complete.Id);
    })

    self.onStatusNameClick = function (_, f) {
        //only refresh this when the popup is OPENING not closing.
        if (f.delegateTarget.className == "jobstatus-dropdown-btn show") {
            self.refreshData();
        }
    }

    self.onStatusOptionClick = function (opt, e) {
        //pulling data from the self.statusOptions array as opt
        // if (e && e.stopPropagation) e.stopPropagation();
        if (!opt) return;

        const enabled = opt.enabled;
        const isEnabled = typeof enabled === "function" ? ko.utils.unwrapObservable(enabled) : !!enabled;
        if (!isEnabled) return;

        // hard-close the dropdown UI
        const dropdown = e?.target?.closest?.(".dropdown");
        const menu = dropdown?.querySelector?.(".dropdown-menu");
        const toggle = dropdown?.querySelector?.('[data-bs-toggle="dropdown"]');

        if (menu) menu.classList.remove("show");
        if (toggle) {
            toggle.classList.remove("show");
            toggle.setAttribute("aria-expanded", "false");
        }


        self.requestJobStatusChange(opt.key);
        return true;
    };


    self.requestJobStatusChange = function (newStatus) {
        console.log("Requesting job status change for job", self.id(), "to status ", newStatus);
        openJobStatusConfirmModal(self, newStatus);
    }


    // One entry per distinct tag name (case-insensitive), each carrying how
    // many raw actionRequiredTags share that name -- lets the pill list show
    // "Callback ×2" inline instead of a separate count row/line above it.
    self.actionRequiredTagsGrouped = ko.pureComputed(() => {
        const groups = new Map();
        const order = [];
        self.actionRequiredTags().forEach(tag => {
            const key = tag.name().toLowerCase();
            if (!groups.has(key)) {
                groups.set(key, { tag, count: 0 });
                order.push(key);
            }
            groups.get(key).count++;
        });
        return order.map(key => {
            const { tag, count } = groups.get(key);
            return { tag, label: count > 1 ? `${tag.name()} ×${count}` : tag.name() };
        });
    });

    // Counts raw actionRequiredTags, not the deduplicated list -- two
    // identical-named tags are still two outstanding actions to resolve,
    // even though the pill list below only ever shows one row for them.
    self.actionRequiredCountLabel = ko.pureComputed(() => {
        const count = self.actionRequiredTags().length;
        return count === 1 ? "1 outstanding action" : `${count} outstanding actions`;
    });

    self.typeName = ko.pureComputed(() => (self.jobType() && self.jobType().Name) || self.type());
    self.typeId = ko.pureComputed(() => (self.jobType() && self.jobType().Id) || self.type());
    self.tagsCsv = ko.pureComputed(() => self.tags().map(t => t.name()).join(", "));
    self.receivedAt = ko.pureComputed(() => (self.jobReceived() ? moment(self.jobReceived()).format("DD/MM/YYYY HH:mm:ss") : null));
    self.receivedAtShort = ko.pureComputed(() => (self.jobReceived() ? moment(self.jobReceived()).format("DD/MM/YY HH:mm:ss") : null));
    self.receivedAtTimeShort = ko.pureComputed(() => (self.jobReceived() ? moment(self.jobReceived()).format("HH:mm:ss") : null));
    self.receivedAtDateShort = ko.pureComputed(() => (self.jobReceived() ? moment(self.jobReceived()).format("DD/MM/YY") : null));
    self.latLongDisplay = ko.pureComputed(function () {
        var lat = self.address.latitude();
        var lng = self.address.longitude();
        if (!lat && !lng) {
            return "";
        }
        return lat + " / " + lng;
    });

    self.sectorName = ko.pureComputed(() => self.sector().name() || "Unassigned");

    self.rowHasFocus = ko.observable(false);
    self.popUpIsOpen = ko.observable(false);


    self.contactCalling = ko.pureComputed(() => {
        return self.contactCalled() ? "Yes" : "No";
    })

    self.incidentContactName = ko.pureComputed(() => {
        if (!self.contactCalled()) {
            return self.contactFirstName() + " " + self.contactLastName();
        } else {
            return self.callerFirstName() + " " + self.callerLastName();
        }
    });

    self.incidentContactNumber = ko.pureComputed(() => {
        if (!self.contactCalled()) {
            return self.contactPhoneNumber();
        } else {
            return self.callerPhoneNumber();
        }
    });

    self.lastDataUpdate = observable(new Date());
    self.lastTaskingDataUpdate = new Date();
    // Separate from lastDataUpdate -- that's bumped by updateFromJson on
    // every merge (push or fetch), which refreshData()'s cooldown can't use
    // directly: a caller that merges push data and then calls refreshData()
    // in the same tick would always see "just updated" and never actually
    // fetch. This only tracks real REST fetches.
    let _lastRefreshDataFetch = 0;
    self.lastIcemsUpdate = 0;
    // When actionRequiredTags was last merged (ms). Lets the batched
    // unresolved-actions fetch skip jobs a per-job fetch updated while the
    // batch was in flight.
    self.lastActionTagsUpdate = 0;

    // Minimum cooldown (ms) between single-job tasking fetches. Bulk/batch
    // refreshes update lastTaskingDataUpdate directly, so this gate also
    // prevents a single fetch right after a batch. Tighter when SignalR
    // push is disabled -- see pushMode.js.

    self.drawJobTargetRing = function () {
        drawJobTargetRing(self);
    };

    // (Periodic tasking refresh is now handled in bulk by main.js)

    self.expanded.subscribe((isExpanded) => {
        self.instantTask.popupActive(isExpanded || self.popUpIsOpen());
    });

    self.popUpIsOpen.subscribe((isOpen) => {
        self.instantTask.popupActive(isOpen || self.expanded());
    });

    // --- Last Refreshed Display ---
    // Computed for display: "Refreshed X ago"
    self.lastRefreshedAgo = ko.pureComputed(() => {
        if (deps.relativeUpdateTick) deps.relativeUpdateTick();
        return moment(self.lastDataUpdate()).fromNow();
    });

    // No per-job timer -- refreshed as part of the shared jobs/teams refresh
    // cycle (fetchAllUnacceptedNotifications in main.js) and by push
    // (NotificationAcknowledged/IUMReceived/UrgentIUMReceived).
    self.refreshUnacceptedNotifications = async function () {
        if (!self.icemsIncidentIdentifier()) return;

        try {
            const data = await fetchUnacknowledgedJobNotifications(self);

            const notificationDeps = {
                acknowledgeNotification: async (notificationId) => {
                    return await acknowledgeUnacceptedNotification(notificationId);
                },
                fetchMessageById: async (messageId) => {
                    return await deps.fetchMessageById(messageId);
                },
                acknowledgeIumMessage: async (notificationId, messageData) => {
                    return await deps.acknowledgeIumMessage(notificationId, messageData);
                },
                relativeUpdateTick,
                onAcknowledged: (notificationVm) => {
                    self.unacceptedNotifications.remove((n) => String(n?.id?.()) === String(notificationVm?.id?.()));
                    notifySuccess('Notification acknowledged.');
                },
                onAcknowledgeError: () => {
                    notifyError('Failed to acknowledge notification.');
                }
            };

            // Filter to ensure notifications belong to this job
            const models = (data || [])
                .filter(n => String(n?.JobId) === String(self.id()))
                .map(n => new UnacceptedNotification(n, notificationDeps));
            self.unacceptedNotifications(models);
        } catch (err) {
            console.error("Failed to fetch unacknowledged notifications:", err);
            notifyError('Failed to fetch unacknowledged notifications.');
        }
    };


    // ICEMS agency data: refreshed when the job is expanded (toggleAndLoad)
    // and by push (rsuReceived/iuaReceived/isuReceived in main.js) -- no
    // periodic poll. Push calls pass force:true (an authoritative "this
    // changed" signal shouldn't get swallowed by a cooldown); the
    // expand-triggered call doesn't, so re-expanding right after push
    // already refreshed it is a no-op.
    self.refreshIcemsIncident = async function (opts = {}) {
        const icemsId = self.icemsIncidentIdentifier();
        if (!icemsId) return;

        const force = opts.force === true;
        if (!force && Date.now() - self.lastIcemsUpdate < getSingleFetchCooldownMs()) {
            console.log("Skipping ICEMS incident fetch for job", self.id(), "due to cooldown");
            return;
        }
        self.lastIcemsUpdate = Date.now();

        try {
            const data = await fetchIcemsIncident(icemsId);
            if (data && Array.isArray(data.AgenciesInvolved)) {
                self._icemsAgenciesRaw(data.AgenciesInvolved);
            }
        } catch (err) {
            console.error("Failed to fetch ICEMS incident:", err);
        }
    };


    self.toggleAndLoad = function () {
        if (!self.expanded()) {
            self.fetchTasking();
            self.refreshData();
            self.refreshIcemsIncident();
        }
        self.expanded(!self.expanded())
    };

    self.typeShort = ko.pureComputed(() => {
        const fullType = self.type() || "";
        return fullType.replace(/Evacuation/i, 'Evac').trim();
    })

    self.attachAndFillTimelineModal = function () {
        console.log("Fetching timeline entries for job", self.id());
        attachAndFillTimelineModal(self)
    }

    self.openRadioLogModal = function (tasking) {
        deps.openRadioLogModal(tasking)
    };

    self.openNewOpsLogModal = function (job) {
        deps.openNewOpsLogModal(job)
    };

    self.updateTeamStatus = function (tasking, status, payload, cb) {
        deps.updateTeamStatus(tasking, status, payload, cb)
    }

    self.callOffTeam = function (tasking, payload, cb) {
        deps.callOffTeam(tasking, payload, cb)
    }

    self.untaskTeam = function (tasking, payload, cb) {
        deps.untaskTeam(tasking, payload, cb)
    }


    self.incompleteTaskingsOnly = ko.pureComputed(() =>
        self.taskings().filter(t => {
            const status = t.currentStatus();
            return status !== "Complete" && status !== "CalledOff" && status !== "Untasked";
        })
    );

    // The tasking whose ETA/ETC matters most for this incident (soonest
    // ETA, else soonest ETC) and its etaInfo -- drives the chip on the row.
    self.etaTasking = ko.pureComputed(() => primaryEtaTasking(self.taskings()));
    self.etaInfo = ko.pureComputed(() => {
        const t = self.etaTasking();
        return t ? t.etaInfo() : null;
    });
    self.etaTitle = ko.pureComputed(() => {
        const t = self.etaTasking();
        return t ? `${t.teamCallsign()}: ${t.etaInfo().title}` : '';
    });

    self.sortedTaskings = ko.pureComputed(() =>
        self.taskings().slice().sort((a, b) =>
            new Date(a.currentStatusTime) - new Date(b.currentStatusTime)
        )
    );

    self.sortedTags = ko.pureComputed(function () {
        if (!self.tags || !self.tags()) return [];
        // ensure array
        var arr = ko.unwrap(self.tags);

        // // ICEMS always first
        // arr = arr.slice().sort(function (a, b) {
        //     if (a.name === "ICEMS") return -1;
        //     if (b.name === "ICEMS") return 1;
        //     return a.name.localeCompare(b.name);
        // });

        return arr;
    });


    // Beacon allows incidents with no GPS fix; those get no map marker and
    // can't be zoomed to.
    self.hasLocation = ko.pureComputed(() =>
        Number.isFinite(self.address.latitude()) && Number.isFinite(self.address.longitude()));

    self.zoomToTitle = ko.pureComputed(() =>
        self.hasLocation() ? 'Zoom to' : 'No GPS location for this incident');

    self.addressDisplayOrGPS = ko.pureComputed(() => {

        if (self.address.prettyAddress()) {
            return self.address.prettyAddress();
        } else if (self.hasLocation()) {
            return `${self.address.latitude()}, ${self.address.longitude()}`;
        } else {
            return 'No location';
        }
    });

    self.identifierTrimmed = ko.pureComputed(() => {
        //trim leading zeros for compact display
        return self.identifier().replace(/^0+/, '') || '0';
    });

    self.ageSeconds = ko.pureComputed(() => {
        const d = self.receivedAt();
        return d ? Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000)) : null;
    });

    self.rowColour = ko.pureComputed(() => {
        if (self.priorityName() === 'Rescue' && self.typeName() === 'FR' && self.categoriesName() === 'Category1') {
            return 'row-rescue-fr1';
        }
        switch (self.priorityName()) {
            case 'Rescue': return 'row-rescue';
            case 'Priority': return 'row-priority';
            case 'Immediate': return 'row-immediate';
            case 'General': return 'row-general';
            default: return '';
        }
    });

    self.bannerBGColour = ko.pureComputed(() => {
        const style = jobsToUI(self);
        return style.fillcolor || '#6b7280ff'; // default gray
    })


    self.categoriesName = ko.pureComputed(() => {
        const beaconCats = {
            7: "Orange",
            8: "Red",
            9: "Category1",
            10: "Category2",
            11: "Category3",
            12: "Category4",
            13: "Category5"
        }
        if (!self.categories || self.categories().length === 0) return "";
        const c = self.categories()[0].Id;
        return beaconCats[c] || "";
    })


    self.categoriesNameNumberDash = ko.pureComputed(() => {
        const beaconCats = {
            7: "-Orange",
            8: "-Red",
            9: "-1",
            10: "-2",
            11: "-3",
            12: "-4",
            13: "-5"
        }
        if (!self.categories || self.categories().length === 0) return "";
        const c = self.categories()[0].Id;
        return beaconCats[c] || "";
    })


    self.categoriesParent = ko.pureComputed(() => {
        const beaconJobParentCats = {
            1: "Storm",
            2: "Support",
            4: "FloodSupport",
            5: "Rescue",
            6: "Tsunami"
        }
        if (!self.jobType) return "";
        const c = self.jobType().ParentId;
        return beaconJobParentCats[c] || "";
    })

    self.returnParentEntityName = ko.pureComputed(() => {
        if (self.entityAssignedTo.parentEntity()) {
            return self.entityAssignedTo.parentEntity().name();
        }
        return '-';
    })



    Job.prototype.updateFromJson = function (d = {}) {
        this.lastDataUpdate(new Date());
        d = splitLeanContactFields(d, this);

        // sector might be undefined or null. they mean different things
        if (d.Sector !== undefined) { //sector present in payload
            if (!this.sectorKnown()) this.sectorKnown(true);
            if (d.Sector === null) { //theres no sector assigned
                if (JSON.stringify(this.sector()) !== JSON.stringify(new Sector({}))) {
                    this.sector(new Sector({}));
                }
            } else {
                this.sector().updateFromJson(d.Sector);
            }
        }
        // scalars
        const setIfChanged = (obs, val) => { if (obs() !== val) obs(val); };
        if (d.Identifier !== undefined) setIfChanged(this.identifier, d.Identifier);
        if (d.Type !== undefined) setIfChanged(this.type, d.Type);

        if (d.CallerFirstName !== undefined) setIfChanged(this.callerFirstName, d.CallerFirstName || "");
        if (d.CallerLastName !== undefined) setIfChanged(this.callerLastName, d.CallerLastName || "");
        if (d.CallerPhoneNumber !== undefined) setIfChanged(this.callerPhoneNumber, d.CallerPhoneNumber || "");
        if (d.ContactFirstName !== undefined) setIfChanged(this.contactFirstName, d.ContactFirstName || "");
        if (d.ContactLastName !== undefined) setIfChanged(this.contactLastName, d.ContactLastName || "");
        if (d.ContactPhoneNumber !== undefined) setIfChanged(this.contactPhoneNumber, d.ContactPhoneNumber || "");

        if (d.PermissionToEnterPremises !== undefined) setIfChanged(this.permissionToEnterPremises, !!d.PermissionToEnterPremises);
        if (d.HowToEnterPremises !== undefined) setIfChanged(this.howToEnterPremises, d.HowToEnterPremises ?? null);
        if (d.JobReceived !== undefined) setIfChanged(this.jobReceived, d.JobReceived || null);
        if (d.LGA !== undefined) setIfChanged(this.lga, d.LGA || "");
        if (d.TaskingCategory !== undefined) setIfChanged(this.taskingCategory, d.TaskingCategory ?? 0);
        if (d.SituationOnScene !== undefined) setIfChanged(this.situationOnScene, d.SituationOnScene || "");
        if (d.EventId !== undefined) setIfChanged(this.eventId, d.EventId ?? null);
        if (d.PrintCount !== undefined) setIfChanged(this.printCount, d.PrintCount ?? 0);
        if (d.InFrao !== undefined) setIfChanged(this.inFrao, !!d.InFrao);
        if (d.ImageCount !== undefined) setIfChanged(this.imageCount, d.ImageCount ?? 0);

        if (d.ICEMSIncidentIdentifier !== undefined) setIfChanged(this.icemsIncidentIdentifier, d.ICEMSIncidentIdentifier || null);

        // structured
        if (d.JobPriorityType !== undefined) {
            setIfChanged(this.jobPriorityType, d.JobPriorityType || null);
        } else if (d.JobPriorityTypeId !== undefined) {
            // Some pushes (e.g. jobUpdated) send only the id, not the full
            // {Id,Name,Description} object -- resolve it from the static
            // enum instead of leaving jobPriorityType()/priorityName() stale.
            const resolved = _resolveEnumById(Enum.JobPriorityType, d.JobPriorityTypeId);
            if (resolved) setIfChanged(this.jobPriorityType, resolved);
        }

        if (d.JobStatusType !== undefined) {
            setIfChanged(this.jobStatusType, d.JobStatusType || null);
        } else if (d.JobStatusTypeId !== undefined) {
            const resolved = _resolveEnumById(Enum.JobStatusType, d.JobStatusTypeId);
            if (resolved) setIfChanged(this.jobStatusType, resolved);
        }

        if (d.JobType !== undefined) setIfChanged(this.jobType, d.JobType || null);

        if (d.EntityAssignedTo !== undefined) {
            const ea = d.EntityAssignedTo;
            setIfChanged(this.entityAssignedTo.id, ea?.Id ?? null);
            setIfChanged(this.entityAssignedTo.code, ea?.Code ?? "");
            setIfChanged(this.entityAssignedTo.name, ea?.Name ?? "");
            setIfChanged(this.entityAssignedTo.latitude, ea?.Latitude ?? null);
            setIfChanged(this.entityAssignedTo.longitude, ea?.Longitude ?? null);

            // Correct handling of ParentEntity -- distinguish "absent from
            // this (possibly partial) payload" from "explicitly null" (REST
            // responses always include the key; a push-derived Entity like
            // {Id, Code, Name} may simply not carry it at all).
            if (ea.ParentEntity === undefined) {
                // not part of this payload -- leave existing state as-is
            } else if (ea.ParentEntity === null) {
                if (this.entityAssignedTo.parentEntity() !== null) {
                    this.entityAssignedTo.parentEntity(null);
                }
            } else {
                const existingParent = this.entityAssignedTo.parentEntity();
                if (existingParent) {
                    setIfChanged(existingParent.id, ea.ParentEntity.Id ?? null);
                    setIfChanged(existingParent.code, ea.ParentEntity.Code ?? "");
                    setIfChanged(existingParent.name, ea.ParentEntity.Name ?? "");
                } else {
                    this.entityAssignedTo.parentEntity(new Entity(ea.ParentEntity));
                }
            }
        }

        if (d.Address !== undefined) {
            setIfChanged(this.address.gnafId, d.Address?.GnafId ?? null);
            setIfChanged(this.address.latitude, d.Address?.Latitude ?? null);
            setIfChanged(this.address.longitude, d.Address?.Longitude ?? null);
            setIfChanged(this.address.streetNumber, d.Address?.StreetNumber ?? "");
            setIfChanged(this.address.street, d.Address?.Street ?? "");
            setIfChanged(this.address.locality, d.Address?.Locality ?? "");
            setIfChanged(this.address.postCode, d.Address?.PostCode ?? "");
            setIfChanged(this.address.prettyAddress, d.Address?.PrettyAddress ?? "");
            setIfChanged(this.address.additionalAddressInfo, d.Address?.AdditionalAddressInfo ?? null);
        }

        if (Array.isArray(d.Tags)) {
            const newTags = d.Tags.map(t => new Tag(t));
            if (JSON.stringify(this.tags()) !== JSON.stringify(newTags)) {
                this.tags(newTags);
            }
        }
        if (Array.isArray(d.ActionRequiredTags)) {
            this.lastActionTagsUpdate = Date.now();
            const newActionTags = d.ActionRequiredTags
                .filter(t => t.TagGroupId === 27)
                .map(t => new Tag(t));
            if (JSON.stringify(this.actionRequiredTags()) !== JSON.stringify(newActionTags)) {
                this.actionRequiredTags(newActionTags);
            }
        }
        //ditch pscu categories
        if (Array.isArray(d.Categories)) {
            const newCats = d.Categories.filter(c => (c?.Id ?? 0) >= 9);
            if (JSON.stringify(this.categories()) !== JSON.stringify(newCats)) {
                this.categories(newCats);
            }
        }
    };

    self.addTasking = function (t) {
        if (!t || typeof t.id !== 'function') return;
        const id = t.id();
        if (!self.taskings().some(x => x.id() === id)) self.taskings.push(t);
        // ensure backref points to this canonical job
        if (!t.job || typeof t.job !== 'function' || t.job() !== self) {
            t.setJob(self);
        }
    };

    self.removeTasking = function (t) {
        if (!t || typeof t.id !== 'function') return;
        const id = t.id();
        self.taskings.remove(x => x.id() === id);
        if (t.job && typeof t.job === 'function' && t.job() === self) {
            t.setJob(null);
        }
    };

    self.openBeaconJobDetails = function () {
        const url = self.jobLink();
        console.log("Opening job in Beacon:", url);
        
        openURLInBeacon(url);
    }

    // ---- map focus (delegated) ----
    // Bound to the zoom-to buttons, so KO passes the click event; the
    // second click of a double-click (event.detail 2) zooms in to street
    // level. Programmatic calls pass no event and always do the normal focus.
    self.focusMap = function (_data, event) {
        if (self.isFilteredIn() === false) return;
        flyToJob(self, { street: event?.detail >= 2 });
    };

    self.toggleAndExpand = function () {
        console.log("Toggling job", self.id());
        self.toggleAndLoad();
        scrollToThisInTable();
    }

    self.focusAndExpandInList = function () {
        // expand the job row first so a map failure can't swallow the click
        self.expand();
        scrollToThisInTable();
        try {
            self.focusMap();
        } catch (err) {
            console.error("Failed to focus job on map", self.id(), err);
        }
    };


    function scrollToThisInTable() {
        setTimeout(() => {
            const row = document.querySelector(
                `tr.job-row[data-job-id="${self.id()}"]`
            );
            if (!row) return;

            // Scroll container is the top pane
            const container = document.querySelector('#paneBottom .table-responsive');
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


    self.mouseEnterAddressButton = function () {
        self.rowHasFocus(true);
    }
    self.mouseLeaveAddressButton = function () {
        self.rowHasFocus(false);
    }

    // ---- lifecycle hooks (delegated) ----
    self.onPopupOpen = function () {
        self.popUpIsOpen(true);
        if (self.rowHasFocus()) return;
        self.focusAndExpandInList();
        self.refreshDataAndTasking();
    };

    self.onPopupClose = function () {
        self.popUpIsOpen(false);
        if (self.rowHasFocus()) return;
        self.collapse();
    };

    self.refreshDataAndTasking = function (opts = {}) {
        self.fetchTasking(opts);
        self.refreshData(opts);
        self.refreshIcemsIncident(opts);
    }

    // Manual "refresh this incident" trigger (see the refresh button next to
    // "Refreshed X ago" in tasking.html) -- forced, since a deliberate click
    // should never silently no-op because of a cooldown meant to dedupe
    // background timer/push refreshes. Covers every piece of a job's data,
    // including unaccepted notifications, which refreshDataAndTasking
    // doesn't (that one's also used by paths that shouldn't imply "and
    // check ICEMS notifications too").
    self.refreshAllData = function () {
        self.refreshDataAndTasking({ force: true });
        self.refreshUnacceptedNotifications();
    }

    self.fetchTasking = function (opts = {}) {
        const force = opts.force === true;
        if (!force) {
            const now = Date.now();
            const last = self.lastTaskingDataUpdate?.getTime?.() ?? 0;
            if (now - last < getSingleFetchCooldownMs()) {
                console.log("Skipping tasking fetch for job", self.id(), "due to cooldown");
                return; // recently refreshed (single or batch), skip
            }
        }
        self.taskingLoading(true);
        // Returned so callers can tell when it's done (refreshScheduler).
        return fetchJobTasking(self.id(), () => {
            self.taskingLoading(false);
        });
    };

    self.refreshData = async function (opts = {}) {
        const force = opts.force === true;
        if (!force && Date.now() - _lastRefreshDataFetch < getSingleFetchCooldownMs()) {
            console.log("Skipping job data fetch for job", self.id(), "due to cooldown");
            return;
        }
        _lastRefreshDataFetch = Date.now();
        self.dataLoading(true);
        fetchUnresolvedActionsLog(self);
        fetchJobById(self.id(), () => {
            //update the timestamp via the json parse function somewhere in here
            //dont do it here
            self.dataLoading(false);
            // Success or failure: never hide a job indefinitely.
            self.awaitingFullData(false);
        });
        fetchSuppliersForJob(self.id()).then(suppliers => {
            self.suppliers(suppliers);
        });
    };


}

