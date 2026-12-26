/*
  The PDF download, drawn with pdfmake to the Word template's page setup and
  order, in the fonts the IAP Generator ships (they measure the same as Calibri
  and Arial). Keep it in step with docx.js.
*/

import pdfMake from 'pdfmake/build/pdfmake.js';
import { richParagraphs } from '../../iapgenerator/lib/docx.js';
import { PDF_FONT_FILES } from '../../iapgenerator/lib/pdf.js';
import { FORM_NAME, FORM_VERSION, TITLE, nextReportText, printedBlocks, whenText } from './document.js';
import { BOM_HEADING, HAZARDS_HEADING, HAZARDWATCH, WARNINGS_NOTE, hazardSummary } from './warnings.js';
import { RIVERS_TITLE, RIVER_COLUMNS, riverRows } from './rivers.js';

export { PDF_FONT_FILES };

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
const RED = '#C00000';
const tint = (isNew) => (isNew ? { color: RED } : {});
const GREY = '#D9D9D9';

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
          ...tint(r.fresh),
        },
  );

const para = (runs) => ({ text: textRuns(runs), margin: [0, 3, 0, 3] });
const listItem = (marker, runs, level) => ({
  columns: [
    { width: 18, text: marker },
    { width: '*', text: textRuns(runs) },
  ],
  margin: [18 + level * 18, 2, 0, 2],
});

function richContent(html) {
  const counters = new Map();
  return richParagraphs(html).map(({ list, runs }) => {
    if (!list) return para(runs);
    if (list.type === 'UL') return listItem(list.level ? 'o' : '•', runs, list.level);
    counters.set(list.key, (counters.get(list.key) || 0) + 1);
    return listItem(`${counters.get(list.key)}.`, runs, list.level);
  });
}

const bar = (text) => ({
  table: { widths: ['*'], body: [[{ text, color: '#FFFFFF', bold: true, fontSize: 12, fillColor: NAVY }]] },
  layout: { hLineWidth: () => 0, vLineWidth: () => 0, paddingTop: () => 2, paddingBottom: () => 2 },
  margin: [0, 4, 0, 2],
});

/** Two charts to a line. */
const chartRows = (images) =>
  images
    .flatMap((_, i) => (i % 2 ? [] : [images.slice(i, i + 2)]))
    .map((pair) => ({
      // One on its own sits in the middle.
      columns: [
        ...(pair.length < 2 ? [{ text: '', width: '*' }] : []),
        ...pair.map(({ src }) => ({ image: src, width: 248 })),
        ...(pair.length < 2 ? [{ text: '', width: '*' }] : []),
      ],
      columnGap: 7,
      margin: [0, 3, 0, 3],
    }));

const figure = (count, changed) => ({
  text: String(count),
  bold: true,
  italics: !!count,
  color: '#2F5496',
  ...tint(changed),
});

/** @param {Record<string, string>} icons  the triangles as data: URLs, by level */
function hazardTable(warnings, icons, previous) {
  const { total, changed, levels } = hazardSummary(warnings, previous);
  const rows = levels.reduce((sum, level) => sum + level.actions.length, 0);
  const note = {
    rowSpan: rows,
    alignment: 'center',
    margin: [0, 50, 0, 0],
    stack: [
      { text: [{ text: 'Total ' }, figure(total, changed), { text: ' Active Warnings' }] },
      {
        text: [
          { text: `${WARNINGS_NOTE} ` },
          { text: HAZARDWATCH.text, link: HAZARDWATCH.url, color: '#0563C1', decoration: 'underline' },
        ],
        margin: [0, 10, 0, 0],
      },
    ],
  };
  const body = levels.flatMap((level, i) =>
    level.actions.map((action, j) => {
      const span = level.actions.length;
      const down = Math.max(0, (span * 14 - 30) / 2); // to the middle of its rows
      return [
        j ? {} : { rowSpan: span, image: icons[level.key], width: 32, alignment: 'center', margin: [0, down, 0, 0] },
        j
          ? {}
          : { rowSpan: span, alignment: 'center', margin: [0, down, 0, 0], stack: [figure(level.count, level.changed), { text: level.name, bold: true }] },
        { ...figure(action.count, action.changed), alignment: 'center' },
        { text: action.name, ...tint(action.added) },
        i || j ? {} : note,
      ];
    }),
  );
  return {
    table: { widths: [42, 66, 16, 150, '*'], body, dontBreakRows: true },
    layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5 },
    fontSize: 10,
    margin: [0, 2, 0, 6],
  };
}

function riverTable(rivers, previous) {
  const rows = riverRows(rivers, previous);
  if (!rows.length) return [];
  const words = ({ text, isNew }) => ({ text, ...tint(isNew) });
  const wide = (cell) => [{ ...cell, colSpan: 4, alignment: 'center' }, {}, {}, {}];
  const body = [
    wide({ text: RIVERS_TITLE, bold: true, color: '#FFFFFF', fillColor: NAVY }),
    RIVER_COLUMNS.map((text) => ({ text })),
    ...rows.flatMap((river) => [wide(words(river.name)), ...river.gauges.map((cells) => cells.map(words))]),
  ];
  return [
    {
      table: { widths: ['*', '*', '*', '*'], body, headerRows: 2, dontBreakRows: true },
      layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5 },
      fontSize: 10,
      margin: [0, 2, 0, 6],
    },
  ];
}

