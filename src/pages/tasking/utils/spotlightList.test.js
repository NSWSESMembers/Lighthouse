import { describe, it, expect } from 'vitest';
import { hasList, splitLists } from './spotlightList.js';

describe('hasList', () => {
    it('only counts commas outside quotes', () => {
        expect(hasList('task a,b 1')).toBe(true);
        expect(hasList('task "a, b" 1')).toBe(false);
    });
});

describe('splitLists', () => {
    it('joins items by commas, with or without spaces', () => {
        expect(splitLists('task a, b ,"c d" 1,2').args).toEqual([['a', 'b', 'c d'], ['1', '2']]);
    });

    it('notes a list still being typed, and takes off a follow-up', () => {
        expect(splitLists('task a,')).toEqual({ args: [['a']], open: true, followUp: '' });
        expect(splitLists('onsite a,b 1 ? radio')).toEqual({ args: [['a', 'b'], ['1']], open: false, followUp: '? radio' });
    });
});
