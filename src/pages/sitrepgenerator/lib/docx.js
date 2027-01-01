/*
  The Word download: the Situation Report template
  (static/templates/sitrep/sitrep.docx, made by scripts/sitrep-template/build.mjs)
  with the report written into it. Page setup, header, footer, styles, section
  bars and tables are the template's; the body text properties are copied from it.
*/

import JSZip from 'jszip';
import { richParagraphs } from '../../iapgenerator/lib/docx.js';
import { nextReportText, printedBlocks, whenText } from './document.js';
import { CHART_HEIGHT, CHART_WIDTH } from './chartImage.js';
import { BOM_HEADING, HAZARDS_HEADING, HAZARDWATCH, WARNINGS_NOTE, hazardSummary } from './warnings.js';
import { RIVERS_TITLE, RIVER_COLUMNS, riverRows } from './rivers.js';

const xml = (text) =>
  String(text)
    // Characters XML 1.0 has no way to hold.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FONT = '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorHAnsi"/>';
const SIZE = '<w:sz w:val="22"/><w:szCs w:val="22"/>';
const SPACING = '<w:spacing w:before="60" w:after="60" w:line="283" w:lineRule="auto"/>';
// Our own lists, added to the template by the build script.
const RED = 'C00000';
const BULLET = 90;
const ORDERED = 91;
// Two charts across the text width, in EMUs (12700 to the point).
const PICTURE_WIDTH = 245 * 12700;
const PICTURE_HEIGHT = Math.round((PICTURE_WIDTH * CHART_HEIGHT) / CHART_WIDTH);

