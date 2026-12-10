/*
  Stop the minimap dragging the main map back to an old position.

  leaflet-minimap keeps the two maps in step with one flag: when the main
  map moves it re-centres the minimap and sets _mainMapMoving, and the
  minimap's next moveend clears it instead of moving the main map. When the
  main map moves twice in quick succession (a fly then a popup's autoPan),
  the minimap's first moveend clears the flag and its second one is taken for
  the user dragging the minimap, so the main map is setView'd back to where
  the minimap was -- undoing the pan, often with the popup left off screen.

  So the minimap only moves the main map after the user has actually touched
  it (pointer, wheel, double-click or key, within GESTURE_MS); every other
  minimap moveend is its own catch-up and is ignored.
*/

export const GESTURE_MS = 1500;

/**
 * Patch a leaflet-minimap control. Call before addTo(map): the plugin binds
 * its moveend handler when the minimap is ready.
 * @param {object} control  an L.Control.MiniMap
 * @param {() => number} [now]
 */
export function guardMiniMapEcho(control, now = () => Date.now()) {
    let pointerDown = false;
    let lastGesture = -Infinity;
    const userMoving = () => pointerDown || now() - lastGesture < GESTURE_MS;

    control._onMiniMapMoved = function () {
        if (!userMoving()) {
            // The minimap catching up with the main map: nothing to do.
            this._mainMapMoving = false;
            return;
        }
        this._miniMapMoving = true;
        this._mainMap.setView(this._miniMap.getCenter(), this._decideZoom(false));
        this._shadowRect.setStyle({ opacity: 0, fillOpacity: 0 });
    };

    /** Listen for the user's gestures on the minimap; call after addTo(map). */
    return function watchGestures() {
        const el = control._container;
        if (!el) return;
        const mark = () => { lastGesture = now(); };
        el.addEventListener('pointerdown', () => { pointerDown = true; mark(); });
        // On window: a drag can end outside the minimap.
        window.addEventListener('pointerup', () => { if (pointerDown) { pointerDown = false; mark(); } });
        window.addEventListener('pointercancel', () => { if (pointerDown) { pointerDown = false; mark(); } });
        el.addEventListener('wheel', mark, { passive: true });
        el.addEventListener('dblclick', mark);
        el.addEventListener('keydown', mark);
    };
}
