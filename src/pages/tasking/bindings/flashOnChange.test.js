// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ko from 'knockout';
import { installFlashOnChangeBinding } from './flashOnChange.js';

installFlashOnChangeBinding();

let frames;
let layouts;
let hidden;
const realOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');

beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb) => frames.push(cb));
    hidden = false;
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    // jsdom has no layout: count the reads that would force one, on any element.
    layouts = 0;
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => { layouts++; return 0; } });
});

afterEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', realOffsetWidth);
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

const runFrame = () => frames.splice(0).forEach((cb) => cb());

function bindCells(n, binding = 'flashTextOnChange') {
    document.body.innerHTML = Array.from({ length: n }, () => '<span></span>').join('');
    const cells = [...document.body.children];
    const values = cells.map((el) => {
        const v = ko.observable('a');
        ko.applyBindingsToNode(el, { [binding]: v });
        return v;
    });
    return { cells, values };
}

describe('flash bindings', () => {
    it('does not flash on the first render', () => {
        const { cells } = bindCells(2);
        runFrame();
        expect(frames).toHaveLength(0);
        expect(cells.some((c) => c.classList.contains('flash-text-on-change'))).toBe(false);
    });

    it('flashes every changed cell in a frame after one layout, not one each', () => {
        const { cells, values } = bindCells(300);
        values.forEach((v, i) => v(`b${i}`));
        expect(layouts).toBe(0); // nothing measured while the changes land
        expect(frames).toHaveLength(1);

        runFrame();
        expect(layouts).toBe(1);
        expect(cells.every((c) => c.classList.contains('flash-text-on-change'))).toBe(true);
    });

    it('uses the class for the binding', () => {
        const { cells, values } = bindCells(1, 'flashOnChange');
        values[0]('b');
        runFrame();
        expect(cells[0].classList.contains('flash-on-change')).toBe(true);
    });

    it('takes the class off after the flash, and restarts it on a later change', () => {
        const { cells, values } = bindCells(1);
        values[0]('b');
        runFrame();
        vi.advanceTimersByTime(500);
        values[0]('c'); // changes again mid-flash
        runFrame();
        vi.advanceTimersByTime(500);
        expect(cells[0].classList.contains('flash-text-on-change')).toBe(true); // the restart's timer, not the first
        vi.advanceTimersByTime(400);
        expect(cells[0].classList.contains('flash-text-on-change')).toBe(false);
    });

    it('skips flashes while the tab is hidden', () => {
        const { cells, values } = bindCells(3);
        hidden = true;
        values.forEach((v) => v('b'));
        expect(frames).toHaveLength(0);
        hidden = false;
        runFrame();
        expect(cells.some((c) => c.classList.contains('flash-text-on-change'))).toBe(false);
    });

    it('drops a queued flash when its element is removed', () => {
        const { cells, values } = bindCells(2);
        values.forEach((v) => v('b'));
        ko.removeNode(cells[0]);
        runFrame();
        expect(cells[0].classList.contains('flash-text-on-change')).toBe(false);
        expect(cells[1].classList.contains('flash-text-on-change')).toBe(true);
    });
});
