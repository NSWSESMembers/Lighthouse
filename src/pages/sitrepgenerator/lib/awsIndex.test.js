import { describe, it, expect, vi } from 'vitest';
import { CheckoutLostError, SITREP_INDEX_URL, createAwsIndex, eventNumberProblem } from './awsIndex.js';
import { EVENT_NUMBER } from '../../../../lambda/sitrep-v2/validate.mjs';
import { lambdaForTests } from './lambdaForTests.js';

// Everything invented.
const hq = { type: 'unit', id: '1', name: 'Demo Unit', contact: 'Sample Name' };
const details = { sitrepNumber: '1', date: '2026-10-15', preparedName: 'Sample Name' };
const answer = (status, body) => new Response(body && JSON.stringify(body), { status });
const indexOver = (fetchImpl) => createAwsIndex({ token: () => 'demo-token', fetchImpl, wait: async () => {} });

describe('AWS index', () => {
  it('sends the token but no cookies, and none of the personal details it is handed', async () => {
    const fetchImpl = vi.fn(async () => answer(200, {}));
    const index = indexOver(fetchImpl);
    await index.createEvent({ hq, eventNumber: ' EV-1 ', eventName: 'Sample Name' });
    await index.saveIssue('unit.1.a', { details, opsLogIds: ['5'], publish: false, memberId: '9' });
    fetchImpl.mock.calls.forEach(([url, options]) => {
      expect(url.startsWith(SITREP_INDEX_URL)).toBe(true);
      expect(options).toMatchObject({ credentials: 'omit', headers: { Authorization: 'Bearer demo-token' } });
      expect(options.body).not.toMatch(/Sample|memberId/);
    });
  });

  it('releases in a request that outlives the page, sent straight away', () => {
    const fetchImpl = vi.fn(async () => answer(204));
    indexOver(fetchImpl).release('unit.1.a', '1', 'c');
    expect(fetchImpl.mock.calls[0][1].keepalive).toBe(true);
  });

  it('retries a save until it lands, without saving it twice', async () => {
    const lambda = lambdaForTests();
    const real = lambda.fetchAs('1', 'demo');
    const event = await indexOver(real).createEvent({ hq, eventNumber: 'EV-1' });
    let calls = 0;
    const index = indexOver(async (...args) => {
      calls += 1;
      if (calls === 1) return answer(409, { error: 'busy', message: 'Please try again.' });
      const response = await real(...args);
      if (calls === 2) throw new TypeError('Failed to fetch'); // it landed, but the answer was lost
      return response;
    });
    await index.saveIssue(event.id, { details, opsLogIds: ['5'], publish: false });
    expect(calls).toBe(3);
    expect(await index.issues(event.id)).toHaveLength(1);
  });

  it('gives up on a save that keeps failing, and doesn’t repeat one that was refused', async () => {
    const down = vi.fn(async () => answer(503));
    await expect(indexOver(down).saveIssue('e', { details, opsLogIds: ['5'], publish: false })).rejects.toThrow('HTTP 503');
    expect(down).toHaveBeenCalledTimes(5);
    const lost = vi.fn(async () => answer(409, { error: 'checkout_lost', message: 'x', by: '2' }));
    const error = await indexOver(lost).saveIssue('e', { details, opsLogIds: ['5'], publish: false }).catch((e) => e);
    expect(error).toBeInstanceOf(CheckoutLostError);
    expect([error.by, lost.mock.calls.length]).toEqual(['2', 1]);
  });

  it('explains a refused sign-in and a lost connection', async () => {
    await expect(indexOver(async () => answer(403, { message: 'Forbidden' })).list(hq)).rejects.toThrow('sign-in wasn’t accepted');
    const offline = async () => Promise.reject(new TypeError('Failed to fetch'));
    await expect(indexOver(offline).list(hq)).rejects.toThrow('Couldn’t reach');
  });

  it('allows the event numbers the Lambda does', () => {
    ['25/0412', 'EV-1', 'a b_c.d', '', '-1', 'Name, A', 'x'.repeat(33), 'O’Demo'].forEach((number) => {
      expect([number, eventNumberProblem(number) === '']).toEqual([number, EVENT_NUMBER.test(number)]);
    });
  });
});
