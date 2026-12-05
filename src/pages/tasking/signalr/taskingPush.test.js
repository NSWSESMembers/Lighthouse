import { describe, it, expect, vi } from 'vitest';
import { handleTaskingPush } from './taskingPush.js';

function makeVm({ job = true, team = true, echo = false } = {}) {
    const jobRef = { id: () => 3, refreshDataAndTasking: vi.fn() };
    const teamRef = { id: () => 2, refreshData: vi.fn(), refreshDataAndTasking: vi.fn() };
    const tasking = { isOwnChangeEcho: vi.fn(() => echo) };
    const vm = {
        jobsById: new Map(job ? [[3, jobRef]] : []),
        teamsById: new Map(team ? [[2, teamRef]] : []),
        upsertTaskingFromPayload: vi.fn(() => tasking),
        scheduleTaskingRefresh: vi.fn(),
    };
    return { vm, jobRef, teamRef, tasking };
}
const message = { Id: 1, TeamId: 2, JobId: 3, CurrentStatus: 'Enroute', CurrentStatusId: 3, TimeStatusSet: '2026-12-05T03:35:00+00:00' };

describe('handleTaskingPush', () => {
    it('applies someone else\'s change and fetches the job\'s taskings for the ETA/ETC', () => {
        const { vm, jobRef, teamRef } = makeVm();
        handleTaskingPush(vm, message);
        expect(vm.upsertTaskingFromPayload).toHaveBeenCalledWith(message, { jobContext: jobRef, teamContext: teamRef });
        expect(vm.scheduleTaskingRefresh).toHaveBeenCalledWith(jobRef);
        expect(teamRef.refreshData).toHaveBeenCalledWith({ force: true });
    });

    it('applies the echo of our own change without fetching again', () => {
        const { vm, teamRef, tasking } = makeVm({ echo: true });
        handleTaskingPush(vm, message);
        expect(vm.upsertTaskingFromPayload).toHaveBeenCalled();
        expect(tasking.isOwnChangeEcho).toHaveBeenCalledWith(message);
        expect(vm.scheduleTaskingRefresh).not.toHaveBeenCalled();
        expect(teamRef.refreshData).not.toHaveBeenCalled();
    });

    it('falls back to the full refresh when the job or team isn\'t held', () => {
        const { vm, teamRef } = makeVm({ job: false });
        handleTaskingPush(vm, message);
        expect(vm.upsertTaskingFromPayload).not.toHaveBeenCalled();
        expect(vm.scheduleTaskingRefresh).not.toHaveBeenCalled();
        expect(teamRef.refreshDataAndTasking).toHaveBeenCalledWith({ force: true });
    });
});
