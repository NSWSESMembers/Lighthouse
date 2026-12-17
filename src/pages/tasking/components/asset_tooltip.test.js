// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { Asset } from '../models/Asset.js';
import { buildAssetTooltipHtml } from './asset_tooltip.js';

function makeAsset(properties = {}) {
    return new Asset({
        properties: { id: 'a1', name: 'RES1A', capability: 'Storm', entity: 'Demo City', resourceType: 'Vehicle', ...properties },
        geometry: { coordinates: [151.2, -33.8] },
        lastSeen: '2026-01-01T11:00:00.000Z',
    }, { relativeUpdateTick: vi.fn(() => 0) });
}

describe('buildAssetTooltipHtml', () => {
    it('shows the owning unit in bold on top, then the asset type', () => {
        const html = buildAssetTooltipHtml(makeAsset());
        expect(html).toMatch(/<div class="job-tooltip__title">Demo City<\/div>\s*<div class="asset-tooltip__type">Storm<\/div>/);
    });

    it('does not repeat the callsign, which the pin already shows', () => {
        expect(buildAssetTooltipHtml(makeAsset())).not.toContain('RES1A');
    });

    it('shows a vessel\'s class', () => {
        expect(buildAssetTooltipHtml(makeAsset({ capability: 'Class 3', resourceType: 'Vessel' }))).toContain('>Vessel · Class 3<');
    });

    it('takes a vessel\'s class from its satellite tracker', () => {
        const html = buildAssetTooltipHtml(makeAsset({ capability: '', resourceType: 'Vessel', satelliteId: 's1', satelliteClass: 'Class 4 Punt' }));
        expect(html).toContain('>Vessel · Class 4<');
    });

    it('shows a vessel with no class as just a vessel', () => {
        expect(buildAssetTooltipHtml(makeAsset({ capability: '', resourceType: 'Vessel' }))).toContain('>Vessel<');
    });

    it('falls back to the raw capability when the legend has no name for it', () => {
        expect(buildAssetTooltipHtml(makeAsset({ capability: 'Something New' }))).toContain('>Something New<');
    });

    it('leaves out the owner line when the asset has no owning unit', () => {
        expect(buildAssetTooltipHtml(makeAsset({ entity: '' }))).not.toContain('job-tooltip__title');
    });

    it('escapes the owner', () => {
        expect(buildAssetTooltipHtml(makeAsset({ entity: 'A & <B>' }))).toContain('A &amp; &lt;B&gt;');
    });
});