/** @returns a body writer that remembers the links and restarted lists it used. */
function writer() {
  const links = [];
  const restarted = [];
  const pictures = [];

  function picture({ title, src }) {
    const n = pictures.push(src.slice(src.indexOf(',') + 1));
    const size = `cx="${PICTURE_WIDTH}" cy="${PICTURE_HEIGHT}"`;
    return (
      '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
      `<wp:extent ${size}/><wp:docPr id="${500 + n}" name="Chart ${n}" descr="${xml(title)}"/>` +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      `<pic:nvPicPr><pic:cNvPr id="${500 + n}" name="chart${n}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="rIdChart${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
    );
  }

  /** The template shell carries the three triangles, as rIdWarn-<level>. */
  function triangle(key, n) {
    const size = 'cx="406400" cy="381000"';
    return (
      '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">' +
      `<wp:extent ${size}/><wp:docPr id="${600 + n}" name="${key}"/>` +
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
      '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">' +
      `<pic:nvPicPr><pic:cNvPr id="${600 + n}" name="${key}.png"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="rIdWarn-${key}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${size}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
    );
  }

  const COLUMNS = [900, 1500, 500, 3600, 3400];
  // merge: 'restart' opens a cell spanning rows, 'continue' is each row under it.
  const cell = (column, content, merge) =>
    `<w:tc><w:tcPr><w:tcW w:w="${COLUMNS[column]}" w:type="dxa"/>` +
    (merge ? `<w:vMerge w:val="${merge}"/>` : '') +
    `<w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`;
  const figure = (count, changed) => ({
    text: String(count),
    b: true,
    i: !!count,
    fresh: changed,
    colour: '2F5496',
  });
  const line = (runs, extra) => paragraph(runs, { tight: true, centre: true, extra });

  function hazards(warnings, previous) {
    const { total, changed, levels } = hazardSummary(warnings, previous);
    const note =
      line([{ text: 'Total ' }, figure(total, changed), { text: ' Active Warnings' }]) +
      line([]) +
      line([{ text: `${WARNINGS_NOTE} ` }, { text: HAZARDWATCH.text, link: HAZARDWATCH.url }]);
    const rows = levels.flatMap((level, i) =>
      level.actions.map((action, j) => {
        const first = !j;
        const merge = first ? 'restart' : 'continue';
        const top = !i && !j;
        return (
          '<w:tr><w:trPr><w:cantSplit/></w:trPr>' +
          cell(0, first ? line([], triangle(level.key, i)) : line([]), merge) +
          cell(1, first ? line([figure(level.count, level.changed)]) + line([{ text: level.name, b: true }]) : line([]), merge) +
          cell(2, line([figure(action.count, action.changed)])) +
          cell(3, paragraph([{ text: action.name, fresh: action.added }], { tight: true })) +
          cell(4, top ? note : line([]), top ? 'restart' : 'continue') +
          '</w:tr>'
        );
      }),
    );
    return (
      `<w:tbl><w:tblPr><w:tblW w:w="${COLUMNS.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblBorders>${BORDERS}</w:tblBorders>` +
      '<w:tblLayout w:type="fixed"/></w:tblPr>' +
      `<w:tblGrid>${COLUMNS.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>` +
      // A paragraph must follow a table.
      paragraph()
    );
  }

  const BORDERS = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`)
    .join('');

  function rivers(list, previous) {
    const rows = riverRows(list, previous);
    if (!rows.length) return '';
    const widths = [2475, 2475, 2475, 2475];
    const width = widths.reduce((a, b) => a + b);
    const cell = (content, { span = 1, fill } = {}) =>
      `<w:tc><w:tcPr><w:tcW w:w="${(width / 4) * span}" w:type="dxa"/>` +
      (span > 1 ? `<w:gridSpan w:val="${span}"/>` : '') +
      (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '') +
      `</w:tcPr>${content}</w:tc>`;
    const row = (cells) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${cells}</w:tr>`;
    const words = ({ text, isNew }, extra = {}) =>
      paragraph([{ text, fresh: isNew }], { tight: true, keepNext: true, ...extra });
    return (
      `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/><w:tblBorders>${BORDERS}</w:tblBorders>` +
      '<w:tblLayout w:type="fixed"/></w:tblPr>' +
      `<w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>` +
      row(
        cell(paragraph([{ text: RIVERS_TITLE, b: true, colour: 'FFFFFF' }], { tight: true, centre: true, keepNext: true }), {
          span: 4,
          fill: '1F497D',
        }),
      ) +
      row(RIVER_COLUMNS.map((text) => cell(words({ text }))).join('')) +
      rows
        .map(
          (river) =>
            row(cell(words(river.name, { centre: true }), { span: 4 })) +
            river.gauges.map((cells) => row(cells.map((c) => cell(words(c))).join(''))).join(''),
        )
        .join('') +
      '</w:tbl>' +
      paragraph()
    );
  }

  /** Two to a line. */
  const charts = (images) =>
    images
      .flatMap((_, i) => (i % 2 ? [] : [images.slice(i, i + 2)]))
      .map(
        (pair) =>
          `<w:p><w:pPr><w:spacing w:before="60" w:after="60"/><w:jc w:val="center"/></w:pPr>${pair.map(picture).join('<w:r><w:t xml:space="preserve"> </w:t></w:r>')}</w:p>`,
      )
      .join('');

  function run({ text, b, i, u, br, link, colour, fresh }) {
    const tint = fresh ? RED : link ? '0563C1' : colour;
    const props =
      `${FONT}${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${tint ? `<w:color w:val="${tint}"/>` : ''}` +
      `${SIZE}${u || link ? '<w:u w:val="single"/>' : ''}`;
    const xmlRun = `<w:r><w:rPr>${props}</w:rPr>${br ? '<w:br/>' : `<w:t xml:space="preserve">${xml(text)}</w:t>`}</w:r>`;
    if (!link) return xmlRun;
    if (!links.includes(link)) links.push(link);
    return `<w:hyperlink r:id="rIdLink${links.indexOf(link) + 1}">${xmlRun}</w:hyperlink>`;
  }

  const paragraph = (runs = [], { num, level = 0, keepNext, centre, tight, extra = '' } = {}) =>
    '<w:p><w:pPr>' +
    (keepNext ? '<w:keepNext/>' : '') +
    (num ? `<w:numPr><w:ilvl w:val="${Math.min(level, 2)}"/><w:numId w:val="${num}"/></w:numPr>` : '') +
    (tight ? '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>' : SPACING) +
    (centre ? '<w:jc w:val="center"/>' : '') +
    `<w:rPr>${FONT}${SIZE}</w:rPr></w:pPr>${runs.map(run).join('')}${extra}</w:p>`;

  function rich(html) {
    const ordered = new Map();
    return richParagraphs(html)
      .map(({ list, runs }) => {
        if (!list) return paragraph(runs);
        if (list.type === 'UL') return paragraph(runs, { num: BULLET, level: list.level });
        if (!ordered.has(list.key)) {
          const id = 900 + restarted.length;
          ordered.set(list.key, id);
          restarted.push(
            `<w:num w:numId="${id}"><w:abstractNumId w:val="${ORDERED}"/>` +
              '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>',
          );
        }
        return paragraph(runs, { num: ordered.get(list.key), level: list.level });
      })
      .join('');
  }

  return {
    paragraph,
    rich,
    charts,
    hazards,
    rivers,
    pictures: () => pictures,
    numbering: () => restarted.join(''),
    relationships: () =>
      pictures
        .map(
          (_, i) =>
            `<Relationship Id="rIdChart${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/chart${i + 1}.png"/>`,
        )
        .join('') +
      links
        .map(
          (url, i) =>
            `<Relationship Id="rIdLink${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(url)}" TargetMode="External"/>`,
        )
        .join(''),
  };
}

