/*
  Turns the Situation Report Word template into the shell the SITREP Generator
  fills: static/templates/sitrep/sitrep.docx. Styles, theme, headers, footers
  and page setup are kept; the body and the title's time and date become
  placeholders (see src/pages/sitrepgenerator/lib/docx.js).

    node scripts/sitrep-template/build.mjs "path/to/Situation Report Template.docx"

  Personal and internal details are stripped: author names, custom
  properties, SharePoint metadata and linked addresses.
*/

import fs from 'node:fs';
import JSZip from 'jszip';

const [source, target = 'static/templates/sitrep/sitrep.docx'] = process.argv.slice(2);
if (!source) throw new Error('Usage: node scripts/sitrep-template/build.mjs <template.docx> [out.docx]');

const zip = await JSZip.loadAsync(fs.readFileSync(source));
const read = (name) => zip.file(name).async('string');
const write = (name, text) => zip.file(name, text, { createFolders: false });

const PARAGRAPH = /<w:p(?: [^>]*)?(?<!\/)>(?:(?!<\/w:p>).)*?<\/w:p>/gs;
const RUN = /<w:r(?: [^>]*)?(?<!\/)>(?:(?!<\/w:r>).)*?<\/w:r>/gs;

const tokenRun = (rPr, name) => `<w:r>${rPr}<w:t xml:space="preserve">{{${name}}}</w:t></w:r>`;

/* ---- body ------------------------------------------------------------- */

const document = await read('word/document.xml');
const tables = document.match(/<w:tbl>.*?<\/w:tbl>/gs);
if (tables?.length !== 2) throw new Error(`Expected 2 tables, found ${tables?.length}`);
const sectPr = document.match(/<w:sectPr[ >](?:(?!<w:sectPr[ >]).)*<\/w:sectPr>(?=\s*<\/w:body>)/s)[0];

// Event name, event number, location and sitrep number go in the empty cells.
const values = ['NAME', 'NUMBER', 'LOCATION', 'SITREP'];
let cell = 0;
const info = tables[0].replace(/<w:tc>.*?<\/w:tc>/gs, (tc) => {
  if (cell++ % 2 === 0) return tc;
  const rPr = tc.match(/<w:pPr>.*?(<w:rPr>.*?<\/w:rPr>)<\/w:pPr>/s)?.[1] || '';
  return tc.replace('</w:p>', () => `${tokenRun(rPr, values[(cell - 2) / 2])}</w:p>`);
});
if (cell !== 8) throw new Error(`Expected 8 cells in the details table, found ${cell}`);

// The authorisation table's four Word fields become placeholders.
const names = ['PREPARED_ROLE', 'PREPARED_NAME', 'IC_ROLE', 'IC_NAME'];
let field = 0;
const auth = tables[1].replace(PARAGRAPH, (p) => {
  const runs = p.match(RUN) || [];
  const begin = runs.findIndex((r) => r.includes('fldCharType="begin"'));
  if (begin < 0) return p;
  const end = runs.findIndex((r) => r.includes('fldCharType="end"'));
  const rPr = (runs[begin].match(/<w:rPr>.*?<\/w:rPr>/s)?.[0] || '').replace(/<w:highlight [^>]*\/>/, '');
  const from = p.indexOf(runs[begin]);
  const to = p.indexOf(runs[end], from) + runs[end].length;
  return `${p.slice(0, from)}${tokenRun(rPr, names[field++])}${p.slice(to)}`;
});
if (field !== 4) throw new Error(`Expected 4 fields in the authorisation table, found ${field}`);

const paragraphs = document.match(PARAGRAPH);
const headings = paragraphs.filter((p) => p.includes('<w:pStyle w:val="SESHeading1"/>'));
if (headings.length !== 7) throw new Error(`Expected 7 section headings, found ${headings.length}`);
const closing = paragraphs.find((p) => p.includes('Unless there is a significant change'));
if (!closing) throw new Error('No next situation report line');
const nextRuns = closing.match(RUN);
const next =
  closing.slice(0, closing.indexOf(nextRuns[0])) +
  tokenRun(nextRuns[0].match(/<w:rPr>.*?<\/w:rPr>/s)?.[0] || '', 'NEXT') +
  '</w:p>';

