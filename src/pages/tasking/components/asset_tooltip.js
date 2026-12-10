import { assetCapabilityName, vesselClass } from './asset_icon.js';

function escapeHtml(s) {
    return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * The asset's type as the map legend names it (Storm, Vessel, SHQ Pool...),
 * with a vessel's class when it has one ("Vessel · Class 3"), or its raw
 * capability when the legend has no name for it.
 */
function assetTypeText(asset) {
    const name = assetCapabilityName(asset);
    const cls = vesselClass(asset);
    if (cls) return `${name} · Class ${cls}`;
    if (name !== 'Other') return name;
    return String(asset.capability?.() ?? '').trim() || 'Other';
}

/**
 * Hover-tooltip content for an asset pin: the unit that owns it (the asset's
 * entity, as the click popup shows it) and its type. Not the callsign: the
 * pin already shows it. Styled with the job tooltip's classes (see
 * wireAssetTooltip in markers/assetMarker.js).
 */
export function buildAssetTooltipHtml(asset) {
    const owner = String(asset.entity?.() ?? '').trim();
    const type = assetTypeText(asset);
    return `
        ${owner ? `<div class="job-tooltip__title">${escapeHtml(owner)}</div>` : ''}
        <div class="asset-tooltip__type">${escapeHtml(type)}</div>
    `;
}