const warningsContent = ({ bom, hazards, previousHazards, rivers, previousRivers }, icons) => [
  ...(bom ? [{ text: BOM_HEADING, bold: true, margin: [0, 4, 0, 2] }, ...richContent(bom)] : []),
  ...(hazards.length
    ? [{ text: HAZARDS_HEADING, bold: true, margin: [0, 4, 0, 2] }, hazardTable(hazards, icons, previousHazards)]
    : []),
  ...riverTable(rivers, previousRivers),
];

function sectionContent(section, icons) {
  // Nor a field's title at the foot of a page: each is kept with what follows it.
  const [first, ...rest] = printedBlocks(section).flatMap((b) => {
    const content = [...richContent(b.html), ...warningsContent(b, icons), ...chartRows(b.images)];
    if (!b.title) return content;
    const title = { text: b.title, color: b.titleNew ? RED : NAVY, bold: true, margin: [0, 6, 0, 2] };
    return [{ stack: [title, ...content.slice(0, 1)], unbreakable: true }, ...content.slice(1)];
  });
  const heading = bar(section.name.toUpperCase());
  // A heading never sits at the foot of a page without what follows it.
  return [...(first ? [{ stack: [heading, first], unbreakable: true }, ...rest] : [heading]), { text: ' ' }];
}

function infoTable(d, changed) {
  const label = (text) => ({ text, bold: true });
  const value = (key) => ({ text: d[key] || '', ...tint(changed[key]) });
  return {
    table: {
      widths: [68, '*', 50, 92],
      body: [
        [label('Event Name'), value('eventName'), label('Event #'), value('eventNumber')],
        [label('Location'), value('location'), label('Sitrep #'), value('sitrepNumber')],
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: () => 0.5,
      hLineColor: () => GREY,
      vLineColor: () => GREY,
    },
    margin: [0, 0, 0, 8],
  };
}

function authTable(d, changed) {
  const person = (label, role, roleNew, key) => [
    { text: [`${label}: `, { text: role || '', ...tint(roleNew) }] },
    'Name:',
    { text: d[key] || '', ...tint(changed[key]) },
  ];
  return {
    table: {
      widths: [228, 37, '*'],
      dontBreakRows: true,
      headerRows: 1,
      keepWithHeaderRows: 1,
      body: [
        [{ text: 'AUTHORISATION', colSpan: 3, color: '#FFFFFF', bold: true, fontSize: 12, fillColor: NAVY }, {}, {}],
        person('Prepared By', d.preparedRole, changed.preparedRole, 'preparedName'),
        person('Approved By', 'Incident Controller', false, 'icName'),
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      // No inner column rules, as in the template.
      vLineWidth: (i, node) => (i === 0 || i === node.table.widths.length ? 0.5 : 0),
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    margin: [0, 6, 0, 0],
  };
}

const fouo = (margin) => ({
  text: 'FOR OFFICIAL USE ONLY',
  font: 'Arimo',
  bold: true,
  fontSize: 12,
  color: '#FF0000',
  alignment: 'center',
  margin,
});

/** The first page's title, under the logo. */
const masthead = (d, changed) => [
  {
    columns: [
      { width: '*', text: TITLE, font: 'Arimo', bold: true, fontSize: 18 },
      { width: 'auto', text: whenText(d), font: 'Arimo', bold: true, fontSize: 18, ...tint(changed.when) },
    ],
  },
  { canvas: [{ type: 'line', x1: 0, y1: 0, x2: 503, y2: 0, lineWidth: 2 }], margin: [0, 6, 0, 12] },
];

/**
 * @param {object} report  see documentHtml
 * @param {string} logo  the SES logo as a data: URL
 * @returns {object}  a pdfmake document definition
 */
export function pdfDefinition(report, logo, icons = {}) {
  const d = report.details;
  const changed = report.changed || {};
  const next = nextReportText(d);
  return {
    info: { title: `SITREP ${d.sitrepNumber} ${d.eventNumber}` },
    pageSize: 'A4',
    pageMargins: [49.6, 78, 42.55, 64],
    header: (page) =>
      page === 1
        ? // The top of the logo is level with the top of the lettering beside it.
          { stack: [fouo([0, 22, 0, 0]), { image: logo, width: 90.8, absolutePosition: { x: 461.9, y: 24.3 } }] }
        : fouo([0, 22, 0, 0]),
    footer: (page, pages) => ({
      fontSize: 9,
      margin: [49.6, 14, 42.55, 0],
      stack: [
        { text: `Page ${page} of ${pages}`, alignment: 'right' },
        { columns: [{ text: FORM_NAME }, { text: FORM_VERSION, alignment: 'right' }] },
      ],
    }),
    content: [
      ...masthead(d, changed),
      infoTable(d, changed),
      { text: ' ' },
      ...report.sections.flatMap((section) => sectionContent(section, icons)),
      ...(next ? [para([{ text: next, fresh: changed.next }])] : []),
      authTable(d, changed),
    ],
    // Ligatures ("ti", "ff") would break copying and searching the text.
    defaultStyle: { font: 'Carlito', fontSize: 11, fontFeatures: { liga: false, clig: false, dlig: false } },
  };
}

/**
 * @param {object} report
 * @param {{logo: string, fonts: Record<string, string>, icons: Record<string, string>}} assets
 *   fonts: file name -> base64; icons: the warning triangles as data: URLs
 * @returns {Promise<Uint8Array>}
 */
export function buildPdf(report, { logo, fonts, icons }) {
  return new Promise((resolve, reject) => {
    try {
      pdfMake
        .createPdf(pdfDefinition(report, logo, icons), undefined, FONTS, fonts)
        .getBuffer((buffer) => resolve(new Uint8Array(buffer)));
    } catch (error) {
      reject(error);
    }
  });
}
