import { describe, it, expect, vi } from 'vitest';

// job_icon.js builds Leaflet divIcons; only their options matter here.
vi.mock('leaflet', () => ({ default: { divIcon: (opts) => opts } }));

const { buildStatusRingSvg, makeShapeIcon, RING_STEPS } = await import('./job_icon.js');

const DASH_PERIOD = 7.5; // stroke-dasharray "4 3.5"

// [{ delay, offset }] for each step of a ring, in markup order.
function steps(html) {
  return [...html.matchAll(/animation-delay:(-?[\d.]+)s[\s\S]*?stroke-dashoffset="(-?[\d.]+)"/g)]
    .map(([, delay, offset]) => ({ delay: Number(delay), offset: Number(offset) }));
}

// Which step is showing t seconds into the 1 s cycle: a step is visible for
// the first 1/RING_STEPS of its own (delayed) cycle.
function visibleAt(list, t) {
  return list.filter(({ delay }) => (((t - delay) % 1) + 1) % 1 < 1 / RING_STEPS);
}

describe('buildStatusRingSvg', () => {
  it('stacks RING_STEPS static copies, none animating the dash offset', () => {
    const html = buildStatusRingSvg('pentagon', 40, 7, 4);
    expect(html.match(/<svg /g)).toHaveLength(RING_STEPS);
    expect(html.match(/class="status-ring-step"/g)).toHaveLength(RING_STEPS);
    expect(html).not.toMatch(/status-ring-(spin|march)/);
  });

  it('shows exactly one step at a time, marching the dashes forward one period per second', () => {
    const list = steps(buildStatusRingSvg('square', 40, 7, 4));
    expect(list).toHaveLength(RING_STEPS);
    let previous = null;
    for (let i = 0; i < RING_STEPS * 2; i++) {
      const t = (i + 0.5) / RING_STEPS; // middle of each slot, over two cycles
      const shown = visibleAt(list, t);
      expect(shown).toHaveLength(1);
      if (previous !== null) {
        // Each step moves the dashes on by one step (wrapping at a full period).
        const moved = (((previous - shown[0].offset) % DASH_PERIOD) + DASH_PERIOD) % DASH_PERIOD;
        expect(moved).toBeCloseTo(DASH_PERIOD / RING_STEPS, 3);
      }
      previous = shown[0].offset;
    }
  });

  it('starts on the first step, so reduced motion (first step only) shows the unshifted ring', () => {
    const [first] = steps(buildStatusRingSvg('circle', 40, 7, 4));
    expect(first).toEqual({ delay: 0, offset: 0 });
  });
});

describe('makeShapeIcon', () => {
  it('uses the stepped ring for circles as well as other shapes', () => {
    for (const shape of ['circle', 'triangle', 'star']) {
      const { html } = makeShapeIcon({ shape, fill: '#fff', stroke: '#000', ring: true });
      expect(html.match(/class="status-ring-step"/g)).toHaveLength(RING_STEPS);
    }
  });
});
