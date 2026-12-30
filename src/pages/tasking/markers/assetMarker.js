var L = require('leaflet');
import { makePopupNode, bindKoToPopup, unbindKoFromPopup, deferPopupUpdate } from '../utils/popup_dom_utils.js';

import { buildAssetPopupKO } from '../components/asset_popup.js';
import { buildAssetTooltipHtml } from '../components/asset_tooltip.js';
import { buildIcon } from '../components/asset_icon.js';
import { restorePinPlacement } from './assetPinLayout.js';

function refreshAssetMarkerIcons(asset) {
  //check the html of a new icon vs the current icon to avoid unnecessary updates

  // matched marker
  if (asset.marker) {
    const newIcon = buildIcon(asset, 'matched');
    if (asset.marker.options.icon.options.html !== newIcon.options.html) {
      asset.marker.setIcon(newIcon);
      restorePinPlacement(asset.marker);
    }
  }

  // unmatched marker
  if (asset.unmatchedMarker) {
    const newIcon = buildIcon(asset, 'unmatched');
    if (asset.unmatchedMarker.options.icon.options.html !== newIcon.options.html) {
      asset.unmatchedMarker.setIcon(newIcon);
      restorePinPlacement(asset.unmatchedMarker);
    }
  }
}


/**
 * While a marker's popup is open (clicked, or zoomed to from a team or the
 * asset library), draw it above its neighbours with the hover highlight, so
 * it's obvious which pin the popup belongs to.
 */
function focusWhilePopupOpen(marker) {
  const set = (on) => {
    marker.setZIndexOffset(on ? 1000 : 0);
    marker.getElement()?.querySelector('.asset-pin')?.classList.toggle('is-focused', on);
  };
  marker.on('popupopen', () => set(true));
  marker.on('popupclose', () => set(false));
}

/**
 * While the mouse is over a pin, draw its asset's breadcrumb trail. Not on
 * touch screens: a tap fires mouseover but never mouseout, which would leave
 * the trail stuck on (the tap opens the popup, which shows it anyway).
 */
function trailOnHover(marker, viewModel, asset) {
  const trails = () => viewModel.mapVM.assetTrails;
  const canHover = () => !window.matchMedia?.('(hover: none)').matches;
  const leave = () => {
    const t = trails();
    if (t && t.hovered != null && t.hovered === String(asset.id?.())) t.hover(null);
  };
  marker.on('mouseover', () => { if (canHover()) trails()?.hover(asset); });
  marker.on('mouseout', leave);
  marker.on('remove', leave);
}

/**
 * Hover tooltip: the asset's owning unit and type, at a glance without
 * opening the popup (config.assetHoverInfo, off by default). Content is
 * rebuilt on every hover, so it's never stale. Placed over the pin's head
 * wherever the layout has moved it (tooltipAnchor in asset_icon.js, offset
 * in assetPinLayout.js writePlacement). Not while the pin's popup is open
 * (it says the same), and not on touch screens, where a tap fires mouseover
 * but never mouseout.
 */
function wireAssetTooltip(marker, viewModel, asset) {
  marker.bindTooltip(() => buildAssetTooltipHtml(asset), {
    direction: 'top',
    opacity: 0.96,
    className: 'job-tooltip asset-tooltip',
    // Above every marker and overlay pane, as the job tooltip does.
    pane: 'pane-popup-top',
  });
  marker.on('tooltipopen', () => {
    const off = !viewModel.config?.assetHoverInfo?.();
    if (off || marker.isPopupOpen() || window.matchMedia?.('(hover: none)').matches) marker.closeTooltip();
  });
  marker.on('popupopen', () => marker.closeTooltip());
}

/**
 * Smoothly move (or just set) the marker to a position. onMove runs after
 * every step, including the last. marker._pinMoving is true while it's on
 * the way, so the pin layout lets it fit in around pins that aren't moving.
 */
function moveMarker(marker, lat, lng, { duration = 700, fps = 60, onMove } = {}) {
  if (!marker) return;
  const to = L.latLng(lat, lng);
  const from = marker.getLatLng?.() || to;
  const dist = from.distanceTo ? from.distanceTo(to) : 0;

  // small move -> no animation
  if (dist < 1) {
    marker.setLatLng(to);
    onMove?.();
    return;
  }

  // cancel previous animation
  if (marker._moveAnimCancel) marker._moveAnimCancel();

  const frames = Math.max(1, Math.round((duration / 1000) * fps));
  let f = 0;
  let rafId = null;

  const step = () => {
    f += 1;
    const t = f / frames;
    const latS = from.lat + (to.lat - from.lat) * t;
    const lngS = from.lng + (to.lng - from.lng) * t;
    marker.setLatLng([latS, lngS]);
    if (f >= frames) {
      marker._moveAnimCancel = null;
      marker._pinMoving = false;
    }
    onMove?.();
    if (f < frames) rafId = requestAnimationFrame(step);
  };

  marker._pinMoving = true;
  marker._moveAnimCancel = () => { if (rafId) cancelAnimationFrame(rafId); };
  rafId = requestAnimationFrame(step);
}

