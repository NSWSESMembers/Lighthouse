// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import L from 'leaflet';
import { clampDelta, leaderEnd, segmentEntry, initPopupDrag, isDragExempt } from './popupDrag.js';

describe('leaderEnd', () => {
  const box = { left: 0, top: 0, right: 300, bottom: 200 };
  it('leaves from the bottom centre, where the arrow sits, for any marker below', () => {
    expect(leaderEnd(box, 150, 400)).toEqual({ x: 150, y: 198 });
    expect(leaderEnd(box, -500, 260)).toEqual({ x: 150, y: 198 });
    expect(leaderEnd(box, 900, 201)).toEqual({ x: 150, y: 198 });
  });
  it('leaves from the top centre for a marker above', () => {
    expect(leaderEnd(box, 400, -50)).toEqual({ x: 150, y: 2 });
  });
  it('leaves from the middle of the side for a marker level with the popup', () => {
    expect(leaderEnd(box, -300, 20)).toEqual({ x: 2, y: 100 });
    expect(leaderEnd(box, 700, 180)).toEqual({ x: 298, y: 100 });
  });
  it('draws nothing with the marker under the popup', () => {
    expect(leaderEnd(box, 100, 100)).toBeNull();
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

describe('segmentEntry', () => {
  const ring = { cx: 0, cy: 0, r: 20 };
  const tab = { left: -14, top: -33, right: 14, bottom: -9 };
  it('stops a line aimed at the centre on the ring', () => {
    expect(segmentEntry({ x: 100, y: 0 }, { x: 0, y: 0 }, [ring])).toBeCloseTo(0.8);
    expect(segmentEntry({ x: 0, y: 200 }, { x: 0, y: 0 }, [ring])).toBeCloseTo(0.9);
  });
  it('stops on the code tab when that is met first', () => {
    // Straight down onto the pin: the tab top (y -33), not the ring (y -20)
    expect(segmentEntry({ x: 0, y: -133 }, { x: 0, y: 0 }, [ring, tab])).toBeCloseTo(100 / 133);
    // From the side, the ring comes first
    expect(segmentEntry({ x: 100, y: 0 }, { x: 0, y: 0 }, [ring, tab])).toBeCloseTo(0.8);
  });
  it('is 0 from inside a shape and 1 when the segment misses them all', () => {
    expect(segmentEntry({ x: 5, y: 5 }, { x: 0, y: 0 }, [ring])).toBe(0);
    expect(segmentEntry({ x: 100, y: 100 }, { x: 60, y: 100 }, [ring, tab])).toBe(1);
  });
});

describe('isDragExempt', () => {
  const html = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d; };

  it('exempts controls and the clickable tasking rows, including the text in them', () => {
    const d = html(`<button><i id="i"></i></button>
      <table><tbody><tr class="job-popup__tasking-row"><td id="td">DEM04</td></tr></tbody></table>
      <ul><li class="veh-pop__tasking-item--no-job"><span id="sp">x</span></li></ul>
      <span class="no-drag" id="nd">9 Blackbutt St</span>`);
    for (const id of ['i', 'td', 'sp', 'nd']) expect(isDragExempt(d.querySelector('#' + id))).toBe(true);
  });

  it('leaves plain popup content draggable', () => {
    const d = html('<div class="job-popup"><div id="jobType">FR - Tasked</div><table><thead><tr><th id="th">Team</th></tr></thead></table></div>');
    expect(isDragExempt(d.querySelector('#jobType'))).toBe(false);
    expect(isDragExempt(d.querySelector('#th'))).toBe(false);
  });
});
