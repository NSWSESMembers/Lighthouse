/*
  The PDF download. It is drawn here (pdfmake) to the Word template's page
  setup, colours and order, with fonts that measure the same as the template's
  Calibri and Arial (Carlito and Arimo). Keep it in step with docx.js.
*/

import pdfMake from 'pdfmake/build/pdfmake.js';
import { EXECUTION_INDEX, PRIORITIES, SECTIONS } from './templates.js';
import { LOCATIONS_HEADING, PERSONNEL_HEADING, blockRows, fillNames, formatDate, hidesTitle } from './document.js';
import { richParagraphs, strategyParts } from './docx.js';
import { fillLocation } from './richText.js';
import { GENERIC_LINKS } from './genericLinks.js';

export const PDF_FONT_FILES = [
  'carlito-latin-400-normal.woff',
  'carlito-latin-700-normal.woff',
  'carlito-latin-400-italic.woff',
  'carlito-latin-700-italic.woff',
  'arimo-latin-700-normal.woff',
];

const FONTS = {
  Carlito: {
    normal: PDF_FONT_FILES[0],
    bold: PDF_FONT_FILES[1],
    italics: PDF_FONT_FILES[2],
    bolditalics: PDF_FONT_FILES[3],
  },
  Arimo: { normal: PDF_FONT_FILES[4], bold: PDF_FONT_FILES[4] },
};

const NAVY = '#1F497D';
const BAR = '#44546A';
const RED = '#FF0000';
const WIDTH = 503; // A4 less the template's side margins, in points

const textRuns = (runs) =>
  runs.map((r) =>
    r.br
      ? { text: '\n' }
      : {
          text: r.text,
          bold: !!r.b,
          italics: !!r.i,
          ...(r.u && { decoration: 'underline' }),
          ...(r.link && { link: r.link, color: '#0563C1', decoration: 'underline' }),
        },
  );

const para = (runs, extra = {}) => ({ text: textRuns(runs), margin: [0, 2, 0, 2], ...extra });
const listItem = (marker, runs, level = 0, extra = {}) => ({
  columns: [
    { width: 18, text: marker },
    { width: '*', text: textRuns(runs) },
  ],
  margin: [18 + level * 18, 2, 0, 2],
  ...extra,
});
const bullet = (runs, level = 0) => listItem(level ? 'o' : '•', runs, level);
const subheading = (text) => ({ text, color: NAVY, bold: true, margin: [0, 9, 0, 4] });
/** A heading never sits at the foot of a page without what follows it. */
const headed = (heading, [first, ...rest]) =>
  first ? [{ stack: [heading, first], unbreakable: true }, ...rest] : [heading];
const blank = () => ({ text: ' ' });

const bar = (text) => ({
  table: { widths: ['*'], body: [[{ text, color: '#FFFFFF', bold: true, fontSize: 12, fillColor: BAR }]] },
  layout: {
    hLineWidth: () => 0,
    vLineWidth: () => 0,
    paddingTop: () => 1,
    paddingBottom: () => 1,
  },
  margin: [0, 4, 0, 2],
});

function richContent(html, details) {
  const counters = new Map();
  return richParagraphs(fillNames(fillLocation(html, details.location), details)).map(({ list, runs }) => {
    if (!list) return para(runs);
    if (list.type === 'UL') return bullet(runs, list.level);
    counters.set(list.key, (counters.get(list.key) || 0) + 1);
    return listItem(`${counters.get(list.key)}.`, runs, list.level);
  });
}

function blockBody(block, details) {
  if (block.kind === 'priorities') return PRIORITIES.map((text, i) => listItem(`${i + 1}.`, [{ text }]));
  const rows = blockRows(block);
  const out = richContent(block.html, details);
  out.push(...rows.radio.map((r) => para([{ text: `${r.area} - ${r.channel}` }])));
  out.push(...rows.contacts.map((c) => para([{ text: c.name }, { text: ` ${c.details}` }])));
  [
    [PERSONNEL_HEADING, rows.personnel, true],
    [LOCATIONS_HEADING, rows.locations],
  ].forEach(([heading, lines, b]) => {
    if (lines.length) out.push(para([{ text: heading, b }]), ...lines.map((text) => bullet([{ text }])));
  });
  if (block.genericLinks) out.push(linkColumns());
  return out;
}

const linkColumns = () => ({
  columns: GENERIC_LINKS.map(({ heading, links }) => ({
    width: '*',
    stack: [
      { text: heading, bold: true },
      ...links.map(({ name, url }) => ({ text: name, link: url, color: '#0563C1', decoration: 'underline' })),
    ],
  })),
  columnGap: 12,
  margin: [0, 6, 0, 2],
});

function blockContent(block, details) {
  const body = blockBody(block, details);
  return hidesTitle(block) ? body : headed(subheading(block.title), body);
}

