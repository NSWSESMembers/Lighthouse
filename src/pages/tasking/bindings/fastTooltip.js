/**
 * Knockout binding: fastTooltip
 *
 * Usage: data-bind="fastTooltip: someTextValue"
 *
 * Shows a fixed-position tooltip instantly on hover (0.1s fade).
 * Works inside overflow:hidden / scroll containers.
 *
 * data-bind="taskingsTooltip: job" shows the same bubble with the incident's
 * teams and their tasking statuses, built only when hovered.
 */
import ko from 'knockout';
import { taskingHintGroups, hintRows } from '../utils/taskingHintGroups.js';


let bubble = null;

function getBubble() {
    if (!bubble) {
        bubble = document.createElement('div');
        bubble.className = 'fast-tooltip-bubble';
        document.body.appendChild(bubble);
    }
    return bubble;
}

// content is a string, or a DOM node for a laid-out hint
function showTip(el, content) {
    if (!content) return;
    const b = getBubble();
    const rich = content instanceof Node;
    b.classList.toggle('fast-tooltip-bubble--rich', rich);
    b.classList.toggle('fast-tooltip-bubble--card', rich && content.classList.contains('situation-hint'));
    if (rich) b.replaceChildren(content);
    else b.textContent = content;
    b.classList.remove('show');

    const rect = el.getBoundingClientRect();
    // Position off-screen to measure without flicker
    b.style.left = '-9999px';
    b.style.top = '-9999px';
    b.style.width = '';
    b.style.display = 'block';

    // measure
    void b.offsetWidth;
    const bRect = b.getBoundingClientRect();

    let top = rect.top - bRect.height - 6;
    let left = rect.right - bRect.width;

    if (top < 4) top = rect.bottom + 6;
    // a tall hint may fit neither above nor below: keep it in the window
    if (top + bRect.height > window.innerHeight - 4) {
        top = Math.max(4, window.innerHeight - bRect.height - 4);
    }
    if (left < 4) left = 4;
    if (left + bRect.width > window.innerWidth - 4) {
        left = window.innerWidth - bRect.width - 4;
    }

    b.style.top = top + 'px';
    b.style.left = left + 'px';
    // Force reflow then fade in via class (no inline opacity override)
    void b.offsetWidth;
    b.classList.add('show');
}

function hideTip() {
    if (bubble) {
        bubble.classList.remove('show');
        bubble.style.display = 'none';
    }
}

// On a touch screen a tap fires mouseenter, but mouseleave only comes with the
// next tap somewhere else, so the bubble would sit over the page. After a
// touch, hide it again on its own, and on the next touch.
const TOUCH_TIP_MS = 1500;
let lastPointerWasTouch = false;
let touchHideTimer = 0;
document.addEventListener('pointerdown', function (e) {
    lastPointerWasTouch = e.pointerType === 'touch';
    if (lastPointerWasTouch) hideTip();
}, true);

ko.bindingHandlers.fastTooltip = {
    init: function (element, valueAccessor) {
        element.addEventListener('mouseenter', function () {
            const text = ko.unwrap(valueAccessor());
            showTip(element, text);
            clearTimeout(touchHideTimer);
            if (lastPointerWasTouch) touchHideTimer = setTimeout(hideTip, TOUCH_TIP_MS);
        });
        element.addEventListener('mouseleave', function () {
            hideTip();
        });

        ko.utils.domNodeDisposal.addDisposeCallback(element, function () {
            hideTip();
        });
    },
    update: function () {
        // text is read live on mouseenter, nothing to do here
    }
};

function textEl(tag, className, text) {
    const e = document.createElement(tag);
    e.className = className;
    e.textContent = text;
    return e;
}

const MAX_HINT_ROWS = 10;
const HINT_ROW_HEIGHT = 22;
const HINT_CHROME_HEIGHT = 60; // padding, title and the "more" line

// as many rows as fit above or below the anchor, up to MAX_HINT_ROWS
function hintRowsThatFit(anchor) {
    const rect = anchor.getBoundingClientRect();
    const space = Math.max(rect.top, window.innerHeight - rect.bottom) - 10;
    const fit = Math.floor((space - HINT_CHROME_HEIGHT) / HINT_ROW_HEIGHT);
    return Math.max(1, Math.min(MAX_HINT_ROWS, fit));
}

