/*
  The wording the Situation generator writes. Pure: the counts come from
  Beacon's Jobs Summary report (summary/data/summaryCounts.js reads it).
*/

import moment from 'moment';

/** Incident types and rescue categories, as the report names them: [one, many]. */
const TYPE_WORDS = {
  Storm: ['storm incident', 'storm incidents'],
  'Flood Misc': ['flood miscellaneous incident', 'flood miscellaneous incidents'],
  FR: ['flood rescue', 'flood rescues'],
  Support: ['support incident', 'support incidents'],
  RCR: ['road crash rescue', 'road crash rescues'],
  WR: ['water rescue', 'water rescues'],
  VR: ['vertical rescue', 'vertical rescues'],
  CFR: ['community first responder incident', 'community first responder incidents'],
  LAR: ['large animal rescue', 'large animal rescues'],
  GLR: ['general land rescue', 'general land rescues'],
  PAD: ['public access defibrillator incident', 'public access defibrillator incidents'],
  'Medical Resupply': ['medical resupply', 'medical resupplies'],
  'Fodder Drop': ['fodder drop', 'fodder drops'],
  Resupply: ['resupply', 'resupplies'],
  'Vet Assistance': ['vet assistance incident', 'vet assistance incidents'],
};
const FLOOD_RESCUE = 'FR';
const TOP = 3;

/**
 * The most common types, most first. Flood rescues take the last place if
 * there are any and they wouldn't otherwise make it.
 *
 * @param {Record<string, number>} counts  report rows by name
 * @returns {Array<[string, number]>}
 */
export function topTypes(counts) {
  const ranked = Object.keys(TYPE_WORDS)
    .map((name) => [name, counts[name] || 0])
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, TOP);
  const rescue = ranked.find(([name]) => name === FLOOD_RESCUE);
  if (rescue && !top.includes(rescue)) top[TOP - 1] = rescue;
  return top;
}

const listed = (items) =>
  items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items.join('');

/** @param {'impacting'|'impacted'|'forecast'} [args.timing] */
export function weatherSentence({ type, location, timing }) {
  const event = type === 'Severe Weather' ? 'Severe Weather event' : type || 'Severe Weather event';
  const where = location ? `${location} area` : 'event location';
  if (timing === 'forecast') {
    return `The Bureau of Meteorology forecasts that a ${event} will impact the ${where}. This has the potential to increase operational activity.`;
  }
  const impact = timing === 'impacted' ? 'has impacted' : 'is impacting';
  return `A ${event} ${impact} the ${where}, resulting in an increase in operational activity.`;
}

/**
 * @param {object} args
 * @param {string} args.startDate  yyyy-mm-dd
 * @param {string} args.startTime  HH:mm
 * @param {string} args.location
 * @param {{total: number, counts: Record<string, number>}} args.stats
 */
export function statsSentences({ startDate, startTime, location, stats }) {
  const words = ([name, count]) => `${count} ${TYPE_WORDS[name][count === 1 ? 0 : 1]}`;
  const top = topTypes(stats.counts);
  // Every incident of the one type: name it in place of "incidents".
  const only = top.length === 1 && top[0][1] === stats.total;
  const received = only ? words(top[0]) : `${stats.total || 'no'} ${stats.total === 1 ? 'incident' : 'incidents'}`;
  const since =
    `Since ${startTime} on ${moment(startDate, 'YYYY-MM-DD').format('Do MMMM')}, ${received} ${stats.total === 1 ? 'has' : 'have'} ` +
    `been received in the ${location ? `${location} area` : 'event location'}.`;
  return only || !top.length ? since : `${since} This includes ${listed(top.map(words))}.`;
}
