import L from 'leaflet';

// Lets the user drag any open map popup out of the way: by a small grip
// under its close button, or with a mouse by any blank part of the popup
// (text stays selectable, controls stay clickable). Installed once for the
// whole map, so no popup call site needs to know about it.
//
// The drag is kept as the popup's pixel `offset` from its point, so a
// moved popup stays put relative to its marker through pans, zooms and
// content re-renders (update() re-applies the offset). Once moved, the
// pointer tip is hidden and a thin leader line joins the marker to the
// popup instead. Closing the popup -- including clicking its marker
// again -- snaps it back: the next open is in the normal place.

const GRIP_CLASS = 'lh-popup-grip';
const MOVED_CLASS = 'lh-popup--moved';
const DRAGGING_CLASS = 'lh-popup--dragging';
const GRABBABLE_CLASS = 'lh-popup--grabbable';
const LEADER_CLASS = 'lh-popup-leader';
// Keep at least this much of the popup inside the map while dragging.
const EDGE_MARGIN = 4;

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRIP_SVG = '<svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true" focusable="false">'
    + '<circle cx="2.5" cy="3" r="1.5"/><circle cx="7.5" cy="3" r="1.5"/>'
    + '<circle cx="2.5" cy="8" r="1.5"/><circle cx="7.5" cy="8" r="1.5"/>'
    + '<circle cx="2.5" cy="13" r="1.5"/><circle cx="7.5" cy="13" r="1.5"/></svg>';

/**
 * Where the leader line from the anchor point (ax, ay) leaves the popup's
 * content box `box` ({left, top, right, bottom}): the middle of an edge,
 * like the popup's own arrow. With the marker below the popup that's the
 * bottom centre, exactly where the arrow sits; above it, the top centre;
 * level with the popup, the middle of the side facing it. None of these
 * lines can cross the popup. The point sits `inset` px inside the edge,
 * under the popup, so there's no gap at the join.
 *
 * Returns null when the anchor is inside the box (the popup has been
 * dragged back over its own marker), so no line is drawn.
 */
export function leaderEnd(box, ax, ay, { inset = 2 } = {}) {
    const midX = (box.left + box.right) / 2;
    const midY = (box.top + box.bottom) / 2;
    if (ay > box.bottom) return { x: midX, y: box.bottom - inset };
    if (ay < box.top) return { x: midX, y: box.top + inset };
    if (ax > box.right) return { x: box.right - inset, y: midY };
    if (ax < box.left) return { x: box.left + inset, y: midY };
    return null;
}

/**
 * How far along the segment p0 -> p1 (0-1) it first enters any of `shapes`:
 * circles { cx, cy, r } and rects { left, top, right, bottom }. 1 when it
 * enters none before p1, 0 when p0 is already inside one.
 */
export function segmentEntry(p0, p1, shapes) {
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    let best = 1;
    for (const s of shapes) {
        let t = null;
        if ('r' in s) {
            const fx = p0.x - s.cx;
            const fy = p0.y - s.cy;
            const a = dx * dx + dy * dy;
            const c = fx * fx + fy * fy - s.r * s.r;
            if (c <= 0) t = 0;
            else if (a > 0) {
                const b = 2 * (fx * dx + fy * dy);
                const disc = b * b - 4 * a * c;
                if (disc >= 0) t = (-b - Math.sqrt(disc)) / (2 * a);
            }
        } else {
            // Slab test
            let t0 = 0;
            let t1 = 1;
            for (const [p, d, lo, hi] of [[p0.x, dx, s.left, s.right], [p0.y, dy, s.top, s.bottom]]) {
                if (d === 0) {
                    if (p < lo || p > hi) { t0 = 2; break; }
                } else {
                    const ta = (lo - p) / d;
                    const tb = (hi - p) / d;
                    t0 = Math.max(t0, Math.min(ta, tb));
                    t1 = Math.min(t1, Math.max(ta, tb));
                }
            }
            if (t0 <= t1) t = t0;
        }
        if (t != null && t >= 0 && t < best) best = t;
    }
    return best;
}

// An asset pin's outline, in its code tab's SVG units: the ring (radius 20)
// round the origin, and the tab above it (see CODE_TAB_PATH in
// components/asset_icon.js). The tab SVG turns with the pin when it's
// pushed out, so its units follow the pin whichever way it points.
const PIN_RING = { cx: 0, cy: 0, r: 20 };
const PIN_TAB = { left: -14, top: -33, right: 14, bottom: -9 };
const PIN_LABEL_PX = 24;

/**
 * Where the leader line from `from` (popup container units) meets the
 * popup's marker, when it's an asset pin: aimed at the pin's centre and
 * stopped at its ring, or its code tab when that shows. null for anything
 * else, which keeps the popup's anchor point.
 */
