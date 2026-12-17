// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { guardMiniMapEcho, GESTURE_MS } from './miniMapEcho.js';

function fakeControl() {
    const container = document.createElement('div');
    return {
        _container: container,
        _mainMapMoving: true,
        _miniMapMoving: false,
        _mainMap: { setView: vi.fn() },
        _miniMap: { getCenter: () => ({ lat: 1, lng: 2 }) },
        _decideZoom: () => 9,
        _shadowRect: { setStyle: vi.fn() },
        _onMiniMapMoving: vi.fn(), // the plugin's own: draws the grey shadow box
    };
}

describe('guardMiniMapEcho', () => {
    it('ignores a minimap moveend nobody caused (its catch-up with the main map)', () => {
        const c = fakeControl();
        guardMiniMapEcho(c, () => 10_000)();
        c._mainMapMoving = false; // the plugin's flag already (wrongly) cleared
        c._onMiniMapMoved();
        expect(c._mainMap.setView).not.toHaveBeenCalled();
        expect(c._mainMapMoving).toBe(false);
    });

    it('moves the main map after the user drags the minimap', () => {
        const c = fakeControl();
        let t = 10_000;
        guardMiniMapEcho(c, () => t)();
        c._container.dispatchEvent(new Event('pointerdown'));
        t += 3000; // long drag, still pressed
        c._onMiniMapMoved();
        expect(c._mainMap.setView).toHaveBeenCalledWith({ lat: 1, lng: 2 }, 9);
        expect(c._miniMapMoving).toBe(true);
    });

    it('moves the main map for a wheel zoom, but not once the gesture has gone stale', () => {
        const c = fakeControl();
        let t = 10_000;
        guardMiniMapEcho(c, () => t)();
        c._container.dispatchEvent(new Event('wheel'));
        t += 200;
        c._onMiniMapMoved();
        expect(c._mainMap.setView).toHaveBeenCalledTimes(1);
        t += GESTURE_MS;
        c._onMiniMapMoved();
        expect(c._mainMap.setView).toHaveBeenCalledTimes(1);
    });

    it('counts the end of a drag released outside the minimap', () => {
        const c = fakeControl();
        let t = 10_000;
        guardMiniMapEcho(c, () => t)();
        c._container.dispatchEvent(new Event('pointerdown'));
        t += 5000;
        window.dispatchEvent(new Event('pointerup'));
        t += 500; // inertia finishing after release
        c._onMiniMapMoved();
        expect(c._mainMap.setView).toHaveBeenCalledTimes(1);
    });

    it('does not draw the grey shadow box while the minimap catches up', () => {
        const c = fakeControl();
        const pluginMoving = c._onMiniMapMoving;
        guardMiniMapEcho(c, () => 10_000)();
        c._onMiniMapMoving({});
        expect(pluginMoving).not.toHaveBeenCalled();
    });

    it('draws the shadow box while the user drags the minimap', () => {
        const c = fakeControl();
        const pluginMoving = c._onMiniMapMoving;
        guardMiniMapEcho(c, () => 10_000)();
        c._container.dispatchEvent(new Event('pointerdown'));
        c._onMiniMapMoving({});
        expect(pluginMoving).toHaveBeenCalledTimes(1);
    });

    it('hides the shadow box at an ignored catch-up moveend', () => {
        const c = fakeControl();
        guardMiniMapEcho(c, () => 10_000)();
        c._onMiniMapMoved();
        expect(c._shadowRect.setStyle).toHaveBeenCalledWith({ opacity: 0, fillOpacity: 0 });
    });
});
