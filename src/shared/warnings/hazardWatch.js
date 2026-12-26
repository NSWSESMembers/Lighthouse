/*
  NSW SES HazardWatch active warnings as a plain list, for pages that offer
  them to pick from. The feed is fetched the way LAD's map layer does it
  (src/pages/tasking/mapLayers/hazardwatch.js): by the background script, the
  live feed on live Beacon and the training feed everywhere else.
*/

const LIVE_API = 'https://apibeacon.ses.nsw.gov.au';
const LEVELS = ['Emergency Warning', 'Watch and Act', 'Advice'];

export const hazardWatchMessage = (apiHost) =>
  String(apiHost || '').replace(/\/+$/, '') === LIVE_API ? 'hazard-watch' : 'hazard-watch-training';

const oneLine = (text) => String(text || '').replace(/\s+/g, ' ').trim();

/**
 * @param {object} feed  the GeoJSON FeatureCollection
 * @returns {{title: string, level: string, action: string, event: string, url: string}[]}  most severe first
 */
export function parseHazardWatch(feed) {
  if (!Array.isArray(feed?.features)) throw new Error('HazardWatch didn’t send a list of warnings');
  const rank = (w) => (LEVELS.indexOf(w.level) + 1 || LEVELS.length + 1);
  return feed.features
    .map(({ properties: p = {} }) => ({
      title: oneLine(p.hw_title || p.hw_headline),
      level: oneLine(p['hw_AustralianWarningSystem:WarningLevel']),
      action: oneLine(p['hw_AustralianWarningSystem:CallToAction']),
      event: oneLine(p.hw_event),
      url: oneLine(p.hw_id).replace(/([^:])\/{2,}/g, '$1/'),
    }))
    .filter((w) => w.title && /^https?:/.test(w.url))
    .sort((a, b) => rank(a) - rank(b));
}

/**
 * @param {object} deps
 * @param {string} deps.apiHost  Beacon API base, which picks the live or training feed
 * @param {(message: object) => Promise<object>} deps.sendMessage  to the background script
 */
export async function fetchHazardWatchWarnings({ apiHost, sendMessage }) {
  return parseHazardWatch(await sendMessage({ type: hazardWatchMessage(apiHost) }));
}
