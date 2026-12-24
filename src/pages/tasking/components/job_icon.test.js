import { describe, it, expect, vi } from 'vitest';

// job_icon.js builds Leaflet divIcons; only their options matter here.
vi.mock('leaflet', () => ({ default: { divIcon: (opts) => opts } }));

const { buildStatusRingSprite, statusRingHtml, makeShapeIcon, RING_STEPS } = await import('./job_icon.js');

const DASH_PERIOD = 7.5; // stroke-dasharray "4 3.5"

// [{ x, offset }] for each frame of a sprite, in order.
function frames(svg) {
  return [...svg.matchAll(/<g transform="translate\((-?[\d.]+) 0\)" stroke-dashoffset="(-?[\d.]+)"/g)]
    .map(([, x, offset]) => ({ x: Number(x), offset: Number(offset) }));
}

describe('buildStatusRingSprite', () => {
  it('draws RING_STEPS box-wide frames side by side in one SVG, without animating', () => {
    const svg = buildStatusRingSprite('pentagon', 40, 7, 4);
    expect(svg.match(/<svg /g)).toHaveLength(1);
    expect(svg).toContain(`width="${40 * RING_STEPS}" height="40"`);
    expect(frames(svg).map((f) => f.x)).toEqual(Array.from({ length: RING_STEPS }, (_, k) => 40 * k));
    expect(svg).not.toMatch(/animate|class=/);
  });

  it('moves the dashes forward one step per frame, a full period over the strip', () => {
    const list = frames(buildStatusRingSprite('square', 40, 7, 4));
    expect(list).toHaveLength(RING_STEPS);
    for (let k = 1; k < RING_STEPS; k++) {
      expect(list[k - 1].offset - list[k].offset).toBeCloseTo(DASH_PERIOD / RING_STEPS, 3);
    }
    // ...and the frame after the last is the first again, so the loop is seamless.
    expect(list[RING_STEPS - 1].offset - (list[0].offset - DASH_PERIOD)).toBeCloseTo(DASH_PERIOD / RING_STEPS, 3);
  });

  it('starts on the unshifted ring, so reduced motion (first frame only) shows it', () => {
    expect(frames(buildStatusRingSprite('circle', 40, 7, 4))[0]).toEqual({ x: 0, offset: 0 });
  });
});

describe('statusRingHtml', () => {
  it('is a one-frame window onto the sprite strip: two elements per ring', () => {
    const html = statusRingHtml('star', 40, 7, 4);
    expect(html.match(/<span /g)).toHaveLength(2);
    expect(html).toMatch(/^<span class="status-ring-clip"><span class="status-ring-strip"/);
    expect(html).toContain('data:image/svg+xml,');
  });
});

describe('makeShapeIcon', () => {
  it('uses the sprite ring for circles as well as other shapes', () => {
    for (const shape of ['circle', 'triangle', 'star']) {
      const { html } = makeShapeIcon({ shape, fill: '#fff', stroke: '#000', ring: true });
      expect(html.match(/class="status-ring-strip/g)).toHaveLength(1);
      expect(html).not.toMatch(/status-ring-(step|spin|march)/);
    }
  });
});
