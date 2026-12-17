// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import ko from 'knockout';
import { enrouteLinks, distanceText, arrowFractions, msUntilNextStale } from './enrouteLines.js';

const NOW = Date.parse('2026-12-05T10:00:00+11:00');

const job = (id, lat, lng, filteredIn = true) => ({
  identifier: ko.observable(id),
  isFilteredIn: ko.observable(filteredIn),
  address: { latitude: ko.observable(lat), longitude: ko.observable(lng) },
});
const tasking = (status, j) => ({ id: ko.observable(Math.random()), currentStatus: ko.observable(status), job: j });
const asset = (lat, lng, lastSeen = '2026-12-05T09:58:00+11:00') => ({
  latitude: ko.observable(lat), longitude: ko.observable(lng), lastSeen: ko.observable(lastSeen),
});
const team = (taskings, assets, filteredIn = true) => ({
  callsign: ko.observable('TEST01'),
  isFilteredIn: ko.observable(filteredIn),
  taskings: ko.observableArray(taskings),
  trackableAssets: ko.observableArray(assets),
  defaultAsset: ko.pureComputed(() => assets[0] || null),
});

describe('enrouteLinks', () => {
  it('links an Enroute team asset to its incident', () => {
    const links = enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [asset(-33.8, 151.1)])], NOW);
    expect(links).toHaveLength(1);
    expect(links[0].from).toEqual([-33.8, 151.1]);
    expect(links[0].to).toEqual([-33.9, 151.2]);
    expect(links[0].fixAgeMin).toBe(2);
    expect(links[0].metres).toBeGreaterThan(14000);
  });

  it('skips other statuses, hidden incidents and hidden teams', () => {
    const a = asset(-33.8, 151.1);
    expect(enrouteLinks([team([tasking('Tasked', job('J1', -33.9, 151.2)), tasking('Onsite', job('J2', -33.9, 151.2))], [a])], NOW)).toEqual([]);
    expect(enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2, false))], [a])], NOW)).toEqual([]);
    expect(enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [a], false)], NOW)).toEqual([]);
  });

  it('skips teams without a positioned asset and incidents without a location', () => {
    expect(enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [])], NOW)).toEqual([]);
    expect(enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [asset(null, null)])], NOW)).toEqual([]);
    expect(enrouteLinks([team([tasking('Enroute', job('J1', null, ''))], [asset(-33.8, 151.1)])], NOW)).toEqual([]);
  });

  it('has no fix age when lastSeen is missing', () => {
    const links = enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [asset(-33.8, 151.1, '')])], NOW);
    expect(links[0].fixAgeMin).toBeNull();
  });
});

describe('distanceText', () => {
  it('uses metres under 1 km', () => {
    expect(distanceText(420.4)).toBe('420 m');
    expect(distanceText(2345)).toBe('2.3 km');
  });
});

describe('arrowFractions', () => {
  it('has none on a line too short to see, the midpoint when one fits', () => {
    expect(arrowFractions(20)).toEqual([]);
    expect(arrowFractions(60)).toEqual([0.5]);
  });

  it('spaces several evenly along a long line', () => {
    expect(arrowFractions(400)).toEqual([0.125, 0.375, 0.625, 0.875]);
  });
});

describe('msUntilNextStale', () => {
  const link = (lastSeen) => enrouteLinks([team([tasking('Enroute', job('J1', -33.9, 151.2))], [asset(-33.8, 151.1, lastSeen)])], NOW)[0];

  it('times the redraw for when the freshest-to-expire line passes 15 minutes', () => {
    // Seen 2 min and 10 min ago: the 10-minute one goes stale first, at 16 whole minutes
    expect(msUntilNextStale([link('2026-12-05T09:58:00+11:00'), link('2026-12-05T09:50:00+11:00')], NOW)).toBe(6 * 60000);
  });

  it('has nothing to wait for when every line is already stale or has no fix time', () => {
    expect(msUntilNextStale([link('2026-12-05T09:30:00+11:00'), link('')], NOW)).toBeNull();
    expect(msUntilNextStale([], NOW)).toBeNull();
  });
});
