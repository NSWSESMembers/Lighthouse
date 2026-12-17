var L = require('leaflet');
var ko = require('knockout');

import { buildJobPopupKO } from '../components/job_popup.js';
import { makeShapeIcon, styleForJob } from '../components/job_icon.js';


import { makePopupNode, bindKoToPopup, unbindKoFromPopup, deferPopupUpdate } from '../utils/popup_dom_utils.js';
import { popupPadding } from '../utils/popupAutoPan.js';
import { buildJobTooltipHtml } from '../components/job_tooltip.js';


export function addOrUpdateJobMarker(ko, map, vm, job) {
    const id = job.id?.();
    const lat = job.address.latitude(); // null if null
    const lng = job.address.longitude(); //null if null

    if (!(Number.isFinite(lat) && Number.isFinite(lng)) || id == null) return;

    const isRescue = (job.priorityName?.() || '').toLowerCase() === 'rescue';
    const clusterRescue = !!vm.config?.clusterRescueJobs?.();
    const clusteringOn = vm.mapVM.clusteringEnabled;
    const targetLayer = !clusteringOn
        ? vm.mapVM.unclusteredJobLayer          // clustering disabled – plain layer
        : (isRescue && !clusterRescue)
            ? vm.mapVM.rescueJobLayer            // rescue excluded from clusters
            : vm.mapVM.jobClusterGroup;          // normal clustering
    const markers = vm.mapVM.jobMarkerIndex;
    const showStatus = !!vm.config?.showJobStatusOnMarkers?.();
    const style = styleForJob(job, { showStatus });
    const html = buildJobPopupKO();
    const contentEl = makePopupNode(html, 'job-pop-root')

    var popup = L.popup({
        minWidth: 380,
        maxWidth: 760,
        minHeight: 300,
        // A job with many assigned teams can make this popup grow tall
        // enough that it no longer fits between the top/bottom autoPan
        // padding -- Leaflet's own pan-to-fit math can't satisfy both
        // edges at once in that case and visibly snaps between them.
        // Capping height (Leaflet adds internal scrolling automatically)
        // keeps it always satisfiable.
        maxHeight: 480,
        // Leaflet auto-pans synchronously the instant a popup opens --
        // before 'popupopen' below ever runs, so before this popup's
        // pristine, KO-unbound content (an empty team table) is replaced
        // with the real thing. That first pan is against a tiny
        // placeholder, then a frame later the real, much taller content
        // is bound and panned for again -- two visible camera moves for
        // one click. Starting with autoPan off and switching it on right
        // before the one deliberate update() call in 'popupopen' (once
        // real content and the wide/narrow decision have settled) makes
        // sure autoPan only ever runs once, against final content.
        // autoPanPadding comes from Popup.mergeOptions in
        // utils/popupAutoPan.js, which keeps padding in sync with the
        // map's corner controls (alerts banners, zoom tools, legend, ...).
        autoPan: false,
        pane: 'pane-popup-top'
    }).setContent(contentEl);


    const marker = L.marker([lat, lng], {
        pane: 'pane-tippy-top',
        icon: makeShapeIcon(style),
        // No native `title` here -- it would show the browser's own plain-
        // text hover tooltip on top of (or racing) the richer one bound in
        // wireJobTooltip() below, and the identifier already appears there.
    }).bindPopup(popup);

    if (markers.has(id)) {
        // update in place
        const node = makePopupNode(html, 'job-pop-root');
        const m = markers.get(id);
        // Compare with the job's last known position, not the marker's: a
        // spiderfied marker sits at its spider position, and moving it back
        // would pull it out of the spider on every update.
        moveToJobPosition(m, lat, lng);
        if (!m._popupBound) { m.setPopupContent(node); wireKoForPopup(ko, m, job, vm, vm.mapVM.makeJobPopupVM(job)); }

        // icon (incl. the New pulse / Active marching rings), rescue layer, clusters
        syncMarkerStyle(m, job, vm);
        wireJobSubs(m, job, vm);

        job.marker = m;
        return m;
    }



    marker._jobLatLng = [lat, lng];
    marker._styleKey = JSON.stringify(style);
    marker._isRescue = isRescue;
    marker._isNew = !!style.pulse;
    marker._priorityColor = style.fill || '#6b7280';
    marker.addTo(targetLayer);
    markers.set(id, marker);
    job.marker = marker;

    const popupVM = vm.mapVM.makeJobPopupVM(job);
    wireKoForPopup(ko, marker, job, vm, popupVM);
    wireJobTooltip(marker, job);

    wireJobSubs(marker, job, vm);

    return marker;
}

/**
 * Restyle the marker when the job's status, priority or action-required tags
 * change, and follow its position.  Wired once per marker; disposed in
 * removeJobMarker().
 */
function wireJobSubs(marker, job, vm) {
    if (marker._subs) return;
    const restyle = () => syncMarkerStyle(marker, job, vm);
    marker._subs = [
        job.statusName.subscribe(restyle),
        job.jobPriorityType.subscribe(restyle),
        job.actionRequiredTags?.subscribe(restyle),
        job.address.latitude.subscribe(() => safeMove(marker, job)),
        job.address.longitude.subscribe(() => safeMove(marker, job)),
    ].filter(Boolean);
}