/**
 * [lat, lng] from an asset's latLng value, or null until it has a real
 * position. (+null is 0, so testing Number.isFinite(+lat) put a pin with
 * no position at 0,0.)
 */
function positionOf(latLng) {
  const lat = latLng?.lat;
  const lng = latLng?.lng;
  if (lat == null || lng == null) return null;
  return (Number.isFinite(+lat) && Number.isFinite(+lng)) ? [+lat, +lng] : null;
}

/**
 * Create (if missing) and attach per-asset subscriptions that keep the
 * marker updated without walking the whole asset list.
 */
export function attachAssetMarker(ko, map, viewModel, asset) {
  if (!asset) return;

  // Ensure layer exists
  const layer = viewModel.mapVM.assetLayer;

  // Marker create (once), when the asset has a position
  const pos = positionOf(asset.latLng?.());
  if (pos && !asset.marker) {
    const [lat, lng] = pos;
    const icon = buildIcon(asset, 'matched');
    // riseOnHover: a hovered pin comes to the front, with its leader line.
    const m = L.marker([lat, lng], { icon, pane: 'pane-top', riseOnHover: true });
    m._assetId = asset.id?.();
    const html = buildAssetPopupKO();
    const contentEl = makePopupNode(html, 'veh-pop-root'); // stable node
    const popup = L.popup({
      minWidth: 360,
      maxWidth: 360,
      maxHeight: 360,
      // Leaflet auto-pans synchronously the instant the popup opens --
      // before its KO-unbound (pristine, near-empty) content is replaced
      // with the real thing in bindPopupWithKO's openHandler. Starting
      // with autoPan off and switching it on there, once real content is
      // bound, means autoPan only ever runs once per open, against real
      // content, instead of once against a placeholder and again a
      // moment later against the real (usually much bigger) popup.
      // autoPanPadding comes from Popup.mergeOptions in
      // utils/popupAutoPan.js, which keeps padding in sync with the map's
      // corner controls (alerts banners, zoom tools, legend, ...).
      autoPan: false,
      pane: 'pane-popup-top',
    }).setContent(contentEl);


    m.bindPopup(popup)
    m.addTo(layer);
    asset.marker = m;

    // Ask MapVM to create the AssetPopupViewModel for this asset:
    const popupVm = viewModel.mapVM.makeAssetPopupVM(asset);
    bindPopupWithKO(ko, asset.marker, viewModel, asset, popupVm);

    // Track what's open
    asset.marker.on('popupopen', () => {
      viewModel.mapVM.setOpen('asset', asset);
    });
    focusWhilePopupOpen(asset.marker);
    trailOnHover(asset.marker, viewModel, asset);
    wireAssetTooltip(asset.marker, viewModel, asset);
  }

  // Already wired? Done.
  if (asset._markerSubs && asset._markerSubs.length) return;

  // Per-asset subscriptions (store so we can dispose later)
  const subs = [];

  // Position changes -> smooth move
  subs.push(asset.latLng.subscribe(v => {
    const posNow = positionOf(v);
    if (!posNow) return;
    // No pin yet: the asset had no position when it was attached.
    if (!asset.marker) {
      attachAssetMarker(ko, map, viewModel, asset);
      return;
    }
    moveMarker(asset.marker, posNow[0], posNow[1], {
      // Re-lay out pins on the way, so a pin straightens up as soon as it
      // leaves a crowd rather than when it arrives (schedule() coalesces
      // to one layout per frame).
      onMove: viewModel.mapVM.assetPinLayout?.schedule,
    });
  }));

  // lastSeen updated -> rebuild icon so dull/contrast updates
  subs.push(asset.lastSeen.subscribe(() => {
    refreshAssetMarkerIcons(asset);
  }));



  asset._markerSubs = subs;

}



/**
 * Detach subscriptions and remove the marker for an asset.
 */
export function detachAssetMarker(ko, map, viewModel, asset) {
  if (!asset) return;
  if (asset._markerSubs) {
    asset._markerSubs.forEach(s => s.dispose?.());
    asset._markerSubs = [];
  }
  if (asset.marker) {
    viewModel.mapVM.assetLayer.removeLayer(asset.marker);
    asset.marker = null;
  }
  viewModel.mapVM.destroyAssetPopupVM(asset);
}

