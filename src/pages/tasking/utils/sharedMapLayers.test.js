import { describe, it, expect, vi } from 'vitest';
import { captureMapLayers, applyMapLayers } from './sharedMapLayers.js';

describe('captureMapLayers', () => {
  it('records every overlay on or off, the basemap and incidents toggle', () => {
    const on = new Set(['online-bomRadar']);
    expect(captureMapLayers({
      overlayKeys: ['online-bomRadar', 'matched-assets'],
      isOn: (k) => on.has(k),
      basemap: 'Imagery',
      incidentsVisible: false,
    })).toEqual({
      overlays: { 'online-bomRadar': true, 'matched-assets': false },
      basemap: 'Imagery',
      incidentsVisible: false,
    });
  });

  it('leaves out an unknown basemap and incidents toggle', () => {
    expect(captureMapLayers({ overlayKeys: [], isOn: () => false })).toEqual({ overlays: {} });
  });
});

describe('applyMapLayers', () => {
  const makeOps = (overlays = ['a', 'b'], basemaps = ['Topographic', 'Imagery']) => ({
    hasOverlay: (k) => overlays.includes(k),
    setOverlay: vi.fn(),
    hasBasemap: (k) => basemaps.includes(k),
    setBasemap: vi.fn(),
    setIncidentsVisible: vi.fn(),
  });

  it('sets known overlays, basemap and incidents', () => {
    const ops = makeOps();
    applyMapLayers({ overlays: { a: true, b: false }, basemap: 'Imagery', incidentsVisible: true }, ops);
    expect(ops.setOverlay.mock.calls).toEqual([['a', true], ['b', false]]);
    expect(ops.setBasemap).toHaveBeenCalledWith('Imagery');
    expect(ops.setIncidentsVisible).toHaveBeenCalledWith(true);
  });

  it('skips overlays and basemaps this browser lacks', () => {
    const ops = makeOps(['a']);
    applyMapLayers({ overlays: { a: false, 'online-collab-9': true }, basemap: 'Nope' }, ops);
    expect(ops.setOverlay.mock.calls).toEqual([['a', false]]);
    expect(ops.setBasemap).not.toHaveBeenCalled();
  });

  it('does nothing for a share without map layers, or junk', () => {
    for (const shared of [undefined, null, 'x', { overlays: ['a'] }, { overlays: { a: 'yes' } }]) {
      const ops = makeOps();
      applyMapLayers(shared, ops);
      expect(ops.setOverlay).not.toHaveBeenCalled();
      expect(ops.setBasemap).not.toHaveBeenCalled();
      expect(ops.setIncidentsVisible).not.toHaveBeenCalled();
    }
  });
});