export function removeJobMarker(vm, jobOrId) {
    const id = typeof jobOrId === 'number' ? jobOrId : jobOrId?.id?.();
    if (id == null) return;

    const markers = vm.mapVM.jobMarkerIndex;

    const m = markers.get(id);
    if (!m) return;

    if (m._pendingUnbindTimer) {
        clearTimeout(m._pendingUnbindTimer);
        m._pendingUnbindTimer = null;
    }

    // dispose KO subscriptions
    (m._subs || []).forEach(s => { try { s.dispose?.(); } catch { /* empty */ } });
    m._subs = null;

    // unbind KO from popup if ever opened
    const popupEl = m.getPopup()?.getElement?.();
    if (popupEl && popupEl.__ko_bound__) { try { ko.cleanNode(popupEl); } catch { /* empty */ } delete popupEl.__ko_bound__; }

    // Remove from whichever layer it's in
    for (const layer of [vm.mapVM.jobClusterGroup, vm.mapVM.rescueJobLayer, vm.mapVM.unclusteredJobLayer]) {
        if (layer?.hasLayer(m)) layer.removeLayer(m);
    }
    markers.delete(id);
    vm.mapVM.destroyJobPopupVM?.(id);

    const job = vm.jobsById?.get?.(id);
    if (job) job.marker = null;
}

/**
 * Re-evaluate every existing job marker — used when the `showJobStatusOnMarkers`
 * config option is toggled, so the strike / X / "!" pip and the Active marching
 * ring are added to / removed from markers already on the map.
 */
export function restyleAllJobMarkers(vm) {
    vm.jobsById?.forEach((job) => {
        if (job.marker) syncMarkerStyle(job.marker, job, vm);
    });
}

// --- internals ---

/**
 * Re-evaluate a marker's icon after a status, priority or tag change.
 * Updates the icon (shape, colour, closed mark, "!" pip, New pulse ring,
 * Active marching ring), _priorityColor / _isNew / _isRescue, moves the
 * marker between the rescue layer and the cluster group as needed, and
 * refreshes its cluster icons.
 */
function syncMarkerStyle(marker, job, vm) {
    const showStatus = !!vm.config?.showJobStatusOnMarkers?.();
    const newStyle = styleForJob(job, { showStatus });
    const newKey = JSON.stringify(newStyle);
    const changed = marker._styleKey !== newKey;

    if (changed) {
        marker.setIcon(makeShapeIcon(newStyle));
        marker._styleKey = newKey;
    }
    marker._priorityColor = newStyle.fill || '#6b7280';
    marker._isNew = !!newStyle.pulse;

    // Check whether rescue status flipped
    const wasRescue = marker._isRescue;
    const isRescue = (job.priorityName?.() || '').toLowerCase() === 'rescue';
    marker._isRescue = isRescue;

    if (wasRescue !== isRescue) {
        const clusterRescue = !!vm.config?.clusterRescueJobs?.();
        const clusteringOn = vm.mapVM.clusteringEnabled;

        if (clusteringOn) {
            if (isRescue && !clusterRescue) {
                // Was normal, now rescue and rescues are unclustered
                if (vm.mapVM.jobClusterGroup.hasLayer(marker)) {
                    vm.mapVM.jobClusterGroup.removeLayer(marker);
                    vm.mapVM.rescueJobLayer.addLayer(marker);
                }
            } else if (!isRescue || clusterRescue) {
                // Was rescue (unclustered), now normal — put back into cluster group
                if (vm.mapVM.rescueJobLayer.hasLayer(marker)) {
                    vm.mapVM.rescueJobLayer.removeLayer(marker);
                    vm.mapVM.jobClusterGroup.addLayer(marker);
                }
            }
        }
    }

    // Cluster icons read _priorityColor (hex ring) and _isNew (pulse), both
    // of which are in the style key.
    if (changed && vm.mapVM.clusteringEnabled && vm.mapVM.jobClusterGroup.hasLayer(marker)) {
        vm.mapVM.jobClusterGroup.refreshClusters(marker);
    }
}

function safeMove(marker, job) {
    const lat = +job.address.latitude?.();
    const lng = +job.address.longitude?.();
    if (Number.isFinite(lat) && Number.isFinite(lng)) moveToJobPosition(marker, lat, lng);
}

/**
 * Move the marker when the job's own position changed.  markercluster
 * re-clusters a moved marker itself, taking it out of a spider if it was in
 * one.
 */
function moveToJobPosition(marker, lat, lng) {
    const [oldLat, oldLng] = marker._jobLatLng || [];
    if (oldLat === lat && oldLng === lng) return;
    marker._jobLatLng = [lat, lng];
    marker.setLatLng([lat, lng]);
}



/**
 * A light, non-interactive hover tooltip -- a quick "what is this" glance,
 * separate from the click-to-open popup and its autoPan machinery
 * entirely. Leaflet tooltips never auto-pan the map (there's no such
 * option on them), so this can't reintroduce any of the pan/snap issues
 * the popup had -- it only ever shows/hides in place.
 *
 * Content is rebuilt fresh on every hover (bindTooltip's function form),
 * so it can't go stale between opens the way a KO-bound popup can.
 */
