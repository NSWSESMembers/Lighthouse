import { request } from './core/request.js';

/**
 * Tracked firefighting and emergency aircraft (planes and helicopters).
 * A GeoJSON FeatureCollection of Points; each feature's properties carry
 * `assetType` ("Aircraft" or "Helicopter"), `label`, `registration`,
 * `make`/`model`, `track`, `distress`, `lastEvent`, and `fixAt`/`lastEventAt`
 * in epoch seconds. Any of the descriptive fields can be missing.
 *
 * @param {{host: string, userId?: string, token: string, signal?: AbortSignal}} ctx
 * @returns {Promise<{type: 'FeatureCollection', features: object[]}>}
 */
export function list(ctx = {}) {
  const { host, userId = 'notPassed', token, signal } = ctx;
  return request(host + '/Api/v1/Aircraft?LighthouseFunction=aircraftList&userId=' + userId, { token, signal });
}