function pinEdge(popup, container, from) {
    const icon = popup._source?._icon;
    const label = icon?.querySelector?.('.asset-pin__label');
    if (!label) return null;
    const cRect = container.getBoundingClientRect();
    const scale = container.offsetWidth ? cRect.width / container.offsetWidth : 1;
    if (!scale) return null;
    // Container units <-> screen px
    const toScreen = (p) => ({ x: cRect.left + p.x * scale, y: cRect.top + p.y * scale });
    const toLocal = (p) => ({ x: (p.x - cRect.left) / scale, y: (p.y - cRect.top) / scale });
    const lRect = label.getBoundingClientRect();
    const centre = { x: (lRect.left + lRect.right) / 2, y: (lRect.top + lRect.bottom) / 2 };
    const p0 = toScreen(from);
    let t;
    const tab = icon.querySelector('.asset-pin__code');
    const ctm = tab && tab.getClientRects().length ? tab.getScreenCTM?.() : null;
    if (ctm) {
        // In the tab's own units (affine, so t carries straight back)
        const inv = ctm.inverse();
        const local = (p) => new DOMPoint(p.x, p.y).matrixTransform(inv);
        t = segmentEntry(local(p0), local(centre), [PIN_RING, PIN_TAB]);
    } else {
        const r = PIN_RING.r * (lRect.width / PIN_LABEL_PX || 1);
        t = segmentEntry(p0, centre, [{ cx: centre.x, cy: centre.y, r }]);
    }
    return toLocal({ x: p0.x + (centre.x - p0.x) * t, y: p0.y + (centre.y - p0.y) * t });
}

/**
 * Clamp a drag delta (dx, dy) so that `rect` (the popup's screen rect when
 * the drag started) moved by it stays inside `bounds` (the map's screen
 * rect), less `margin` on each side. A popup bigger than the map on an
 * axis is pinned by its top/left edge.
 */
export function clampDelta(dx, dy, rect, bounds, margin = EDGE_MARGIN) {
    const minX = bounds.left + margin - rect.left;
    const maxX = bounds.right - margin - rect.right;
    const minY = bounds.top + margin - rect.top;
    const maxY = bounds.bottom - margin - rect.bottom;
    return {
        dx: Math.max(minX, Math.min(maxX, dx)),
        dy: Math.max(minY, Math.min(maxY, dy)),
    };
}

function isMoved(popup) {
    return !!popup._lhDrag?.moved;
}

// Leader line from the popup's anchor point to its content box (see
// leaderEnd), drawn in the popup container's own coordinates so it moves
// with the popup (zoom animation included) at no extra cost.
function drawLeader(popup) {
    const state = popup._lhDrag;
    const container = popup._container;
    const wrapper = popup._wrapper;
    if (!state || !container || !wrapper) return;
    if (!state.moved) {
        state.leader?.remove();
        state.leader = null;
        return;
    }
    if (!state.leader) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', LEADER_CLASS);
        svg.setAttribute('aria-hidden', 'true');
        // A white halo under a dark dashed line, so it reads on any basemap
        // (the map stays light in dark mode, but imagery is dark).
        svg.appendChild(document.createElementNS(SVG_NS, 'line'));
        svg.appendChild(document.createElementNS(SVG_NS, 'line'));
        container.insertBefore(svg, container.firstChild);
        state.leader = svg;
    }
    // The container is placed with `left`/`bottom` from the anchor point
    // (see DivOverlay._updatePosition), plus its CSS bottom margin, so the
    // anchor sits at (-left, height + bottom + margin) in its own box.
    const marginBottom = parseInt(L.DomUtil.getStyle(container, 'marginBottom'), 10) || 0;
    const ax = -popup._containerLeft;
    const ay = container.offsetHeight + popup._containerBottom + marginBottom;
    const box = {
        left: wrapper.offsetLeft,
        top: wrapper.offsetTop,
        right: wrapper.offsetLeft + wrapper.offsetWidth,
        bottom: wrapper.offsetTop + wrapper.offsetHeight,
    };
    const end = leaderEnd(box, ax, ay) ?? { x: ax, y: ay };
    // On an asset pin, meet its outline rather than its popup anchor, which
    // sits inside the ring
    const start = (end.x !== ax || end.y !== ay) && pinEdge(popup, container, end) || { x: ax, y: ay };
    for (const line of state.leader.children) {
        line.setAttribute('x1', start.x);
        line.setAttribute('y1', start.y);
        line.setAttribute('x2', end.x);
        line.setAttribute('y2', end.y);
    }
}