export function attachUnmatchedAssetMarker(ko, map, viewModel, asset) {
  if (!asset) return;

  const layer = viewModel.mapVM.unmatchedAssetLayer;

  const pos = positionOf(asset.latLng?.());
  if (pos && !asset.unmatchedMarker) {
    const [lat, lng] = pos;
    const icon = buildIcon(asset, 'unmatched');
    const m = L.marker([lat, lng], { icon, pane: 'pane-top', riseOnHover: true });
    m._assetId = asset.id?.();

    const html = buildAssetPopupKO();
    const contentEl = makePopupNode(html, 'veh-pop-root');
    const popup = L.popup({
      minWidth: 360,
      maxWidth: 360,
      maxHeight: 360,
      // See the matching comment on the matched-asset popup above.
      autoPan: false,
      pane: 'pane-popup-top',
    }).setContent(contentEl);

    m.bindPopup(popup);
    m.addTo(layer);
    asset.unmatchedMarker = m;

    const popupVm = viewModel.mapVM.makeAssetPopupVM(asset);
    bindPopupWithKO(ko, asset.unmatchedMarker, viewModel, asset, popupVm);

    asset.unmatchedMarker.on('popupopen', () => {
      viewModel.mapVM.setOpen('asset', asset);
    });
    focusWhilePopupOpen(asset.unmatchedMarker);
    trailOnHover(asset.unmatchedMarker, viewModel, asset);
    wireAssetTooltip(asset.unmatchedMarker, viewModel, asset);
  }

  // subs (separate from asset._markerSubs)
  if (asset._unmatchedMarkerSubs && asset._unmatchedMarkerSubs.length) return;

  const subs = [];

  //location changes
  subs.push(asset.latLng.subscribe(v => {
    const posNow = positionOf(v);
    if (!posNow) return;
    // No pin yet: the asset had no position when it was attached.
    if (!asset.unmatchedMarker) {
      attachUnmatchedAssetMarker(ko, map, viewModel, asset);
      return;
    }
    moveMarker(asset.unmatchedMarker, posNow[0], posNow[1], { onMove: viewModel.mapVM.assetPinLayout?.schedule });
  }));

  //last seen changes
  subs.push(asset.lastSeen.subscribe(() => {
    refreshAssetMarkerIcons(asset);
  }));


  asset._unmatchedMarkerSubs = subs;
}

export function detachUnmatchedAssetMarker(ko, map, viewModel, asset) {
  if (!asset) return;

  if (asset._unmatchedMarkerSubs) {
    asset._unmatchedMarkerSubs.forEach(s => s.dispose?.());
    asset._unmatchedMarkerSubs = [];
  }
  if (asset.unmatchedMarker) {
    viewModel.mapVM.unmatchedAssetLayer.removeLayer(asset.unmatchedMarker);
    asset.unmatchedMarker = null;
  }
}



function bindPopupWithKO(ko, marker, vm, asset, popupVm) {
  const openHandler = (e) => {
    const el = e.popup.getContent(); // our stable node
    // A reopen (e.g. a double-click toggling closed->open again) can land
    // inside the 250ms deferred-unbind window below. If so, the pending
    // unbind is now stale -- cancel it, or it'll fire later and strip the
    // bindings off a popup that's visibly open again (leaving it blank).
    if (marker._pendingUnbindTimer) {
      clearTimeout(marker._pendingUnbindTimer);
      marker._pendingUnbindTimer = null;
    }
    // the caller has already put the map where this popup fits
    const placed = marker._popupPlaced;
    vm.mapVM.setOpen?.('asset', asset);
    bindKoToPopup(ko, popupVm, el);

    // If no team row has focus, open the first team's popup.
    if (!asset.matchingTeamsInView()?.some(team => team.rowHasFocus && team.rowHasFocus())) {
      asset.matchingTeamsInView()?.length !== 0 && asset.matchingTeamsInView()[0].onPopupOpen();
    }
    popupVm.updatePopup?.();

    // Lay out the real content with autoPan still off, then turn autoPan on
    // (it starts off, see the popup's own options) for one last update:
    // one pan, against the real content. Turning it on before
    // deferPopupUpdate panned twice -- its two updates each started a pan,
    // the second interrupting the first (as jobMarker.js avoids too).
    deferPopupUpdate(e.popup);
    requestAnimationFrame(() => {
      if (placed || !e.popup.isOpen()) return;
      e.popup.options.autoPan = true;
      e.popup.update();
    });
  };

  // Unbind after popup is fully closed for visual cleanliness
  const closeHandler = (e) => {
    const el = e.popup?.getContent();
    // Turn autoPan back off for the next open -- see the popup's own
    // options above for why.
    if (e.popup) e.popup.options.autoPan = false;
    // Don't clear routes/crow-flies if the popup was closed as a
    // side-effect of a flyToBounds animation (e.g. spider collapse
    // from a zoom change after drawing a route).
    if (!vm.mapVM._flyingToBounds) {
        vm.mapVM.clearCrowFliesLine();
        vm.mapVM.clearRoutes?.();
    }
    vm.mapVM.clearOpen?.();
    asset.matchingTeamsInView()?.length !== 0 && asset.matchingTeamsInView()[0].onPopupClose();

    // Defer unbinding to after the close animation completes. Tracked on
    // the marker so a fast reopen (see openHandler above) can cancel it.
    if (marker._pendingUnbindTimer) clearTimeout(marker._pendingUnbindTimer);
    marker._pendingUnbindTimer = setTimeout(() => {
      marker._pendingUnbindTimer = null;
      unbindKoFromPopup(ko, el);
    }, 250); // 250ms matches Leaflet's default fade animation
  };

  marker._koWired = true;
  marker.on('popupopen', openHandler);
  marker.on('popupclose', closeHandler);
  marker.on('remove', closeHandler); // safety
}