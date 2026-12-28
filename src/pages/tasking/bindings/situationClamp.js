/**
 * Knockout binding: situationClamp
 *
 * data-bind="situationClamp: job" on a height-limited block fills it with the
 * incident's situation. Text that doesn't fit is trimmed so a "…" element
 * follows the last word shown.
 */
import ko from 'knockout';

const LINES = 3;
const DOTS_WIDTH = 26; // room kept on the last line for the "…" and its padding

// elements waiting to be fitted on the next frame
const queue = new Set();
let frame = 0;

function schedule(element) {
    queue.add(element);
    frame ||= requestAnimationFrame(fitQueued);
}

/** The text to show before the "…", or null when all of it fits. */
function trimmed(element) {
    if (element.scrollHeight <= element.clientHeight + 1) return null;
    const { text } = element._situation;
    const full = text.data;
    const box = element.getBoundingClientRect();
    const lineHeight = element.clientHeight / LINES;
    const range = document.createRange();
    const fits = (length) => {
        range.setStart(text, length - 1);
        range.setEnd(text, length);
        const r = range.getBoundingClientRect();
        if (r.bottom > box.bottom + 2) return false;
        return r.top < box.top + lineHeight * (LINES - 1) - 2 || r.right <= box.right - DOTS_WIDTH;
    };
    let low = 0;
    let high = full.length;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (fits(mid)) low = mid;
        else high = mid - 1;
    }
    // end on a whole word unless that would lose much of the line
    const space = full.lastIndexOf(' ', low);
    return full.slice(0, space > low - 20 ? space : low).replace(/[\s,;:.-]+$/, '');
}

// all writes, then all reads, then all writes: one layout for any number of rows
function fitQueued() {
    frame = 0;
    const elements = [...queue];
    queue.clear();
    for (const element of elements) {
        const { text, more, full } = element._situation;
        text.data = full;
        more.hidden = true;
    }
    const cuts = elements.map((element) => element.clientWidth ? trimmed(element) : null);
    elements.forEach((element, i) => {
        if (cuts[i] === null) return;
        element._situation.text.data = cuts[i];
        element._situation.more.hidden = false;
    });
}

// refits on a column resize, and rows that only get a size once they're shown
const observer = typeof ResizeObserver === 'undefined' ? null
    : new ResizeObserver((entries) => {
        for (const { target, contentRect } of entries) {
            if (contentRect.width === target._situation.width) continue;
            target._situation.width = contentRect.width;
            schedule(target);
        }
    });

/** @param wireMore called once with the "…" element and the job */
export const situationClamp = (wireMore) => ({
    init: function (element, valueAccessor) {
        const text = document.createTextNode('');
        const more = document.createElement('span');
        more.className = 'situation-more';
        more.textContent = '…';
        more.hidden = true;
        element.replaceChildren(text, more);
        element._situation = { text, more, full: '', width: 0 };
        wireMore(more, valueAccessor());
        observer?.observe(element);
        ko.utils.domNodeDisposal.addDisposeCallback(element, () => {
            observer?.unobserve(element);
            queue.delete(element);
        });
        return { controlsDescendantBindings: true };
    },
    update: function (element, valueAccessor) {
        const full = valueAccessor().situationOnScene() || '';
        element._situation.full = full;
        element._situation.text.data = full;
        schedule(element);
    }
});
