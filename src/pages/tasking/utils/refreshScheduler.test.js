import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRefreshScheduler } from './refreshScheduler.js';

describe('createRefreshScheduler', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it('merges requests made before the timer fires into one run', async () => {
        const s = createRefreshScheduler({ delayMs: 400 });
        const run = vi.fn(() => Promise.resolve());
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(200);
        s.request('job:1', run);
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(400);
        expect(run).toHaveBeenCalledTimes(1);
        expect(s.isPending('job:1')).toBe(false);
    });

    it('keeps keys apart', async () => {
        const s = createRefreshScheduler({ delayMs: 400 });
        const a = vi.fn(), b = vi.fn();
        s.request('job:1', a);
        s.request('job:2', b);
        await vi.advanceTimersByTimeAsync(400);
        expect(a).toHaveBeenCalledTimes(1);
        expect(b).toHaveBeenCalledTimes(1);
    });

    it('queues exactly one more run for requests made while a fetch is in flight', async () => {
        const s = createRefreshScheduler({ delayMs: 400 });
        let finish;
        const run = vi.fn(() => new Promise(r => { finish = r; }));
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(400);
        expect(run).toHaveBeenCalledTimes(1);

        s.request('job:1', run);
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(1000);
        expect(run).toHaveBeenCalledTimes(1); // still in flight

        finish();
        await vi.advanceTimersByTimeAsync(400);
        expect(run).toHaveBeenCalledTimes(2);
        finish();
        await vi.advanceTimersByTimeAsync(1000);
        expect(run).toHaveBeenCalledTimes(2);
        expect(s.isPending('job:1')).toBe(false);
    });

    it('carries on after a run fails', async () => {
        const s = createRefreshScheduler({ delayMs: 400 });
        const run = vi.fn(() => Promise.reject(new Error('nope')));
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(400);
        expect(s.isPending('job:1')).toBe(false);
        s.request('job:1', run);
        await vi.advanceTimersByTimeAsync(400);
        expect(run).toHaveBeenCalledTimes(2);
    });
});
