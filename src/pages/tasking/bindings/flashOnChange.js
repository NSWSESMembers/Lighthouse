import ko from "knockout";

const FLASH_MS = 900;

// Flashes waiting for the next frame: element -> css class. Restarting a CSS
// animation needs the class removed, a layout, then the class added back.
// Doing that per element forced one full page layout per changed cell -- a
// refresh that changed 300 cells laid out the whole page 300 times in a row
// and froze the map. Queuing them restarts every flash in a frame with a
// single layout.
const pending = new Map();
const removeTimers = new WeakMap();
let scheduled = false;

function flushFlashes() {
  scheduled = false;
  const batch = [...pending];
  pending.clear();
  if (!batch.length) return;

  batch.forEach(([element, cssClass]) => element.classList.remove(cssClass));
  void document.body.offsetWidth; // the one layout for the whole batch
  batch.forEach(([element, cssClass]) => {
    element.classList.add(cssClass);
    clearTimeout(removeTimers.get(element));
    removeTimers.set(element, setTimeout(() => element.classList.remove(cssClass), FLASH_MS));
  });
}

/** Flash `element` with `cssClass` on the next frame, batched with any other flashes in that frame. */
export function queueFlash(element, cssClass) {
  // A hidden tab draws no frames, so there is nothing to see: skip it rather
  // than queue flashes that would all play at once on return.
  if (document.hidden) return;
  pending.set(element, cssClass);
  if (!scheduled) {
    scheduled = true;
    requestAnimationFrame(flushFlashes);
  }
}

function cancelFlash(element) {
  pending.delete(element);
  clearTimeout(removeTimers.get(element));
  removeTimers.delete(element);
}

// Shared "this value just changed" mechanics: flashes cssClass on element whenever the bound
// value changes, so a CSS animation can pick it up. Doesn't fire on the initial render.
function makeFlashBindingHandler(cssClass) {
  return {
    init: function (element, valueAccessor) {
      let isFirstRun = true;

      ko.computed({
        read: function () {
          ko.unwrap(valueAccessor());
          if (isFirstRun) {
            isFirstRun = false;
            return;
          }
          queueFlash(element, cssClass);
        },
        disposeWhenNodeIsRemoved: element
      });

      ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
        cancelFlash(element);
      });
    }
  };
}

export function installFlashOnChangeBinding() {
  // data-bind="flashOnChange: someObservable" -- flashes the bound element's background.
  // Intended for elements that are already sized to their own content (buttons, badges,
  // pills) -- a background wash looks like a highlighted chip there. Avoid on elements
  // that span a wider container (e.g. a fixed-width table cell) since the flash then fills
  // the whole column behind the text rather than hugging it.
  ko.bindingHandlers.flashOnChange = makeFlashBindingHandler("flash-on-change");

  // data-bind="flashTextOnChange: someObservable" -- pulses the text itself (color + glow)
  // instead of filling a background box. Use this for plain text/icons inside wide or
  // full-width containers (table cells, full-width buttons) where a background flash would
  // look like an oversized block behind short text.
  ko.bindingHandlers.flashTextOnChange = makeFlashBindingHandler("flash-text-on-change");
}
