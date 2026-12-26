/*
  `redSince: since` beside a rich text box: colours what has been written since
  the previous SITREP, as the report will print it. It uses the CSS Custom
  Highlight API, which paints over the text without touching it, so the cursor
  stays put and nothing extra is saved. `since` holds {before, fresh}, or null.
*/

import { newRanges } from '../lib/changes.js';

export const HIGHLIGHT = 'sr-new';

export function registerRedSinceBinding(ko) {
  ko.bindingHandlers.redSince = {
    after: ['richText'], // which builds the editor
    init(element, valueAccessor) {
      if (!window.CSS?.highlights) return;
      // One highlight for the page; each box adds and removes its own ranges.
      let highlight = CSS.highlights.get(HIGHLIGHT);
      if (!highlight) CSS.highlights.set(HIGHLIGHT, (highlight = new Highlight()));

      const editor = element.querySelector('.iap-editor');
      let ranges = [];
      const clear = () => ranges.forEach((range) => highlight.delete(range));
      const paint = () => {
        clear();
        const since = ko.unwrap(valueAccessor());
        ranges = since ? newRanges(since.before, editor, since.fresh) : [];
        ranges.forEach((range) => highlight.add(range));
      };
      // Typing, the toolbar, a fetch and a file load all change the text.
      const observer = new MutationObserver(() => ko.ignoreDependencies(paint));
      observer.observe(editor, { childList: true, characterData: true, attributes: true, subtree: true });
      ko.computed(paint, null, { disposeWhenNodeIsRemoved: element });
      ko.utils.domNodeDisposal.addDisposeCallback(element, () => {
        observer.disconnect();
        clear();
      });
    },
  };
}