write('word/document.xml', document.replace(/<w:body>.*<\/w:body>/s, () => `<w:body>{{BODY}}${sectPr}</w:body>`));
write('lighthouse/headings.xml', headings.map((h) => h.replace(/\n/g, ' ')).join('\n'));
write('lighthouse/info.xml', info);
write('lighthouse/auth.xml', auth);
write('lighthouse/next.xml', next);

/* ---- lists of our own, ahead of the template's ------------------------ */

const level = (format, text, i) =>
  `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${format}"/><w:lvlText w:val="${text}"/>` +
  `<w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`;
const abstract = (id, lvl) =>
  `<w:abstractNum w:abstractNumId="${id}">${[0, 1, 2].map(lvl).join('')}</w:abstractNum>`;
let numbering = await read('word/numbering.xml');
const own =
  abstract(90, (i) => level('bullet', i ? 'o' : '•', i)) + abstract(91, (i) => level('decimal', `%${i + 1}.`, i));
numbering = numbering.replace(/<w:num [ >]?/, (first) => `${own}${first}`);
numbering = numbering.replace('</w:numbering>', '<w:num w:numId="90"><w:abstractNumId w:val="90"/></w:num></w:numbering>');
write('word/numbering.xml', numbering);

/* ---- first page header ------------------------------------------------ */

const header = await read('word/header3.xml');
if (!header.includes('>[24]hrs, DD/MM/YYYY<')) throw new Error('No time and date in the title');
// The time and date are written exactly as the title beside them is.
const dated = header.replace(PARAGRAPH, (p) =>
  p.includes('>[24]hrs, DD/MM/YYYY<')
    ? `<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:jc w:val="right"/></w:pPr>${tokenRun('', 'WHEN')}</w:p>`
    : p,
);
// The logo links to an internal address: drop the link, keep the picture.
// The top of the logo sits level with the top of "FOR OFFICIAL USE ONLY".
const logoOffset = /(<wp:positionV relativeFrom="paragraph"><wp:posOffset>)-?\d+/;
if (!logoOffset.test(dated)) throw new Error('No logo position in the first page header');
write(
  'word/header3.xml',
  dated.replace(logoOffset, '$133020').replace(/<a:hlinkClick[^>]*\/>| r:link="[^"]*"/g, ''),
);

/* ---- the warning triangles, for the HazardsNearMe table --------------- */

let rels = await read('word/_rels/document.xml.rels');
for (const key of ['advice', 'watch-and-act', 'emergency']) {
  zip.file(`word/media/${key}.png`, fs.readFileSync(`static/templates/sitrep/warnings/${key}.png`), {
    createFolders: false,
  });
  rels = rels.replace(
    '</Relationships>',
    `<Relationship Id="rIdWarn-${key}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${key}.png"/></Relationships>`,
  );
}
write('word/_rels/document.xml.rels', rels);
const types = await read('[Content_Types].xml');
if (!types.includes('Extension="png"')) {
  write('[Content_Types].xml', types.replace('</Types>', '<Default Extension="png" ContentType="image/png"/></Types>'));
}

/* ---- strip what the page has no use for ------------------------------- */

const DROP = /^(customXml\/|word\/glossary\/|docProps\/custom\.xml|\[trash\]\/)/;
Object.keys(zip.files)
  .filter((name) => DROP.test(name) || zip.files[name].dir)
  .forEach((name) => delete zip.files[name]);
for (const name of Object.keys(zip.files).filter((n) => n.endsWith('.rels'))) {
  write(name, (await read(name)).replace(/<Relationship [^>]*(TargetMode="External"|customXml|custom\.xml)[^>]*\/>/g, ''));
}
write(
  '[Content_Types].xml',
  (await read('[Content_Types].xml')).replace(/<Override [^>]*(customXml|glossary|custom\.xml|\[trash\])[^>]*\/>/g, ''),
);
write('word/settings.xml', (await read('word/settings.xml')).replace(/<w:attachedTemplate [^>]*\/>/g, ''));
write(
  'docProps/core.xml',
  (await read('docProps/core.xml')).replace(/(<(dc:creator|cp:lastModifiedBy|dc:title|dc:subject|cp:keywords)>)[^<]*/g, '$1'),
);
write('docProps/app.xml', (await read('docProps/app.xml')).replace(/(<(Company|Manager|Template)>)[^<]*/g, '$1'));

fs.writeFileSync(target, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
console.log(`Wrote ${target}`);