function objectivesContent(objectives, location) {
  const read = (html) => richParagraphs(fillLocation(html, location));
  const plain = (html) => read(html).flatMap((p) => p.runs);
  return objectives.flatMap((o, i) =>
    headed(
      subheading(`Objective ${i + 1}: ${plain(o.name).map((r) => r.text || ' ').join('')}`),
      o.strategies
        .map(read)
        .filter((paragraphs) => paragraphs.length)
        .flatMap((paragraphs, n) => {
          const { runs, subs } = strategyParts(paragraphs);
          const counters = new Map();
          return [
            listItem(`${n + 1}.`, [{ text: 'Strategy – ', b: true }, ...runs], 0, { lineHeight: 1.15 }),
            ...subs.map(({ list, runs: subRuns }) => {
              if (list?.type === 'UL') return bullet(subRuns, list.level + 1);
              if (!list) return listItem('', subRuns, 1);
              counters.set(list.key, (counters.get(list.key) || 0) + 1);
              return listItem(`${String.fromCharCode(96 + counters.get(list.key))}.`, subRuns, list.level + 1);
            }),
          ];
        }),
    ),
  );
}

function sectionsContent(plan) {
  return plan.sections.flatMap((blocks, i) => {
    const on = blocks.filter((b) => b.include);
    const render = (list) => list.flatMap((b) => blockContent(b, plan.details));
    const body =
      i === EXECUTION_INDEX
        ? [
            ...render(on.filter((b) => b.kind === 'priorities')),
            ...objectivesContent(plan.objectives, plan.details.location),
            ...render(on.filter((b) => b.kind !== 'priorities')),
          ]
        : render(on);
    return [...headed(bar(SECTIONS[i].heading), body), blank()];
  });
}

function infoTable(d) {
  const cell = (label, value) => ({ text: [{ text: `${label}: `, bold: true }, value || ''], margin: [0, 4, 0, 4] });
  return {
    table: {
      widths: ['*', '*'],
      body: [
        [cell('ISSUE #', d.issue), cell('NSW SES Event Number', d.number)],
        [cell('Event type', d.type), cell('Event Location', d.location)],
      ],
    },
    layout: 'noBorders',
    margin: [8, 0, 0, 14],
  };
}

function authTable(d) {
  const person = (label, role, name) => [`${label}: ${role}`, 'Name:', name];
  return {
    table: {
      widths: [172, 37, '*'],
      dontBreakRows: true,
      headerRows: 1,
      keepWithHeaderRows: 1,
      body: [
        [
          { text: 'AUTHORISATION', colSpan: 2, color: '#FFFFFF', bold: true, fontSize: 12, fillColor: BAR },
          {},
          { text: '', border: [true, false, false, true] },
        ],
        person('Prepared By', d.preparedRole, d.preparedName),
        person('Approved By', 'Incident Controller', d.icName),
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      // No inner column rules, as in the template.
      vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? 0.5 : 0),
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
  };
}

const fouo = (margin) => ({
  text: 'FOR OFFICIAL USE ONLY',
  font: 'Arimo',
  bold: true,
  fontSize: 14,
  color: RED,
  alignment: 'center',
  margin,
});

/**
 * @param {object} plan  {details, sections, objectives}
 * @param {string} logo  the SES logo as a data: URL
 * @returns {object}  a pdfmake document definition
 */
export function pdfDefinition(plan, logo) {
  const d = plan.details;
  const masthead = [
    {
      columns: [
        {
          width: '*',
          stack: ['INCIDENT ACTION PLAN', `${d.type} Event`],
          font: 'Arimo',
          fontSize: 18,
          bold: true,
        },
        {
          width: 190,
          text: `${d.time}, ${formatDate(d.date)}`,
          font: 'Arimo',
          bold: true,
          fontSize: 14,
          alignment: 'right',
          margin: [0, 22, 0, 0],
        },
      ],
    },
    { canvas: [{ type: 'line', x1: 0, y1: 0, x2: WIDTH, y2: 0, lineWidth: 2, lineColor: '#002060' }], margin: [0, 6, 0, 14] },
  ];

  return {
    info: { title: `IAP ${d.number} Issue ${d.issue}` },
    pageSize: 'A4',
    pageMargins: [49.6, 78, 42.55, 64],
    // The first page's header also holds the logo.
    header: (page) =>
      page === 1
        ? { stack: [fouo([0, 28, 0, 0]), { image: logo, width: 90.7, alignment: 'right', margin: [0, 2, 42.55, 0] }] }
        : fouo([0, 28, 0, 0]),
    footer: () => fouo([0, 14, 0, 0]),
    content: [...masthead, infoTable(d), ...sectionsContent(plan), authTable(d)],
    // Ligatures ("ti", "ff") would break copying and searching the text.
    defaultStyle: { font: 'Carlito', fontSize: 11, fontFeatures: { liga: false, clig: false, dlig: false } },
  };
}

/**
 * @param {object} plan
 * @param {{logo: string, fonts: Record<string, string>}} assets  fonts: file name -> base64
 * @returns {Promise<Uint8Array>}
 */
export function buildPdf(plan, { logo, fonts }) {
  return new Promise((resolve, reject) => {
    try {
      pdfMake
        .createPdf(pdfDefinition(plan, logo), undefined, FONTS, fonts)
        .getBuffer((buffer) => resolve(new Uint8Array(buffer)));
    } catch (error) {
      reject(error);
    }
  });
}
