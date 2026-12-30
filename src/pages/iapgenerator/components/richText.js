/*
  `richText: { value, location, hint, label, colour, action, bullet }` -- a small formatting
  toolbar over an editable area. `value` is an observable holding sanitised html;
  `colour: true` adds a red/black text colour button. `action` is null or
  `{ id, text, run, busy }`: the block's own button at the end of the toolbar,
  disabled while the `busy` observable is true. With `bullet: true` an empty box
  starts on a dot point, and `value` stays '' until something is typed.
*/

import { TEXT_COLOURS, escapeHtml, fillLocation, sanitise } from '../lib/richText.js';

const TOOLS = [
  ['bold', 'fa-bold', 'Bold'],
  ['italic', 'fa-italic', 'Italic'],
  ['underline', 'fa-underline', 'Underline'],
  ['insertUnorderedList', 'fa-list-ul', 'Bulleted list'],
  ['insertOrderedList', 'fa-list-ol', 'Numbered list'],
];

/** How many lists deep `node` is inside the editor. */
export function listDepth(node, editor) {
  let depth = 0;
  for (let n = node; n && n !== editor; n = n.parentNode) {
    if (n.nodeName === 'UL' || n.nodeName === 'OL') depth++;
  }
  return depth;
}

/** Is the cursor (not a selection) before everything in its list item? */
export function atItemStart(selection, editor) {
  if (!selection.isCollapsed) return false;
  let item = selection.anchorNode;
  while (item && item !== editor && item.nodeName !== 'LI') item = item.parentNode;
  if (!item || item === editor) return false;
  const before = document.createRange();
  before.setStart(item, 0);
  before.setEnd(selection.anchorNode, selection.anchorOffset);
  return before.toString() === '';
}

/**
 * Does the selection start in text that shows red? Either coloured so, or
 * painted as new by the SITREP Generator (its `sr-new` highlight).
 */
export function showsRed(selection, editor) {
  if (!selection.rangeCount) return false;
  const range = selection.getRangeAt(0);
  for (let n = range.startContainer; n && n !== editor; n = n.parentNode) {
    if (n.nodeName === 'FONT') return n.getAttribute('color')?.toLowerCase() === TEXT_COLOURS.red;
  }
  return [...(window.CSS?.highlights?.get('sr-new') || [])].some(
    (painted) =>
      editor.contains(painted.startContainer) &&
      painted.comparePoint(range.startContainer, range.startOffset) === 0,
  );
}

/** An empty dot point, showing the box's hint until it is typed in. */
function startBullet(editor) {
  const item = document.createElement('li');
  item.dataset.hint = editor.dataset.hint;
  item.appendChild(document.createElement('br'));
  const list = document.createElement('ul');
  list.appendChild(item);
  editor.replaceChildren(list);
}

export function registerRichTextBinding(ko) {
  ko.bindingHandlers.richText = {
    init(element, valueAccessor) {
      const { value, hint, label, colour, action, bullet } = valueAccessor();
      element.classList.add('iap-rt');

      const toolbar = document.createElement('div');
      toolbar.className = 'iap-toolbar';
      toolbar.setAttribute('role', 'toolbar');
      toolbar.setAttribute('aria-label', 'Formatting');

      const editor = document.createElement('div');
      editor.className = 'iap-editor';
      editor.contentEditable = 'true';
      editor.setAttribute('role', 'textbox');
      editor.setAttribute('aria-multiline', 'true');
      editor.setAttribute('aria-label', ko.unwrap(label) || 'Content');
      editor.dataset.hint = ko.unwrap(hint) || 'Write the content for this block';

      const toItem = () => {
        const item = editor.querySelector('li');
        if (item) window.getSelection().collapse(item, 0);
      };
      const store = () => {
        const blank = bullet && !editor.textContent.trim();
        const clean = blank ? '' : sanitise(editor.innerHTML, { colour });
        if (blank && !editor.querySelector('li')) {
          startBullet(editor);
          toItem();
        } else if (!blank && !clean) editor.innerHTML = '';
        editor.classList.toggle('iap-blank', blank);
        value(clean);
      };
      // Tabbing in would otherwise leave the cursor before the dot point.
      if (bullet) editor.addEventListener('focus', () => editor.classList.contains('iap-blank') && toItem());

      TOOLS.forEach(([command, icon, title]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = title;
        button.setAttribute('aria-label', title);
        button.innerHTML = `<i class="fa-solid ${icon}" aria-hidden="true"></i>`;
        // Keeps the selection in the editor while the button is pressed.
        button.addEventListener('mousedown', (e) => e.preventDefault());
        button.addEventListener('click', () => {
          if (document.activeElement !== editor) editor.focus();
          document.execCommand(command);
          store();
        });
        toolbar.appendChild(button);
      });
      if (colour) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'iap-colour';
        button.title = 'Text colour: red or black';
        button.setAttribute('aria-label', button.title);
        button.textContent = 'A';
        button.addEventListener('mousedown', (e) => e.preventDefault());
        button.addEventListener('click', () => {
          if (document.activeElement !== editor) editor.focus();
          const red = showsRed(window.getSelection(), editor);
          document.execCommand('foreColor', false, red ? TEXT_COLOURS.black : TEXT_COLOURS.red);
          store();
        });
        toolbar.appendChild(button);
      }

      if (action) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'iap-action';
        button.id = action.id;
        button.textContent = action.text;
        button.addEventListener('click', () => action.run());
        ko.computed(() => { button.disabled = action.busy(); }, null, { disposeWhenNodeIsRemoved: element });
        toolbar.appendChild(button);
      }

      editor.addEventListener('input', store);
      // Lists behave as in a word processor: Tab indents, Shift+Tab outdents,
      // and Backspace at the start of an item outdents it (out of the list from
      // the top level). Elsewhere, and on Shift+Tab at the top level, the keys
      // do what they usually do.
      editor.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const selection = window.getSelection();
        const depth = listDepth(selection.anchorNode, editor);
        let command;
        if (e.key === 'Tab' && depth && !(e.shiftKey && depth === 1)) command = e.shiftKey ? 'outdent' : 'indent';
        if (e.key === 'Backspace' && depth && atItemStart(selection, editor)) command = 'outdent';
        if (!command) return;
        e.preventDefault();
        document.execCommand(command);
        store();
      });
      editor.addEventListener('paste', (e) => {
        e.preventDefault();
        const html = e.clipboardData.getData('text/html');
        const text = e.clipboardData.getData('text/plain');
        document.execCommand('insertHTML', false, html ? sanitise(html, { colour }) : escapeHtml(text).replace(/\n/g, '<br>'));
      });

      element.replaceChildren(toolbar, editor);
      return { controlsDescendantBindings: true };
    },
    update(element, valueAccessor) {
      const { value, location, colour, bullet } = valueAccessor();
      const shown = fillLocation(value(), ko.unwrap(location));
      const editor = element.querySelector('.iap-editor');
      // Never rewrite the area being typed in: it would move the cursor.
      const clean = (html) => sanitise(html, { colour });
      if (document.activeElement === editor) return;
      const blank = bullet && !clean(shown);
      editor.classList.toggle('iap-blank', !!blank);
      if (blank) startBullet(editor);
      else if (clean(editor.innerHTML) !== clean(shown)) editor.innerHTML = clean(shown);
    },
  };
}
