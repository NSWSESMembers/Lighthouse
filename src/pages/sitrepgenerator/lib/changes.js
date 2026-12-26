/*
  What is new since the previous SITREP (the file "Next Issue" started from),
  which the report prints in red.
*/

const RED_CLASS = 'sr-new';
const words = (text) => text.match(/\S+/g) || [];
const tidy = (text) => words(text).join(' ');

/** The text under `root`, line by line, as its text nodes. */
function linesOf(root) {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  const lines = new Map();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const block = node.parentElement.closest('p, li, div, body');
    if (!lines.has(block)) lines.set(block, []);
    lines.get(block).push(node);
  }
  return [...lines.values()]
    .map((nodes) => ({ nodes, text: tidy(nodes.map((n) => n.textContent).join('')) }))
    .filter((line) => line.text);
}

/** @returns {boolean[]}  which of `now`'s words aren't in `before`, in order (longest common run). */
function added(before, now) {
  const table = Array.from({ length: before.length + 1 }, () => new Array(now.length + 1).fill(0));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = now.length - 1; j >= 0; j--) {
      table[i][j] = before[i] === now[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out = now.map(() => true);
  for (let i = 0, j = 0; i < before.length && j < now.length; ) {
    if (before[i] === now[j]) {
      out[j] = false;
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) i++;
    else j++;
  }
  return out;
}

/** The colour button's black wins over "new". */
const keptBlack = (node) => node.parentElement.closest('font')?.getAttribute('color') === '#000000';

/** Takes the colour button's work out of a field: a new issue starts all black. */
export function uncoloured(html) {
  const doc = parse(html);
  doc.body.querySelectorAll('font').forEach((el) => el.replaceWith(...el.childNodes));
  return doc.body.innerHTML;
}

function redden({ nodes }, isNew) {
  let word = 0;
  nodes.forEach((node) => {
    const doc = node.ownerDocument;
    const out = doc.createDocumentFragment();
    let span = null;
    let gap = '';
    const black = keptBlack(node);
    (node.textContent.match(/\s+|\S+/g) || []).forEach((token) => {
      if (!token.trim()) {
        gap += token;
        return;
      }
      if (isNew[word++] && !black) {
        // The space between two new words is red with them.
        if (span) span.textContent += gap + token;
        else {
          out.append(gap);
          span = Object.assign(doc.createElement('span'), { className: RED_CLASS, textContent: token });
          out.append(span);
        }
      } else {
        out.append(gap + token);
        span = null;
      }
      gap = '';
    });
    out.append(gap);
    node.replaceWith(out);
  });
}

const parse = (html) => new DOMParser().parseFromString(html || '', 'text/html');

/**
 * @param {string} before  the field as the previous SITREP had it
 * @param {Element} root  holding the field as it is now
 * @param {string[]} fresh  lines generated for this issue: new even if they say the same as before
 * @returns {{nodes: Text[], isNew: boolean[]}[]}  the lines that aren't as they were, word by word
 */
function changedLines(before, root, fresh) {
  const old = linesOf(parse(before).body).map((line) => line.text);
  const generated = new Set(fresh.map(tidy));
  const take = (i) => old.splice(i, 1)[0];

  // Unchanged lines first, so an edited one can't claim another's original.
  const rest = linesOf(root).filter((line) => {
    if (generated.has(line.text)) return true;
    const i = old.indexOf(line.text);
    if (i >= 0) take(i);
    return i < 0;
  });
  return rest.map(({ nodes, text }) => {
    const now = words(text);
    let best = { share: 0.5 };
    if (!generated.has(text)) {
      old.forEach((line, i) => {
        const was = words(line);
        const isNew = added(was, now);
        const share = isNew.filter((n) => !n).length / Math.max(was.length, now.length);
        if (share >= best.share) best = { share, isNew, i };
      });
    }
    if (best.isNew) take(best.i);
    return { nodes, isNew: best.isNew || now.map(() => true) };
  });
}

/** @returns {string}  `html` with what's new wrapped in <span class="sr-new"> */
export function markNew(before, html, fresh = []) {
  const doc = parse(html);
  changedLines(before, doc.body, fresh).forEach((line) => redden(line, line.isNew));
  return doc.body.innerHTML;
}

/** @returns {Range[]}  what's new under `root`, without touching it: for the editing boxes */
export function newRanges(before, root, fresh = []) {
  return changedLines(before, root, fresh).flatMap(({ nodes, isNew }) => {
    const ranges = [];
    let word = 0;
    nodes.forEach((node) => {
      let range = null;
      for (const { 0: token, index } of node.textContent.matchAll(/\S+/g)) {
        if (!isNew[word++] || keptBlack(node)) {
          range = null;
          continue;
        }
        if (!range) {
          range = node.ownerDocument.createRange();
          range.setStart(node, index);
          ranges.push(range);
        }
        range.setEnd(node, index + token.length);
      }
    });
    return ranges;
  });
}
