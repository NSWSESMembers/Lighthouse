// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { dropCostlySiblingRules } from './siblingRules.js';

function sheet(css) {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.append(style);
    return style.sheet;
}

describe('dropCostlySiblingRules', () => {
    it('deletes Bootstrap\'s `legend + *` rule and keeps the rest', () => {
        const s = sheet('legend { float: left; } legend + * { clear: left; } .btn + .btn { margin-left: 1px; }');
        expect(dropCostlySiblingRules([s])).toBe(1);
        expect([...s.cssRules].map((r) => r.selectorText)).toEqual(['legend', '.btn + .btn']);
    });

    it('checks every sheet and skips one it can\'t read', () => {
        const unreadable = { get cssRules() { throw new Error('cross-origin'); } };
        const a = sheet('legend + * { clear: left; }');
        const b = sheet('p { margin: 0; } legend + * { clear: left; }');
        expect(dropCostlySiblingRules([unreadable, a, b])).toBe(2);
        expect(a.cssRules.length).toBe(0);
        expect(b.cssRules.length).toBe(1);
    });
});