function setOffset(popup, offset) {
    popup.options.offset = offset;
    popup._updatePosition();
}

// Leaflet fades a closing popup out before removing it (and keeps its
// element for the next open), so put the popup back to its normal look
// only once it's gone -- or straight away if it reopens first. Doing it on
// close shows the tip popping back and the line vanishing mid-fade.
const FADE_MS = 250; // Leaflet's 200 ms fade, plus a margin

function restoreLook(popup) {
    const state = popup._lhDrag;
    if (!state) return;
    clearTimeout(state.restoreTimer);
    state.restoreTimer = null;
    if (popup._container) {
        L.DomUtil.removeClass(popup._container, MOVED_CLASS);
        L.DomUtil.removeClass(popup._container, DRAGGING_CLASS);
    }
    drawLeader(popup);
}

// On close: forget the drag (the next open uses the popup's own offset),
// and restore its look after the fade.
function snapBack(popup) {
    const state = popup._lhDrag;
    if (!state) return;
    state.resizeObserver?.disconnect();
    state.resizeObserver = null;
    if (state.moved) {
        popup.options.offset = state.baseOffset;
        state.moved = false;
    }
    clearTimeout(state.restoreTimer);
    state.restoreTimer = setTimeout(() => restoreLook(popup), FADE_MS);
}

// Elements that keep their own pointer behaviour: a drag never starts on
// these, so buttons, links, inputs and menus inside a popup work as before.
// That includes the clickable tasking rows (incident popup: focus the team;
// asset popup: focus the incident) -- a press there is a click, and they keep
// their pointer cursor -- and .no-drag text (address, situation), which keeps
// its I-beam across the whole element, gaps between lines included.
const INTERACTIVE = 'a, button, input, select, textarea, label, option, summary, video, audio, '
    + '[contenteditable], [role="button"], [role="menuitem"], [role="slider"], .btn, .dropdown-menu, '
    + '.leaflet-popup-close-button, .no-drag, '
    + '.job-popup__tasking-row, .job-popup__tasking-row--no-job, '
    + '.veh-pop__tasking-item, .veh-pop__tasking-item--no-job';

/** True when a press on `el` must never start a popup drag. */
export function isDragExempt(el) {
    return !!el.closest(INTERACTIVE);
}

function caretNodeAt(x, y) {
    if (document.caretPositionFromPoint) return document.caretPositionFromPoint(x, y)?.offsetNode ?? null;
    if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y)?.startContainer ?? null;
    return null;
}

/**
 * True when (x, y) is over the glyphs of visible text -- not just inside
 * an element that has text somewhere. The caret APIs return the nearest
 * text node even for blank space, so check the point is within that
 * node's own line boxes.
 */
export function isOverText(x, y) {
    const node = caretNodeAt(x, y);
    if (!node || node.nodeType !== Node.TEXT_NODE || !node.data.trim()) return false;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return true;
    }
    return false;
}

// Over the element's own scrollbar (the job popup scrolls once it hits
// its maxHeight): the click lands on the element, past its client area.
function isOnScrollbar(el, ev) {
    if (!(el instanceof Element)) return false;
    const r = el.getBoundingClientRect();
    const x = ev.clientX - r.left - el.clientLeft;
    const y = ev.clientY - r.top - el.clientTop;
    return (el.scrollHeight > el.clientHeight && x > el.clientWidth)
        || (el.scrollWidth > el.clientWidth && y > el.clientHeight);
}

/**
 * Whether a press at `ev` should start moving the popup. The grip always
 * does. Elsewhere in the popup, a mouse or pen press does unless it's on
 * text (left free to select and copy), a control, or a scrollbar. A
 * finger only drags by the grip, so touch still scrolls popup content.
 */
function canStartDrag(ev, popup) {
    const target = ev.target;
    if (!(target instanceof Element)) return false;
    if (target.closest(`.${GRIP_CLASS}`)) return true;
    if (ev.pointerType === 'touch') return false;
    if (!popup._wrapper?.contains(target)) return false;
    if (isDragExempt(target)) return false;
    if (isOnScrollbar(target, ev)) return false;
    return !isOverText(ev.clientX, ev.clientY);
}

// A press that turned into a drag must not also count as a click on
// whatever it was released over.
function swallowNextClick() {
    const stop = e => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener('click', stop, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 0);
}