// One line per tasking (callsign, status badge, how long ago), in status order
function taskingsHint(job, maxRows) {
    const hint = document.createElement('div');
    hint.className = 'taskings-hint';
    const groups = taskingHintGroups(job.taskings.peek());
    hint.appendChild(textEl('div', 'taskings-hint__wide', `Incident: ${job.statusName.peek()}`));

    if (!groups.length && job.taskingLoading.peek()) {
        hint.appendChild(textEl('div', 'taskings-hint__wide', 'Loading taskings\u2026'));
    }
    const { rows, hidden } = hintRows(groups, maxRows);
    for (const { callsign, label, colorClass, ago } of rows) {
        hint.append(
            textEl('span', '', callsign),
            textEl('span', `badge ${colorClass}`, label),
            textEl('span', 'taskings-hint__ago', ago));
    }
    if (hidden) hint.appendChild(textEl('div', 'taskings-hint__wide taskings-hint__ago', `+${hidden} more not shown`));
    return hint;
}

const TASKINGS_HINT_DELAY_MS = 200;

// Mouse and pen only: on touch, the tap opens the menu under the hint.
ko.bindingHandlers.taskingsTooltip = {
    init: function (element, valueAccessor) {
        let timer = 0;
        const hide = () => { clearTimeout(timer); hideTip(); };
        element.addEventListener('mouseenter', function () {
            if (lastPointerWasTouch) return;
            clearTimeout(timer);
            timer = setTimeout(() => {
                if (!element.isConnected || element.getAttribute('aria-expanded') === 'true') return;
                showTip(element, taskingsHint(valueAccessor(), hintRowsThatFit(element)));
            }, TASKINGS_HINT_DELAY_MS);
        });
        element.addEventListener('mouseleave', hide);
        element.addEventListener('click', hide);
        ko.utils.domNodeDisposal.addDisposeCallback(element, hide);
    }
};

// long enough not to open while the mouse is only passing over the register
const SITUATION_HINT_DELAY_MS = 300;
const SITUATION_HINT_MIN_WIDTH = 320;

// Opens the whole text over the cut-off one, first line on first line, so it
// reads as the cell unfolding.
function showSituation(textBox, full) {
    showTip(textBox, textEl('div', 'situation-hint', full));
    const b = getBubble();
    const rect = textBox.getBoundingClientRect();
    const style = getComputedStyle(b);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const padY = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth);
    b.style.width = Math.max(rect.width + padX * 2, SITUATION_HINT_MIN_WIDTH) + 'px';
    const { width, height } = b.getBoundingClientRect();
    b.style.left = Math.max(4, Math.min(rect.left - padX, window.innerWidth - width - 4)) + 'px';
    b.style.top = Math.max(4, Math.min(rect.top - padY, window.innerHeight - height - 4)) + 'px';
}

// data-bind="situationTooltip: job" on the Situation cell: resting the mouse
// anywhere on a cut-off situation shows all of it. One that fits does nothing.
// Mouse and pen only: a tap on the row opens the incident, which shows it all.
ko.bindingHandlers.situationTooltip = {
    init: function (element, valueAccessor) {
        let timer = 0;
        const hide = () => {
            clearTimeout(timer);
            element.classList.remove('situation-cut');
            hideTip();
        };
        element.addEventListener('mouseenter', function () {
            if (lastPointerWasTouch) return;
            const textBox = element.querySelector('.situation-text');
            if (!textBox || textBox.scrollHeight <= textBox.clientHeight + 1) return;
            element.classList.add('situation-cut');
            timer = setTimeout(() => {
                const full = (valueAccessor().situationOnScene.peek() || '').trim();
                if (full && textBox.isConnected) showSituation(textBox, full);
            }, SITUATION_HINT_DELAY_MS);
        });
        element.addEventListener('mouseleave', hide);
        element.addEventListener('click', hide);
        ko.utils.domNodeDisposal.addDisposeCallback(element, hide);
    }
};
