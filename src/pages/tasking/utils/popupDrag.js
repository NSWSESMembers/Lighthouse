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
 * Where the leader line from the anchor point (ax, ay) meets the popup's
 * content box `box` ({left, top, right, bottom}): the middle of where the
 * popup's tail would land, on the edge facing the anchor, kept clear of
 * the rounded corners (`radius`) by half a tail's width (`half`). It sits
 * `inset` px inside the edge, under the popup, so there's no gap at the
 * join. Off a corner, the edge is the one the anchor is further out from.
 *
 * Returns null when the anchor is inside the box (the popup has been
 * dragged back over its own marker), so no line is drawn.
 */
export function leaderEnd(box, ax, ay, { radius = 12, half = 13, inset = 2 } = {}) {
    const outX = ax < box.left ? box.left - ax : ax > box.right ? ax - box.right : 0;
    const outY = ay < box.top ? box.top - ay : ay > box.bottom ? ay - box.bottom : 0;
    if (!outX && !outY) return null;
    // Along an edge from lo to hi, nearest the anchor's c, held within the
    // straight part less half a tail; on a short edge, its middle.
    const along = (lo, hi, c) => {
        const a = lo + radius + half, b = hi - radius - half;
        return a >= b ? (lo + hi) / 2 : Math.min(Math.max(c, a), b);
    };
    if (outY >= outX) {
        return { x: along(box.left, box.right, ax), y: ay > box.bottom ? box.bottom - inset : box.top + inset };
    }
    return { x: ax > box.right ? box.right - inset : box.left + inset, y: along(box.top, box.bottom, ay) };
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
    const radius = parseFloat(L.DomUtil.getStyle(wrapper, 'borderTopLeftRadius')) || 0;
    const end = leaderEnd(box, ax, ay, { radius }) ?? { x: ax, y: ay };
    for (const line of state.leader.children) {
        line.setAttribute('x1', ax);
        line.setAttribute('y1', ay);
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
const INTERACTIVE = 'a, button, input, select, textarea, label, option, summary, video, audio, '
    + '[contenteditable], [role="button"], [role="menuitem"], [role="slider"], .btn, .dropdown-menu, '
    + '.leaflet-popup-close-button';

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
    if (target.closest(INTERACTIVE)) return false;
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