/** Fills {{TOKENS}} in template XML. */
const fill = (template, values, red = []) =>
  template
    // The run holding a new value turns red first, while its token still marks it.
    .replace(/<w:r[ >](?:(?!<\/w:r>)[\s\S])*?<\/w:r>/g, (run) =>
      red.some((key) => run.includes(`{{${key}}}`)) ? reddened(run) : run,
    )
    .replace(/\{\{(\w+)\}\}/g, (_, key) => xml(values[key] || ''));

function reddened(run) {
  const colour = `<w:color w:val="${RED}"/>`;
  if (!run.includes('</w:rPr>')) return run.replace(/<w:t[ >]/, (t) => `<w:rPr>${colour}</w:rPr>${t}`);
  // The schema has the colour ahead of the size and language.
  return run.replace(/<w:color [^>]*\/>/, '').replace(/<w:sz |<w:lang |<\/w:rPr>/, (next) => colour + next);
}

/**
 * @param {ArrayBuffer|Uint8Array} shell  the template shell
 * @param {object} report  see documentHtml
 * @returns {Promise<Uint8Array>} a .docx
 */
export async function buildDocx(shell, report) {
  const zip = await JSZip.loadAsync(shell);
  const read = (name) => zip.file(name).async('string');
  const write = (name, text) => zip.file(name, text, { createFolders: false });
  const d = report.details;
  const next = nextReportText(d);
  const values = {
    NAME: d.eventName,
    NUMBER: d.eventNumber,
    LOCATION: d.location,
    SITREP: d.sitrepNumber,
    WHEN: whenText(d),
    PREPARED_ROLE: d.preparedRole,
    PREPARED_NAME: d.preparedName,
    IC_ROLE: 'Incident Controller',
    IC_NAME: d.icName,
    NEXT: next,
  };

  const changed = report.changed || {};
  const red = Object.entries({
    NAME: changed.eventName,
    NUMBER: changed.eventNumber,
    LOCATION: changed.location,
    SITREP: changed.sitrepNumber,
    WHEN: changed.when,
    PREPARED_ROLE: changed.preparedRole,
    PREPARED_NAME: changed.preparedName,
    IC_NAME: changed.icName,
    NEXT: changed.next,
  })
    .filter(([, isNew]) => isNew)
    .map(([key]) => key);
  const part = async (name) => fill(await read(`lighthouse/${name}.xml`), values, red);
  const info = await part('info');
  const auth = await part('auth');
  const nextLine = next ? await part('next') : '';
  const headings = (await read('lighthouse/headings.xml')).split('\n');
  ['info', 'auth', 'next', 'headings'].forEach((name) => zip.remove(`lighthouse/${name}.xml`));

  const { paragraph, rich, charts, hazards, rivers, pictures, numbering, relationships } = writer();
  const sections = report.sections.map(
    (section, i) =>
      headings[i] +
      printedBlocks(section)
        .map(
          (b) =>
            (b.title ? paragraph([{ text: b.title, b: true, colour: '1F497D', fresh: b.titleNew }], { keepNext: true }) : '') +
            rich(b.html) +
            (b.bom ? paragraph([{ text: BOM_HEADING, b: true }], { keepNext: true }) + rich(b.bom) : '') +
            (b.hazards.length
              ? paragraph([{ text: HAZARDS_HEADING, b: true }], { keepNext: true }) + hazards(b.hazards, b.previousHazards)
              : '') +
            rivers(b.rivers, b.previousRivers) +
            charts(b.images),
        )
        .join('') +
      paragraph(),
  );
  const body =
    info +
    paragraph() +
    sections.join('') +
    nextLine +
    paragraph() +
    auth +
    paragraph();

  write('word/document.xml', (await read('word/document.xml')).replace('{{BODY}}', () => body));
  write('word/header3.xml', fill(await read('word/header3.xml'), values, red));
  const rels = 'word/_rels/document.xml.rels';
  write(rels, (await read(rels)).replace('</Relationships>', () => `${relationships()}</Relationships>`));
  write(
    'word/numbering.xml',
    (await read('word/numbering.xml')).replace(
      /(<w:numIdMacAtCleanup[^>]*\/>)?<\/w:numbering>/,
      (end) => numbering() + end,
    ),
  );
  pictures().forEach((data, i) => zip.file(`word/media/chart${i + 1}.png`, data, { base64: true, createFolders: false }));
  const types = await read('[Content_Types].xml');
  if (!types.includes('Extension="png"')) {
    write('[Content_Types].xml', types.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>'));
  }
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
