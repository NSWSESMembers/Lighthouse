import { describe, it, expect } from 'vitest';
import { latestWhatsNew, readLatestWhatsNew } from './webpack.whatsnew.js';

const page = (entries) =>
  `# What's New\n\nIntro.\n\n<!--\n## Not a heading\n-->\n\n${entries}`;

describe('latestWhatsNew', () => {
  it('takes the first entry, not the format notes in the comment', () => {
    const latest = latestWhatsNew(page('## Second\n\n- b\n\n## First\n\n- a\n'));
    expect(latest.title).toBe('Second');
    expect(latest.id).toMatch(/^[0-9a-f]{12}$/);
  });

  it('changes when the newest entry changes', () => {
    const a = latestWhatsNew(page('## Second\n\n- b\n\n## First\n\n- a\n'));
    const more = latestWhatsNew(page('## Second\n\n- b\n- c\n\n## First\n\n- a\n'));
    const newer = latestWhatsNew(page('## Third\n\n- c\n\n## Second\n\n- b\n\n## First\n\n- a\n'));
    expect(more.id).not.toBe(a.id);
    expect(newer.id).not.toBe(a.id);
  });

  it('ignores edits to older entries', () => {
    const a = latestWhatsNew(page('## Second\n\n- b\n\n## First\n\n- a\n'));
    const b = latestWhatsNew(page('## Second\n\n- b\n\n## First\n\n- a, fixed\n'));
    expect(b.id).toBe(a.id);
  });

  it('copes with a single entry and with none', () => {
    expect(latestWhatsNew(page('## Only\n\n- a')).title).toBe('Only');
    expect(latestWhatsNew(page(''))).toEqual({ id: '', title: '' });
  });

  it('reads the real page', () => {
    expect(readLatestWhatsNew().title).not.toBe('');
  });
});
