// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import JSZip from 'jszip';
import { buildDocx } from './docx.js';
import { documentHtml, nextReportText } from './document.js';

// Every value invented.
const report = (details = {}) => ({
  details: {
    eventName: 'Demo <Storm>',
    location: 'Demo City',
    eventNumber: 'EV-0001',
    sitrepNumber: '2',
    date: '2026-10-15',
    time: '09:30',
    preparedRole: 'Planning Officer',
    preparedName: 'Demo Planner',
    icName: 'Demo Controller',
    nextDate: '2026-10-15',
    nextTime: '15:00',
    noFurther: false,
    ...details,
  },
  hqs: [{ name: 'Demo Unit' }, { name: 'Demo Zone' }],
  sections: ['Situation', 'Impact', 'Resources', 'Execution', 'Emerging Issues', 'Prognosis', 'Safety'].map((name) => ({
    name,
    untitled: name === 'Resources',
    blocks: [
      { title: `${name} first`, required: true, html: `<p>${name} text</p><ul><li>point</li></ul><ol><li>one</li></ol>` },
      { title: `${name} empty`, required: false, html: '<p><br></p>' },
      { title: `${name} unticked`, include: false, html: '<p>left out</p>' },
      ...(name === 'Resources' ? [{ title: 'Own heading', custom: true, include: true, html: '<p>Own text</p>' }] : []),
    ],
  })),
});

const shell = () => fs.readFileSync('static/templates/sitrep/sitrep.docx');

async function parts(docx) {
  const zip = await JSZip.loadAsync(docx);
  const read = (name) => zip.file(name).async('string');
  return {
    zip,
    body: await read('word/document.xml'),
    header: await read('word/header3.xml'),
    numbering: await read('word/numbering.xml'),
  };
}

describe('SITREP Word file', () => {
  it('writes the report into the template', async () => {
    const { zip, body, header, numbering } = await parts(await buildDocx(shell(), report()));
    for (const xml of [body, header, numbering]) {
      expect(new DOMParser().parseFromString(xml, 'application/xml').getElementsByTagName('parsererror')).toHaveLength(0);
    }
    const text = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    expect(text).toContain('Demo &lt;Storm&gt;');
    expect(text).not.toContain('Demo Unit');
    expect(text).toContain('Situation first');
    expect(text).not.toContain('Resources first');
    expect(text).not.toContain('left out');
    expect(text).toContain('Own heading');
    expect(text).toMatch(/SITUATION .*IMPACT .*RESOURCES .*EXECUTION .*EMERGING ISSUES .*PROGNOSIS .*SAFETY/);
    expect(text).toContain('issued at 1500hrs on 15/10/2026');
    expect(text).toContain('Demo Controller');
    expect(text).not.toContain('empty');
    expect(text).not.toContain('Consider the following');
    expect(body).not.toContain('{{');
    expect(header).toContain('0930hrs, 15/10/2026');
    expect(numbering).toContain('<w:num w:numId="900">');
    expect(Object.keys(zip.files).filter((n) => n.startsWith('lighthouse/') && !zip.files[n].dir)).toEqual([]);
  });

  it('puts the statistics charts in as pictures, two to a line', async () => {
    const data = report();
    const image = { title: 'Incident Status', src: 'data:image/png;base64,iVBORw0KGgo=' };
    data.sections[1].blocks.unshift({ title: 'Statistics', required: true, html: '', images: [image, image, image] });
    const { zip, body } = await parts(await buildDocx(shell(), data));
    expect(body.match(/<wp:inline/g)).toHaveLength(3);
    expect(zip.file('word/media/chart3.png')).toBeTruthy();
    expect(await zip.file('word/_rels/document.xml.rels').async('string')).toContain('media/chart1.png');
    expect(await zip.file('[Content_Types].xml').async('string')).toContain('Extension="png"');
    expect(new DOMParser().parseFromString(body, 'application/xml').getElementsByTagName('parsererror')).toHaveLength(0);
    expect(documentHtml(data)).toContain('<img src="data:image/png;base64,');
  });

  it('leaves the closing line out until there is one to write', async () => {
    const { body } = await parts(await buildDocx(shell(), report({ nextTime: '' })));
    expect(body).not.toContain('situation report');
    expect(nextReportText(report({ noFurther: true }).details)).toBe(
      'No further situation reports will be issued for this event',
    );
  });

  it('shows the same in the preview, with plain values escaped', () => {
    const html = documentHtml(report());
    expect(html).toContain('Demo &#60;Storm&#62;');
    expect(html).toContain('0930hrs, 15/10/2026');
    expect(html).not.toContain('empty');
    expect(html).not.toContain('Demo Unit');
    expect(html).not.toContain('Resources first');
    expect(html).not.toContain('left out');
  });
});