function startDrag(popup, ev) {
    const map = popup._map;
    const state = popup._lhDrag;
    if (!map || !state || ev.button > 0 || !canStartDrag(ev, popup)) return;
    // Stops text selection and native image/element drags for this press.
    ev.preventDefault();
    ev.stopPropagation();

    const el = ev.currentTarget;
    const startX = ev.clientX;
    const startY = ev.clientY;
    const startOffset = L.point(popup.options.offset);
    const rect = popup._wrapper.getBoundingClientRect();
    const bounds = map.getContainer().getBoundingClientRect();
    let dragged = false;

    el.setPointerCapture?.(ev.pointerId);

    const move = e => {
        const raw = { dx: e.clientX - startX, dy: e.clientY - startY };
        if (!dragged && Math.abs(raw.dx) + Math.abs(raw.dy) < 3) return;
        if (!dragged) {
            dragged = true;
            if (!state.moved) {
                state.moved = true;
                state.baseOffset = startOffset;
                L.DomUtil.addClass(popup._container, MOVED_CLASS);
                // Content inside a moved popup can still grow or shrink (live
                // job updates) without an update() call -- keep the leader
                // joined to it.
                if (typeof ResizeObserver === 'function') {
                    state.resizeObserver = new ResizeObserver(() => drawLeader(popup));
                    state.resizeObserver.observe(popup._wrapper);
                }
            }
            L.DomUtil.addClass(popup._container, DRAGGING_CLASS);
        }
        const d = clampDelta(raw.dx, raw.dy, rect, bounds);
        // Screen y grows down and so does Leaflet's offset y.
        setOffset(popup, L.point(startOffset.x + d.dx, startOffset.y + d.dy));
    };
    const end = e => {
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', end);
        if (popup._container) L.DomUtil.removeClass(popup._container, DRAGGING_CLASS);
        if (dragged && e.type === 'pointerup') swallowNextClick();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
}

// Show the grab cursor only where a press would actually start a drag, so
// text keeps its I-beam and controls their pointer.
function updateHoverCursor(popup, ev) {
    const container = popup._container;
    if (!container || ev.pointerType === 'touch' || L.DomUtil.hasClass(container, DRAGGING_CLASS)) return;
    const grabbable = ev.target instanceof Element
        && !ev.target.closest(`.${GRIP_CLASS}`)
        && canStartDrag(ev, popup);
    L.DomUtil[grabbable ? 'addClass' : 'removeClass'](container, GRABBABLE_CLASS);
}

function wireDrag(popup) {
    const container = popup._container;
    if (!container || container.querySelector(`.${GRIP_CLASS}`)) return;
    const grip = L.DomUtil.create('div', GRIP_CLASS, container);
    grip.setAttribute('title', 'Drag to move this popup');
    grip.setAttribute('aria-hidden', 'true');
    grip.innerHTML = GRIP_SVG;
    if (!popup.options.closeButton) L.DomUtil.addClass(grip, `${GRIP_CLASS}--top`);
    // The map's own drag/click handlers listen for mouse/touch events, not
    // pointer events -- stop those too so a popup drag never pans the map.
    // (Leaflet already does this for the rest of the popup.)
    L.DomEvent.disableClickPropagation(grip);
    // One listener on the container covers the grip and the popup body, so
    // it keeps working when the content is replaced (setContent / KO).
    container.addEventListener('pointerdown', ev => startDrag(popup, ev));
    container.addEventListener('pointermove', ev => updateHoverCursor(popup, ev));
    container.addEventListener('pointerleave', () => L.DomUtil.removeClass(container, GRABBABLE_CLASS));
}

let patched = false;

// While a popup is moved, don't let autoPan pan the map to it (that's the
// user's chosen spot, not something to "fix"), and keep its leader line
// drawn whenever Leaflet repositions it.
function patchPopup() {
    if (patched) return;
    patched = true;
    const proto = L.Popup.prototype;
    const adjustPan = proto._adjustPan;
    const updatePosition = proto._updatePosition;
    proto._adjustPan = function (...args) {
        if (isMoved(this)) return;
        return adjustPan.apply(this, args);
    };
    proto._updatePosition = function (...args) {
        const result = updatePosition.apply(this, args);
        if (isMoved(this)) drawLeader(this);
        return result;
    };
}

/**
 * Make every popup on `map` draggable -- by its grip, or by any blank part
 * of it with a mouse -- snapping back on close.
 * Call once, right after the map is created.
 */
export function initPopupDrag(map) {
    patchPopup();
    map.on('popupopen', e => {
        const popup = e.popup;
        if (!popup._lhDrag) {
            popup._lhDrag = { moved: false, baseOffset: null, leader: null, resizeObserver: null, restoreTimer: null };
        } else {
            // Reopened, maybe mid-fade: Leaflet has already positioned it
            // with its own offset, so restore the look now, before a paint.
            if (popup._lhDrag.moved) snapBack(popup);
            restoreLook(popup);
        }
        wireDrag(popup);
    });
    map.on('popupclose', e => snapBack(e.popup));
}
