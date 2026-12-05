// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import L from 'leaflet';
import { clampDelta, leaderEnd, initPopupDrag } from './popupDrag.js';

describe('leaderEnd', () => {
  const box = { left: 0, top: 0, right: 300, bottom: 200 };
  const opts = { radius: 12, half: 13, inset: 2 };
  it('meets the bottom edge straight above a marker below', () => {
    expect(leaderEnd(box, 150, 400, opts)).toEqual({ x: 150, y: 198 });
  });
  it('meets the left edge for a marker off to the left', () => {
    expect(leaderEnd(box, -300, 100, opts)).toEqual({ x: 2, y: 100 });
  });
  it('stays clear of the rounded corner, off a corner', () => {
    // 10 px past the right edge, 700 px below: the bottom edge, held in.
    expect(leaderEnd(box, 310, 900, opts)).toEqual({ x: 275, y: 198 });
    // Far out to the right, a little below: the right edge, held in.
    expect(leaderEnd(box, 1000, 250, opts)).toEqual({ x: 298, y: 175 });
  });
  it('uses the middle of an edge too short to hold clear of both corners', () => {
    expect(leaderEnd({ left: 0, top: 0, right: 40, bottom: 200 }, 20, 400, opts)).toEqual({ x: 20, y: 198 });
  });
  it('draws nothing with the marker under the popup', () => {
    expect(leaderEnd(box, 100, 100, opts)).toBeNull();
  });
});

describe('clampDelta', () => {
  const bounds = { left: 0, top: 0, right: 1000, bottom: 800 };
  const rect = { left: 400, top: 300, right: 600, bottom: 500 };
  it('passes a delta that keeps the popup inside the map', () => {
    expect(clampDelta(100, -100, rect, bounds, 4)).toEqual({ dx: 100, dy: -100 });
  });
  it('stops the popup at the map edges, less the margin', () => {
    expect(clampDelta(5000, 5000, rect, bounds, 4)).toEqual({ dx: 396, dy: 296 });
    expect(clampDelta(-5000, -5000, rect, bounds, 4)).toEqual({ dx: -396, dy: -296 });
  });
});

describe('initPopupDrag', () => {
  function makeMap() {
    const el = document.createElement('div');
    el.style.width = '800px';
    el.style.height = '600px';
    document.body.appendChild(el);
    const map = L.map(el, { fadeAnimation: false, zoomAnimation: false }).setView([-33.87, 151.21], 12);
    initPopupDrag(map);
    return map;
  }

  it('adds one grip to an open popup, and no second grip on reopen', () => {
    const map = makeMap();
    const popup = L.popup().setLatLng([-33.87, 151.21]).setContent('hi').openOn(map);
    expect(popup.getElement().querySelectorAll('.lh-popup-grip')).toHaveLength(1);
    map.closePopup();
    popup.openOn(map);
    expect(popup.getElement().querySelectorAll('.lh-popup-grip')).toHaveLength(1);
    map.remove();
  });

  it('snaps a moved popup back to its own offset on close', () => {
    const map = makeMap();
    const popup = L.popup({ offset: [0, 7] }).setLatLng([-33.87, 151.21]).setContent('hi').openOn(map);
    // Simulate the state a finished drag leaves behind.
    popup._lhDrag.moved = true;
    popup._lhDrag.baseOffset = L.point(0, 7);
    popup.options.offset = L.point(120, -80);
    L.DomUtil.addClass(popup.getElement(), 'lh-popup--moved');

    vi.useFakeTimers();
    map.closePopup();
    expect(L.point(popup.options.offset)).toEqual(L.point(0, 7));
    expect(popup._lhDrag.moved).toBe(false);
    // Still looks moved while Leaflet fades it out...
    expect(popup.getElement().classList.contains('lh-popup--moved')).toBe(true);
    vi.advanceTimersByTime(300);
    // ...and back to normal once it's gone.
    expect(popup.getElement().classList.contains('lh-popup--moved')).toBe(false);
    vi.useRealTimers();
    map.remove();
  });

  it('restores the look at once when reopened mid-fade', () => {
    const map = makeMap();
    const popup = L.popup().setLatLng([-33.87, 151.21]).setContent('hi').openOn(map);
    popup._lhDrag.moved = true;
    popup._lhDrag.baseOffset = L.point(0, 7);
    L.DomUtil.addClass(popup.getElement(), 'lh-popup--moved');
    map.closePopup();
    popup.openOn(map);
    expect(popup.getElement().classList.contains('lh-popup--moved')).toBe(false);
    map.remove();
  });

  it('skips autoPan while a popup is moved', () => {
    const map = makeMap();
    const popup = L.popup({ autoPan: true }).setLatLng([-33.87, 151.21]).setContent('hi').openOn(map);
    // Leaflet's _adjustPan stops any running pan animation first thing, so
    // a stub animation shows whether the real autoPan ran at all.
    let stops = 0;
    map._panAnim = { stop: () => { stops++; } };
    popup._autopanning = false;
    popup._adjustPan();
    expect(stops).toBe(1);
    popup._lhDrag.moved = true;
    popup._adjustPan();
    expect(stops).toBe(1);
    map._panAnim = null;
    map.remove();
  });
});