function wireJobTooltip(marker, job) {
    marker.bindTooltip(() => buildJobTooltipHtml(job), {
        direction: 'top',
        offset: [0, -12],
        opacity: 0.96,
        className: 'job-tooltip',
        // Same pane as the popup -- guarantees the tooltip always renders
        // above every marker/overlay layer, never Leaflet's default
        // tooltip pane, which sits below some of this map's own panes.
        pane: 'pane-popup-top',
    });

    // Don't show the hover tooltip while the popup for the same marker is
    // already open -- redundant, and it can visually overlap the popup.
    // Checking on 'tooltipopen' (rather than just closing it once when the
    // popup opens) also covers the mouse leaving and coming back while the
    // popup is still open, which would otherwise reopen the tooltip.
    marker.on('tooltipopen', () => {
        if (marker.isPopupOpen()) marker.closeTooltip();
    });
}

function wireKoForPopup(ko, marker, job, vm, popupVM) {
    if (marker._koWired) return;
    marker.on('popupopen', e => {
        const el = e.popup.getContent();
        // A reopen (e.g. a double-click toggling closed->open again) can
        // land inside the 250ms deferred-unbind window below. If so, the
        // pending unbind is now stale -- cancel it, or it'll fire later and
        // ko.cleanNode/reset a popup that's live and visibly open again.
        if (marker._pendingUnbindTimer) {
            clearTimeout(marker._pendingUnbindTimer);
            marker._pendingUnbindTimer = null;
        }
        vm.mapVM.setOpen?.('job', job);
        bindKoToPopup(ko, popupVM, el);
        job.onPopupOpen && job.onPopupOpen();
        popupVM.updatePopup?.();
        deferPopupUpdate(e.popup);

        // Auto-widen: if the popup is too tall to fit, switch to 2-col.
        // Decide single-col vs wide *before* panning the map for this
        // open, and pan (via the single e.popup.update() at the end) only
        // once that's settled -- toggling the class and calling
        // popup.update() for both a "reset" measurement and again after
        // widening each re-runs Leaflet's pan-to-fit, and two pan passes
        // with two different container sizes can visibly fight each
        // other (the map appears to pan to fit, then snap to a different,
        // worse position a moment later). Measuring via scrollHeight
        // (which reflects the class change immediately, no repaint/pan
        // needed to read it) avoids that entirely.
        requestAnimationFrame(() => {
            const wrapper = e.popup.getElement();
            if (!wrapper) return;
            const jp = wrapper.querySelector('.job-popup');
            if (!jp) return;

            jp.classList.remove('job-popup--wide');
            const singleColHeight = jp.scrollHeight;

            // Available height is the map's own visible height minus
            // whatever's docked in its corners -- the same room autoPan
            // itself has to work with (utils/popupAutoPan.js), not the
            // raw browser window, which knows nothing about that chrome.
            const mapRect = e.popup._map?.getContainer()?.getBoundingClientRect();
            const available = mapRect
                ? mapRect.height - popupPadding.topLeft.y - popupPadding.bottomRight.y
                : window.innerHeight - 16;

            if (singleColHeight > available) {
                jp.classList.add('job-popup--wide');
            }
            // Real content is bound and the final single/wide layout is
            // decided -- turn autoPan on now (it starts off, see the
            // popup's own options above) so this is the one and only pan
            // for this open.
            e.popup.options.autoPan = true;
            e.popup.update();
        });
    });
    marker.on('popupclose', e => {
        const el = e.popup.getContent();
        // Turn autoPan back off for the next open -- it's switched on
        // above once real content settles, and content gets reset back to
        // its pristine (unbound) state on every open via bindKoToPopup, so
        // leaving autoPan on here would let the premature pan-against-
        // pristine-content bug happen again on the very next open.
        e.popup.options.autoPan = false;
        // Defer unbinding to after the close animation completes. Tracked
        // on the marker so a fast reopen (see 'popupopen' above) can cancel
        // it -- otherwise this fires after the reopen and tears down a
        // popup that's live and visibly open again.
        if (marker._pendingUnbindTimer) clearTimeout(marker._pendingUnbindTimer);
        marker._pendingUnbindTimer = setTimeout(() => {
            marker._pendingUnbindTimer = null;
            unbindKoFromPopup(ko, el);
        }, 250); // 250ms matches Leaflet's default fade animation
        job.onPopupClose && job.onPopupClose();
        // Don't clear routes/crow-flies if the popup was closed as a
        // side-effect of a flyToBounds animation (e.g. spider collapse
        // from a zoom change after drawing a route).
        if (!vm.mapVM._flyingToBounds) {
            vm.mapVM.clearCrowFliesLine();
            vm.mapVM.clearRoutes();
        }
        vm.mapVM.clearOpen?.();
        if (vm?.mapVM?.openPopup()?.ref === job) vm.mapVM.clearOpen();

    });
    marker._popupBound = true;
    marker._koWired = true;
}






