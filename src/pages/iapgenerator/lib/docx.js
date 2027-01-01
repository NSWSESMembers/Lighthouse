/*
  The Word download: the unit's own template (static/templates/iap/storm.docx,
  made by scripts/iap-template/build.mjs) with the plan written into it. Page
  setup, header, footer, styles, numbering and section bars are the template's;
  the paragraph and run properties here are copied from its body.
*/

import JSZip from 'jszip';
import { EXECUTION_INDEX, PRIORITIES } from './templates.js';
import { LOCATIONS_HEADING, PERSONNEL_HEADING, blockRows, fillNames, formatDate, hidesTitle } from './document.js';
import { fillLocation } from './richText.js';
import { GENERIC_LINKS } from './genericLinks.js';

const xml = (text) =>
  String(text)
    // Characters XML 1.0 has no way to hold.
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FONT = '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cs="Arial"/>';
const SIZE = '<w:sz w:val="22"/><w:szCs w:val="22"/>';
const SPACING = '<w:spacing w:before="40" w:after="40"/>';
const SUBHEADING_RUN =
  '<w:rFonts w:asciiTheme="minorHAnsi" w:hAnsiTheme="minorHAnsi" w:cstheme="minorHAnsi"/><w:b/>' +
  `<w:color w:val="1F497D" w:themeColor="text2"/><w:spacing w:val="0"/>${SIZE}`;
const BODY_TEXT_END =
  '<w:autoSpaceDE w:val="0"/><w:autoSpaceDN w:val="0"/>' +
  '<w:spacing w:before="136" w:after="0" w:line="276" w:lineRule="auto"/><w:jc w:val="left"/>';

const NUM = { bullet: 11, priority: 34 };
// Abstract list definitions in the template that restarted lists are based on.
const ABSTRACT = { strategy: 4, ordered: 27 };

const numPr = (id, level = 0) => `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${id}"/></w:numPr>`;

// The addresses linked to while the body is written, for the relationships.
let linked = [];
function linkId(url) {
  if (!linked.includes(url)) linked.push(url);
  return `rIdLink${linked.indexOf(url) + 1}`;
}
const linkRels = () =>
  linked
    .map(
      (url) =>
        `<Relationship Id="${linkId(url)}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${xml(url)}" TargetMode="External"/>`,
    )
    .join('');

function run({ text, b, i, u, br, link }) {
  const colour = link ? '<w:color w:val="0563C1"/>' : '';
  const props = `${FONT}${b ? '<w:b/>' : ''}${i ? '<w:i/>' : ''}${colour}${SIZE}${u || link ? '<w:u w:val="single"/>' : ''}`;
  const xmlRun = `<w:r><w:rPr>${props}</w:rPr>${br ? '<w:br/>' : `<w:t xml:space="preserve">${xml(text)}</w:t>`}</w:r>`;
  return link ? `<w:hyperlink r:id="${linkId(link)}">${xmlRun}</w:hyperlink>` : xmlRun;
}

// The paragraph mark's font is what Word draws list numbers and bullets in.
const paragraph = (props, content = '') => `<w:p><w:pPr>${props}<w:rPr>${FONT}${SIZE}</w:rPr></w:pPr>${content}</w:p>`;

const bodyPara = (runs, { num, level, justify } = {}) =>
  paragraph(
    `<w:pStyle w:val="SESBodyText"/>${num ? numPr(num, level) : ''}${SPACING}${justify ? '<w:jc w:val="both"/>' : ''}`,
    runs.map(run).join(''),
  );

