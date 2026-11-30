import { describe, it, expect, vi, beforeEach } from 'vitest';
import { request } from './core/request.js';
import { list } from './aircraft.js';

vi.mock('./core/request.js', () => ({ request: vi.fn() }));

const ctx = { host: 'https://beacon.test', token: 'tok', userId: 'u1' };

beforeEach(() => {
  vi.mocked(request).mockReset().mockResolvedValue({ type: 'FeatureCollection', features: [] });
});

describe('list', () => {
  it('requests the aircraft feed with the token', async () => {
    const result = await list(ctx);
    const [url, opts] = vi.mocked(request).mock.calls[0];
    expect(url).toBe('https://beacon.test/Api/v1/Aircraft?LighthouseFunction=aircraftList&userId=u1');
    expect(opts.token).toBe('tok');
    expect(result.type).toBe('FeatureCollection');
  });
});
