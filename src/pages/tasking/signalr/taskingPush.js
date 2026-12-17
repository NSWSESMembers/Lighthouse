// taskingUpdated / taskingCreated SignalR pushes. The push carries the
// status and its time (TimeStatusSet) but never the ETA/ETC -- see
// knownEvents.js for its shape. vm is the LAD view model (main.js).
export function handleTaskingPush(vm, message) {
    const jobRef = vm.jobsById.get(message.JobId);
    const teamRef = vm.teamsById.get(message.TeamId);

    if (jobRef && teamRef) {
        // Both sides are already tracked locally, so the push payload
        // alone is enough -- upsertTaskingFromPayload patches an
        // existing tasking (updateFrom, field-by-field) or constructs
        // and links a new one, using the refs we already have instead
        // of the nested {Job, Team} objects it normally expects (this
        // flat payload doesn't carry those). That applies the status and
        // its time (TimeStatusSet) with no round-trip, but the push never
        // carries the ETA/ETC.
        const t = vm.upsertTaskingFromPayload(message, { jobContext: jobRef, teamContext: teamRef });

        // The echo of a change made here: afterOwnTaskingChange has
        // already applied it and is fetching the result.
        if (t?.isOwnChangeEcho(message)) return;

        // Anyone else's change, including one that only moved the
        // ETA/ETC (same status and time as we hold, so nothing in
        // the push shows it): fetch the job's taskings to bring the
        // estimate. Merged per job, so a burst makes one request.
        vm.scheduleTaskingRefresh(jobRef);

        // Tasking status changes (Enroute/Onsite/etc) are closely
        // tied to the team's own state, but this payload doesn't
        // carry the team's own fields -- pull a fresh copy of the
        // whole team. force: true -- SignalR telling us this
        // specific thing changed is an authoritative signal, not a
        // generic "might be stale" trigger like an expand-click or
        // timer, so it shouldn't get swallowed by a cooldown that
        // happened to be bumped by something unrelated moments ago.
        teamRef.refreshData({ force: true });
        return;
    }

    // Job or team itself isn't tracked locally -- nothing to link
    // the tasking to, so fall back to their normal refresh path,
    // forced for the same reason as above.
    jobRef?.refreshDataAndTasking({ force: true });
    teamRef?.refreshDataAndTasking({ force: true });
}