/** The generic links: one borderless column each. */
function linksTable() {
  const width = Math.floor(5000 / GENERIC_LINKS.length);
  const none = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((side) => `<w:${side} w:val="nil"/>`)
    .join('');
  const hyperlink = (link) =>
    paragraph(`<w:pStyle w:val="SESBodyText"/>${SPACING}`, run({ text: link.name, link: link.url }));
  const cells = GENERIC_LINKS.map(
    ({ heading, links }) =>
      `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="pct"/></w:tcPr>${bodyPara([{ text: heading, b: true }])}${links.map(hyperlink).join('')}</w:tc>`,
  ).join('');
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${none}</w:tblBorders></w:tblPr>` +
    `<w:tblGrid>${'<w:gridCol w:w="3350"/>'.repeat(GENERIC_LINKS.length)}</w:tblGrid><w:tr>${cells}</w:tr></w:tbl>`
  );
}

const subheading = (text) =>
  paragraph(
    `<w:pStyle w:val="BodyText"/><w:widowControl w:val="0"/>${BODY_TEXT_END}`,
    `<w:r><w:rPr>${SUBHEADING_RUN}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`,
  );

// A strategy is numbered; its sub-points take the next levels (a, b, c).
const strategyPara = (runs, num, level = 0) =>
  paragraph(
    `<w:pStyle w:val="BodyText"/><w:widowControl w:val="0"/>${numPr(num, level)}${BODY_TEXT_END}`,
    [...(level ? [] : [{ text: 'Strategy – ', b: true }]), ...runs].map(run).join(''),
  );

/** A strategy's own sentence, and any sub-points listed under it. */
export function strategyParts(paragraphs) {
  const first = paragraphs.findIndex((p) => p.list);
  const at = first < 0 ? paragraphs.length : first;
  return { runs: paragraphs.slice(0, at).flatMap((p) => p.runs), subs: paragraphs.slice(at) };
}

/** Splits sanitised rich text into paragraphs of formatted runs. */
export function richParagraphs(html) {
  const out = [];
  let current = null;
  let list = null; // {type, level, key}
  let lists = 0;
  const open = () => {
    if (!current) {
      current = { list, runs: [] };
      out.push(current);
    }
    return current;
  };
  const walk = (node, format) => {
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        if (current || child.textContent.trim()) open().runs.push({ text: child.textContent, ...format });
        return;
      }
      const tag = child.nodeName;
      if (tag === 'BR') {
        open().runs.push({ br: true });
      } else if (tag === 'UL' || tag === 'OL') {
        const outer = list;
        list = { type: tag, level: outer ? outer.level + 1 : 0, key: ++lists };
        current = null;
        walk(child, format);
        list = outer;
        current = null;
      } else if (tag === 'P' || tag === 'DIV' || tag === 'LI') {
        current = null;
        walk(child, format);
        current = null;
      } else {
        if (tag === 'A') {
          walk(child, { ...format, link: child.getAttribute('href') });
          return;
        }
        // `fresh`: what the SITREP Generator prints in red.
        if (tag === 'FONT') {
          // The SITREP's colour button: red prints as new text does, black doesn't.
          walk(child, { ...format, fresh: child.getAttribute('color') === '#c00000' });
          return;
        }
        const flag = child.className === 'sr-new' ? 'fresh' : { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u' }[tag];
        walk(child, flag ? { ...format, [flag]: true } : format);
      }
    });
  };
  walk(new DOMParser().parseFromString(html || '', 'text/html').body, {});
  return out.filter((p) => p.runs.length);
}

/** The body of the document, and the restarted lists it needs. */
function writeBody(plan, parts) {
  linked = [];
  const { details } = plan;
  const restarted = [];
  const restart = (abstract) => {
    const id = 900 + restarted.length;
    restarted.push(
      `<w:num w:numId="${id}"><w:abstractNumId w:val="${abstract}"/>` +
        '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>',
    );
    return id;
  };

  const rich = (html, options = {}) => {
    const ordered = new Map();
    return richParagraphs(fillNames(fillLocation(html, details.location), details))
      .map(({ list, runs }) => {
        if (!list) return bodyPara(runs, options);
        if (list.type === 'UL') return bodyPara(runs, { num: NUM.bullet, level: list.level });
        if (!ordered.has(list.key)) ordered.set(list.key, restart(ABSTRACT.ordered));
        return bodyPara(runs, { num: ordered.get(list.key), level: list.level });
      })
      .join('');
  };

  const block = (b) => {
    const title = hidesTitle(b) ? '' : subheading(b.title);
    if (b.kind === 'priorities') {
      return title + PRIORITIES.map((text) => bodyPara([{ text }], { num: NUM.priority })).join('');
    }
    const rows = blockRows(b);
    const listed = (heading, lines, b) =>
      lines.length
        ? bodyPara([{ text: heading, b }]) + lines.map((text) => bodyPara([{ text }], { num: NUM.bullet })).join('')
        : '';
    return (
      title +
      rich(b.html, { justify: hidesTitle(b) }) +
      rows.radio.map((r) => bodyPara([{ text: `${r.area} - ${r.channel}` }])).join('') +
      rows.contacts.map((c) => bodyPara([{ text: c.name }, { text: ` ${c.details}` }])).join('') +
      listed(PERSONNEL_HEADING, rows.personnel, true) +
      listed(LOCATIONS_HEADING, rows.locations) +
      // A paragraph must follow a table.
      (b.genericLinks ? linksTable() + bodyPara([]) : '')
    );
  };

  const objectives = () =>
    plan.objectives
      .map((o, i) => {
        const name = richParagraphs(fillLocation(o.name, details.location));
        const num = restart(ABSTRACT.strategy);
        return (
          subheading(`Objective ${i + 1}: ${name.map((p) => p.runs.map((r) => r.text || ' ').join('')).join(' ')}`) +
          o.strategies
            .map((s) => richParagraphs(fillLocation(s, details.location)))
            .filter((paragraphs) => paragraphs.length)
            .map(strategyParts)
            .map(
              ({ runs, subs }) =>
                strategyPara(runs, num) +
                subs.map((p) => strategyPara(p.runs, num, (p.list ? p.list.level : 0) + 1)).join(''),
            )
            .join('')
        );
      })
      .join('');

  const sections = plan.sections.map((blocks, i) => {
    const on = blocks.filter((b) => b.include);
    // As in the template, a blank line follows a list before the next block.
    const spaced = (b) => b.kind === 'priorities' || /<\/(ul|ol)>$/.test(b.html) || !!b.locations || !!b.personnel;
    const render = (list) => list.map((b) => block(b) + (spaced(b) && b !== on[on.length - 1] ? bodyPara([]) : '')).join('');
    const body =
      i === EXECUTION_INDEX
        ? render(on.filter((b) => b.kind === 'priorities')) +
          objectives() +
          render(on.filter((b) => b.kind !== 'priorities'))
        : render(on);
    return parts.headings[i] + body + bodyPara([]);
  });

  return {
    body:
      parts.info +
      paragraph('<w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/>') +
      sections.join('') +
      parts.auth +
      bodyPara([]),
    restarted: restarted.join(''),
  };
}

/** Fills {{TOKENS}} in template XML. */
const fill = (template, values) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => xml(values[key] || ''));

/**
 * @param {ArrayBuffer|Uint8Array} shell  the template shell
 * @param {object} plan  {details, sections, objectives}
 * @returns {Promise<Uint8Array>} a .docx
 */
export async function buildDocx(shell, plan) {
  const zip = await JSZip.loadAsync(shell);
  const read = (name) => zip.file(name).async('string');
  const write = (name, text) => zip.file(name, text, { createFolders: false });
  const { details } = plan;
  const values = {
    ISSUE: details.issue,
    NUMBER: details.number,
    TYPE: details.type,
    LOCATION: details.location,
    TITLE: `${details.type} Event`,
    TIME: details.time,
    DATE: formatDate(details.date),
    PREPARED_ROLE: details.preparedRole,
    PREPARED_NAME: details.preparedName,
    IC_NAME: details.icName,
  };

  const parts = {
    info: fill(await read('lighthouse/info.xml'), values),
    auth: fill(await read('lighthouse/auth.xml'), values),
    headings: (await read('lighthouse/headings.xml')).split('\n'),
  };
  ['info', 'auth', 'headings'].forEach((name) => zip.remove(`lighthouse/${name}.xml`));

  const { body, restarted } = writeBody(plan, parts);
  const document = await read('word/document.xml');
  write('word/document.xml', document.replace('{{BODY}}', () => body));
  write('word/header2.xml', fill(await read('word/header2.xml'), values));
  const rels = 'word/_rels/document.xml.rels';
  write(rels, (await read(rels)).replace('</Relationships>', () => `${linkRels()}</Relationships>`));
  const numbering = await read('word/numbering.xml');
  write(
    'word/numbering.xml',
    numbering.replace(/(<w:numIdMacAtCleanup[^>]*\/>)?<\/w:numbering>/, (end) => restarted + end),
  );
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}
